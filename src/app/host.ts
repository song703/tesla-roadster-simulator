/**
 * The sim host: owns the Sim and runs the jump. You drive (W, or the pedal on touch screens);
 * the ramp assist keeps the speed safe and the flight computer rolls and lands the car. After
 * a run the car stops and waits; a fresh drive input takes over from wherever it is.
 */
import { applyRampAssist } from '../sim/assist';
import { JumpMonitor } from '../sim/jump';
import { RAMP } from '../sim/track';
import type { TrackLayout } from '../sim/circuit';
import { NO_INPUT, type DriveInput } from '../sim/types';
import type { Sim } from '../sim/world';
import { parse } from '../scripting/parser';
import { validate, type Issue } from '../scripting/validate';
import type { Program } from '../scripting/ast';
import { ScriptError } from '../scripting/tokens';
import { checkTasks } from '../scripting/tasks';
import { useApp } from '../state/store';
import { readDriveInput, type Action } from './input';
import { ProgramRunner } from './runner';
import { SAMPLES } from '../scripting/samples';

const noAction = () => {};

class Host {
  sim: Sim | null = null;
  private loading: Promise<Sim> | null = null;
  readonly monitor = new JumpMonitor();
  private reported = false;
  /** Drive input was released since the last run ended (so a held key doesn't skip the result). */
  private released = true;
  /** Scripted captures freeze real-time stepping and advance with stepFor(). */
  hold = false;
  /** Which site the lesson is showing: the flat circuit, or the signature curl ramp. */
  site: 'circuit' | 'jump' = 'circuit';
  /** Which circuit layout the physics uses. */
  track: TrackLayout = 'stadium';
  /** The program currently being executed, if any. */
  private runner: ProgramRunner | null = null;

  /** Lazy-load Rapier + the sim (code-split). */
  load(onProgress?: (p: number, label: string) => void): Promise<Sim> {
    if (this.sim) return Promise.resolve(this.sim);
    this.loading ??= (async () => {
      onProgress?.(0.1, 'Loading physics');
      const mod = await import('../sim/world');
      onProgress?.(0.5, 'Starting physics');
      await mod.loadRapier();
      const sim = new mod.Sim('rocket', undefined, this.site === 'circuit' ? this.track : null);
      sim.listeners.add((s, info) => this.monitor.onStep(s, info));
      this.sim = sim;
      this.reset();
      onProgress?.(1, 'Ready');
      return sim;
    })();
    return this.loading;
  }

  /** Swap between the teaching circuit and the curl-ramp jump. Rebuilds the world. */
  async switchSite(site: 'circuit' | 'jump'): Promise<void> {
    if (site === this.site && this.sim) return;
    this.site = site;
    this.runner = null;
    const app = useApp.getState();
    app.set({
      site,
      mode: 'idle',
      stage: 'ready',
      result: null,
      paused: false,
      runState: 'idle',
      runMessage: '',
      warnings: [],
      load: { stage: 'physics', progress: 0.5, label: 'Loading site' },
    });
    // If the editor still holds one of the bundled samples, switch it to a sample for this site.
    if (SAMPLES.some((s) => s.code === app.program)) {
      const sample = SAMPLES.find((s) => s.site === site);
      if (sample) app.set({ program: sample.code });
    }
    if (this.sim) {
      this.sim.dispose();
      this.sim = null;
    }
    this.loading = null;
    await this.load((p, label) =>
      app.set({ load: { stage: p >= 1 ? 'ready' : 'physics', progress: 0.4 + 0.6 * p, label } }),
    );
  }

  /** Choose the circuit layout (oval / stadium / grand). Rebuilds the flat world. */
  async switchTrack(track: TrackLayout): Promise<void> {
    if (track === this.track && this.sim) return;
    this.track = track;
    this.runner = null;
    const app = useApp.getState();
    app.set({ track, mode: 'idle', runState: 'idle', runMessage: '', paused: false });
    if (this.site !== 'circuit') return;
    app.set({ load: { stage: 'physics', progress: 0.5, label: 'Rebuilding track' } });
    if (this.sim) {
      this.sim.dispose();
      this.sim = null;
    }
    this.loading = null;
    await this.load((p, label) =>
      app.set({ load: { stage: p >= 1 ? 'ready' : 'physics', progress: 0.4 + 0.6 * p, label } }),
    );
  }

  /** Back to the start line, tanks full, nothing running. */
  reset(): void {
    const sim = this.sim;
    if (!sim) return;
    this.runner = null;
    sim.paused = false;
    sim.reset('start');
    this.monitor.start(sim);
    this.reported = false;
    useApp
      .getState()
      .set({
        mode: 'idle',
        stage: 'ready',
        result: null,
        paused: false,
        runState: 'idle',
        runMessage: '',
      });
  }

  /** Compile and run the program in the editor (works on both sites). */
  runProgram(source: string): void {
    const sim = this.sim;
    if (!sim) return;
    const app = useApp.getState();

    let issues: Issue[];
    let program: Program | null = null;
    try {
      program = parse(source);
      issues = validate(program, undefined, this.site);
    } catch (e) {
      const err = e instanceof ScriptError ? e : new ScriptError(String(e));
      issues = [{ line: err.line, col: err.col, message: err.message, severity: 'error' }];
    }

    if (issues.length > 0 || !program) {
      app.set({ issues, runState: 'idle', mode: 'idle', runMessage: '' });
      return;
    }

    sim.paused = false;
    sim.holdBrake = false;
    sim.reset('start');
    this.monitor.start(sim);
    this.reported = false;
    this.runner = new ProgramRunner(sim, program, { jumpMonitor: this.monitor });
    app.set({
      mode: 'program',
      paused: false,
      issues: [],
      result: null,
      runState: 'running',
      runMessage: 'Running',
      records: [],
      taskResults: [],
      warnings: [],
    });
  }

  /** Stop the running program and hold the car. */
  stopProgram(): void {
    if (!this.runner) return;
    this.runner = null;
    const app = useApp.getState();
    app.set({ mode: 'done', runState: 'done', runMessage: 'Stopped' });
  }

  /** Run / Pause: runs the program (both sites), or pauses it. */
  runToggle(): void {
    const sim = this.sim;
    if (!sim) return;
    const app = useApp.getState();
    if (app.mode === 'program') {
      app.set({ paused: !app.paused });
      return;
    }
    this.runProgram(app.program);
  }

  onAction = (a: Action): void => {
    const app = useApp.getState();
    if (app.articleOpen || app.load.stage !== 'ready') return;
    if (a === 'togglePause') {
      // P pauses whatever is running: a program, or a car the student is driving by hand.
      app.set({ paused: !app.paused });
      return;
    }
    if (a === 'stop') {
      this.stopProgram();
      return;
    }
    if (a === 'reset') this.reset();
    else if (a === 'again' && app.mode === 'done') this.reset();
  };

  /** Called by the scene every frame. */
  frame(dt: number): void {
    const sim = this.sim;
    if (!sim) return;
    const app = useApp.getState();
    // The UI owns the pause flag; scripted captures and the article can also freeze time.
    sim.paused = app.articleOpen || this.hold || app.paused;

    if (this.runner && app.mode === 'program') {
      this.runner.step();
      sim.input = this.runner.input;
    } else {
      sim.input = this.driverInput(readDriveInput(this.onAction));
    }

    sim.advance(dt);
    this.syncStage();
    if (this.runner && app.mode === 'program') this.syncRunner();
  }

  /** Mirror the runner's progress into the store (records, message, result). */
  private syncRunner(): void {
    const runner = this.runner;
    const sim = this.sim;
    if (!runner || !sim) return;
    const app = useApp.getState();
    if (runner.records.length !== app.records.length) app.set({ records: [...runner.records] });
    if (runner.warnings.length !== app.warnings.length) app.set({ warnings: [...runner.warnings] });
    if (runner.message !== app.runMessage) app.set({ runMessage: runner.message });
    if (!runner.finished) return;

    app.set({
      runState: runner.status === 'error' ? 'error' : 'done',
      runMessage: runner.message,
      mode: 'done',
      warnings: [...runner.warnings],
      taskResults: this.site === 'circuit' ? checkTasks(runner.program, sim.telemetry) : [],
      ...(runner.error
        ? {
            issues: [
              {
                line: runner.error.line,
                col: runner.error.col,
                message: runner.error.message,
                severity: 'error' as const,
              },
            ],
          }
        : {}),
    });
  }

  /** Advance n fixed steps with the current controls (used by scripted captures and tests). */
  stepFor(n: number): void {
    const sim = this.sim;
    if (!sim) return;
    const drive = readDriveInput(noAction);
    for (let i = 0; i < n; i++) {
      sim.input = this.driverInput(drive);
      sim.step();
      this.syncStage();
    }
    sim.updateTelemetry();
  }

  /** Turn the player's controls into the sim input for the current mode. */
  private driverInput(drive: DriveInput): DriveInput {
    const sim = this.sim!;
    const app = useApp.getState();
    const wants = drive.throttle > 0 || drive.brake > 0 || drive.steer !== 0;
    if (!wants) this.released = true;
    const canTakeOver = app.mode === 'idle' || (app.mode === 'done' && this.released);
    if (wants && canTakeOver && !app.articleOpen) this.takeOver();
    const mode = useApp.getState().mode;
    // After a run the brakes hold the car still (brake input alone would mean reverse once stopped).
    sim.holdBrake = mode === 'done';
    if (mode !== 'manual') return NO_INPUT;
    if (useApp.getState().paused) return NO_INPUT;
    sim.updateTelemetry();
    // On the curl ramp, keep the approach at a safe speed — the flight computer does the rest.
    return this.site === 'jump' ? applyRampAssist(drive, sim.telemetry, RAMP) : drive;
  }

  /** The player takes the wheel: from the start line, or from wherever the last run ended. */
  private takeOver(): void {
    const sim = this.sim;
    if (!sim) return;
    const app = useApp.getState();
    if (app.mode === 'done') {
      this.monitor.start(sim);
      this.reported = false;
    }
    app.set({ mode: 'manual', result: null, stage: this.monitor.stage });
  }

  private syncStage(): void {
    const app = useApp.getState();
    const m = this.monitor;
    if (m.result && !this.reported) {
      // Just driving around, nowhere near the ramp: nothing to judge, keep watching.
      if (!m.result.reachedRamp && this.sim && app.mode !== 'program') m.start(this.sim);
      else {
        this.reported = true;
        this.released = false;
        // While a program runs, the runner decides when to finish; just publish the jump result.
        app.set(
          app.mode === 'program'
            ? { result: m.result, stage: m.stage }
            : { mode: 'done', result: m.result, stage: m.stage },
        );
      }
    }
    if (m.stage !== app.stage) app.set({ stage: m.stage });
  }
}

export const host = new Host();
