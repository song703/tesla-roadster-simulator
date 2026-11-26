/**
 * Executes a parsed program against the real simulation.
 *
 * Every command becomes a small closed-loop goal (speed, heading, distance or time) fed to the
 * car as ordinary driver input, so the motion stays physical: the car accelerates, steers and
 * brakes through the same raycast-wheel model a human drives with.
 *
 * The semantics are deliberate and documented in the README, because a student must be able to
 * trust that `Turn Left 90` really turns 90° and `Wait 3` really holds still for 3 s.
 */
import { applyRampAssist } from '../sim/assist';
import { pointAt, projectOnCenterline } from '../sim/circuit';
import type { JumpMonitor } from '../sim/jump';
import { RAMP } from '../sim/track';
import { NO_INPUT, type DriveInput } from '../sim/types';
import type { Sim } from '../sim/world';
import { Interpreter, type Task } from '../scripting/interpreter';
import type { Program } from '../scripting/ast';
import { LIMITS, type Limits } from '../scripting/limits';
import { ScriptError } from '../scripting/tokens';
import {
  CURVE_LAT_ACCEL,
  DEFAULT_DRIVE_SPEED,
  FULL_THROTTLE_ACCEL,
  REVERSE_SPEED,
  TURN_SPEED,
} from './motion';

const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = Math.PI / 180;

/** Heading error at which a turn stops using full lock and unwinds, rad. */
const TURN_UNWIND = 10 * DEG;
/** Heading error that counts as "the turn is done", rad. */
const TURN_TOLERANCE = 0.5 * DEG;

export interface RecordRow {
  time: number;
  speed: number;
  distance: number;
  x: number;
  z: number;
  progress: number;
}

export type RunnerStatus = 'running' | 'done' | 'error' | 'stopped';

export interface RunnerOptions {
  limits?: Limits;
  /** Needed by the `Launch` command: it finishes when the jump monitor lands the car. */
  jumpMonitor?: JumpMonitor;
}

type Phase = 'speed' | 'distance' | 'reverse' | 'turn' | 'follow' | 'wait' | 'launch';

interface ActiveTask {
  task: Task;
  phase: Phase;
  startedAt: number;
  startDistance: number;
  startHeading: number;
  targetSpeed: number;
  targetHeading: number | null;
  /** Signed angle to turn, rad. */
  turnDelta: number;
  turnTo: number;
  turnArmed: boolean;
  waitSince: number | null;
}

const TIME_LIMITS: Record<Phase, number> = {
  speed: 30,
  distance: 120,
  reverse: 60,
  turn: 30,
  follow: 240,
  wait: 60,
  launch: 60,
};

export class ProgramRunner {
  status: RunnerStatus = 'running';
  error: ScriptError | null = null;
  readonly records: RecordRow[] = [];
  /** Non-fatal problems (a task that hit its time limit), shown to the student. */
  readonly warnings: string[] = [];
  /** What the program is doing right now, for the UI. */
  message = 'Starting';

  private readonly interp: Interpreter;
  private readonly circuit: Centerline | null;
  private readonly limits: Limits;
  private readonly jumpMonitor?: JumpMonitor;
  private current: ActiveTask | null = null;
  /** Speed the student asked for with Accelerate / Brake, m/s. */
  private cruise = 0;
  private maxSpeed = 22;
  private accelLimit = 6;
  private hint = -1;
  private unwrappedS = 0;
  private lastS = 0;

  constructor(
    private readonly sim: Sim,
    readonly program: Program,
    options: RunnerOptions = {},
  ) {
    this.limits = options.limits ?? LIMITS;
    this.jumpMonitor = options.jumpMonitor;
    this.circuit = sim.circuit;
    this.interp = new Interpreter(program, {
      limits: this.limits,
      readState: () => {
        const t = sim.telemetry;
        return {
          speed: t.speed,
          accel: t.accel,
          distance: t.distance,
          time: t.time,
          progress: t.progress,
          lap: t.lap,
          lateral: t.lateral,
          ontrack: t.onTrack,
          heading: t.heading,
          altitude: t.altitude,
          air: t.tankMass,
          upright: t.upright,
        };
      },
    });
    if (this.circuit) {
      const pr = projectOnCenterline(this.circuit, sim.telemetry.position);
      this.lastS = pr.s;
      this.hint = pr.index;
    }
    this.advance();
  }

  get finished(): boolean {
    return this.status !== 'running';
  }

  get input(): DriveInput {
    if (this.status !== 'running') return { ...NO_INPUT, brake: 1 };
    return this.current ? this.control(this.current) : NO_INPUT;
  }

  /** Called once per rendered frame while the program runs. */
  step(): void {
    if (this.status !== 'running') return;
    const t = this.sim.telemetry;

    if (performance.now() - this.startedWall > this.limits.maxWallSeconds * 1000) {
      this.fail(new ScriptError(`Program ran longer than ${this.limits.maxWallSeconds} s.`));
      return;
    }
    if (t.time > this.limits.maxSimSeconds) {
      this.fail(new ScriptError(`Program ran longer than ${this.limits.maxSimSeconds} s.`));
      return;
    }
    if (t.distance > this.limits.maxDistance) {
      this.fail(new ScriptError(`Program drove more than ${this.limits.maxDistance} m.`));
      return;
    }
    if (!this.current) return;
    if (this.isComplete(this.current)) {
      this.current = null;
      this.advance();
      return;
    }
    const limit = TIME_LIMITS[this.current.phase];
    if (t.time - this.current.startedAt > limit) {
      this.warn(
        `${this.current.task.kind} did not finish within ${limit} s — the car may be blocked.`,
      );
      this.current = null;
      this.advance();
    }
  }

  /** Pull tasks until one is blocking (or the program ends). */
  private advance(): void {
    for (let guard = 0; guard < 200; guard++) {
      let task: Task | null;
      try {
        task = this.interp.next();
      } catch (e) {
        this.fail(e instanceof ScriptError ? e : new ScriptError(String(e)));
        return;
      }
      if (!task) {
        this.status = 'done';
        this.message = 'Program finished';
        return;
      }
      if (this.applyInstant(task)) {
        if (this.status !== 'running') return;
        continue;
      }
      this.current = this.begin(task);
      return;
    }
    this.fail(new ScriptError('Program has too many steps in a row.'));
  }

  private get startedWall(): number {
    return this.wallStart;
  }

  private readonly wallStart = performance.now();

  /** Tasks that take no time: apply and continue immediately. */
  private applyInstant(task: Task): boolean {
    const t = this.sim.telemetry;
    switch (task.kind) {
      case 'setAcceleration':
        if (task.value <= 0) {
          this.fail(new ScriptError('Acceleration must be greater than 0.'));
          return true;
        }
        this.accelLimit = Math.min(task.value, 20);
        this.message = `Acceleration limit ${this.accelLimit.toFixed(1)} m/s²`;
        return true;
      case 'setMaxSpeed':
        if (task.value < 0) {
          this.fail(new ScriptError('Max speed cannot be negative.'));
          return true;
        }
        this.maxSpeed = Math.min(task.value, 90);
        this.message = `Max speed ${this.maxSpeed.toFixed(0)} m/s`;
        return true;
      case 'record':
        this.records.push({
          time: t.time,
          speed: t.speed,
          distance: t.distance,
          x: t.position[0],
          z: t.position[2],
          progress: t.progress,
        });
        return true;
      case 'stop':
        this.status = 'done';
        this.message = 'Stopped';
        return true;
      default:
        return false;
    }
  }

  private begin(task: Task): ActiveTask {
    const t = this.sim.telemetry;
    const pr = this.circuit ? projectOnCenterline(this.circuit, t.position, this.hint) : null;
    if (pr) this.hint = pr.index;

    const base: ActiveTask = {
      task,
      phase: 'speed',
      startedAt: t.time,
      startDistance: t.distance,
      startHeading: t.heading,
      targetSpeed: 0,
      targetHeading: null,
      turnDelta: 0,
      turnTo: t.heading,
      turnArmed: false,
      waitSince: null,
    };

    switch (task.kind) {
      case 'accelerate':
        this.cruise = clamp(this.cruise + task.value, 0, this.maxSpeed);
        base.phase = 'speed';
        base.targetSpeed = this.cruise;
        base.targetHeading = t.heading;
        this.message = `Speed to ${this.cruise.toFixed(1)} m/s`;
        break;
      case 'brake':
        this.cruise = clamp(this.cruise - task.value, 0, this.maxSpeed);
        base.phase = 'speed';
        base.targetSpeed = this.cruise;
        base.targetHeading = t.heading;
        this.message = `Braking to ${this.cruise.toFixed(1)} m/s`;
        break;
      case 'drive': {
        const forward = task.dir === 'forward';
        const cruise =
          this.cruise > 0.6 ? Math.min(this.cruise, this.maxSpeed) : DEFAULT_DRIVE_SPEED;
        base.phase = forward ? 'distance' : 'reverse';
        base.targetSpeed = forward ? cruise : -REVERSE_SPEED;
        base.targetHeading = t.heading;
        this.message = `Driving ${task.dir} ${task.distance.toFixed(0)} m`;
        break;
      }
      case 'turn': {
        base.phase = 'turn';
        base.turnDelta = task.degrees * DEG * (task.dir === 'left' ? 1 : -1);
        base.turnTo = t.heading + base.turnDelta;
        base.targetHeading = base.turnTo;
        base.targetSpeed = TURN_SPEED;
        this.message = `Turning ${task.dir} ${task.degrees.toFixed(0)}°`;
        break;
      }
      case 'followTrack': {
        base.phase = 'follow';
        base.targetSpeed = this.cruise > 0.6 ? Math.min(this.cruise, this.maxSpeed) : this.maxSpeed;
        // Each Follow Track is its own lap, however many ran before it.
        this.unwrappedS = 0;
        if (this.circuit) {
          const here = projectOnCenterline(this.circuit, t.position, this.hint);
          this.hint = here.index;
          this.lastS = here.s;
        }
        this.message = 'Following the track';
        break;
      }
      case 'wait':
        base.phase = 'wait';
        base.targetSpeed = 0;
        base.targetHeading = null;
        this.message = `Waiting ${task.seconds.toFixed(1)} s`;
        break;
      case 'launch':
        base.phase = 'launch';
        base.targetSpeed = this.cruise > 0.6 ? Math.min(this.cruise, this.maxSpeed) : this.maxSpeed;
        base.targetHeading = t.heading;
        this.message = `Launching up the curl at ${base.targetSpeed.toFixed(0)} m/s`;
        break;
      default:
        break;
    }
    return base;
  }

  private isComplete(a: ActiveTask): boolean {
    const t = this.sim.telemetry;
    const elapsed = t.time - a.startedAt;
    switch (a.phase) {
      case 'speed':
        return elapsed > 0.2 && Math.abs(t.forwardSpeed - a.targetSpeed) < 0.3;
      case 'distance': {
        const d = a.task.kind === 'drive' ? a.task.distance : 0;
        return t.distance - a.startDistance >= d;
      }
      case 'reverse': {
        const d = a.task.kind === 'drive' ? a.task.distance : 0;
        return t.distance - a.startDistance >= d || (Math.abs(t.forwardSpeed) < 0.2 && elapsed > 2);
      }
      case 'turn': {
        // Arm only once the car has slowed to the turn speed, so the angle is measured from there.
        if (!a.turnArmed) return false;
        const err = norm(a.turnTo - t.heading);
        if (Math.abs(err) < TURN_TOLERANCE) return true;
        // Overshoot: the nose has passed the target.
        return Math.sign(a.turnDelta) * err < -TURN_TOLERANCE;
      }
      case 'wait': {
        if (Math.abs(t.forwardSpeed) < 0.25) {
          a.waitSince ??= t.time;
        } else {
          a.waitSince = null;
        }
        const seconds = a.task.kind === 'wait' ? a.task.seconds : 0;
        return a.waitSince !== null && t.time - a.waitSince >= seconds;
      }
      case 'follow': {
        if (!this.circuit) return true;
        const pr = projectOnCenterline(this.circuit, t.position, this.hint);
        this.hint = pr.index;
        const L = this.circuit.length;
        let ds = pr.s - this.lastS;
        if (ds < -L / 2) ds += L;
        if (ds > L / 2) ds -= L;
        this.unwrappedS += ds;
        this.lastS = pr.s;
        return this.unwrappedS >= L + 2;
      }
      case 'launch':
        return this.jumpMonitor ? this.jumpMonitor.result !== null : false;
      default:
        return true;
    }
  }

  /** The driver model: speed hold + heading or lane following. */
  private control(a: ActiveTask): DriveInput {
    const t = this.sim.telemetry;
    let steer = 0;

    if (a.phase === 'follow' && this.circuit) {
      const cl = this.circuit;
      const pr = projectOnCenterline(cl, t.position, this.hint);
      this.hint = pr.index;
      const look = pointAt(cl, pr.s + 10 + Math.max(0, t.speed) * 0.5);
      const targetYaw = Math.atan2(look.pos[0] - t.position[0], look.pos[2] - t.position[2]);
      const headingErr = norm(targetYaw - t.heading);
      steer = clamp(headingErr * 2.4 - pr.lateral * 0.08, -1, 1);
      const n = cl.points.length;
      const i = pr.index;
      const j = (i + 6) % n;
      const a1 = Math.atan2(cl.dir[i]![0], cl.dir[i]![2]);
      const a2 = Math.atan2(cl.dir[j]![0], cl.dir[j]![2]);
      const dTheta = Math.abs(norm(a2 - a1));
      const ds = Math.max(1, j >= i ? j - i : n - i + j);
      const curvature = dTheta / ds;
      if (curvature > 1e-4) {
        a.targetSpeed = Math.min(a.targetSpeed, Math.sqrt(CURVE_LAT_ACCEL / curvature));
      }
    } else if (a.phase === 'turn') {
      if (!a.turnArmed && Math.abs(t.forwardSpeed) <= TURN_SPEED + 0.6) {
        a.turnArmed = true;
        a.turnTo = t.heading + a.turnDelta;
        a.targetHeading = a.turnTo;
      }
      if (a.turnArmed) {
        const err = norm(a.turnTo - t.heading);
        const sgn = Math.sign(a.turnDelta) || 1;
        // Full lock through the bulk of the arc so every turn traces the same radius (that is
        // what makes a four-corner route close), then unwind over the last few degrees.
        steer = Math.abs(err) > TURN_UNWIND ? sgn : clamp(err / TURN_UNWIND, -1, 1);
      } else {
        const err = norm(a.startHeading - t.heading);
        steer = clamp(err * 3, -1, 1);
      }
    } else if (a.phase === 'launch') {
      const err = norm((a.startHeading ?? t.heading) - t.heading);
      steer = clamp(err * 2, -1, 1);
    } else if (a.targetHeading !== null) {
      const err = norm(a.targetHeading - t.heading);
      steer = clamp(err * 3, -1, 1);
    }

    // Launch: hold the pedal and let the ramp assist + flight computer do the rest, but never
    // exceed the speed the student asked for (too slow a run-up simply will not clear the curl).
    if (a.phase === 'launch') {
      const drive: DriveInput = { ...NO_INPUT, throttle: 1, steer };
      const assisted = applyRampAssist(drive, t, RAMP);
      const asked = a.targetSpeed;
      if (t.forwardSpeed > asked + 0.4) {
        return {
          ...assisted,
          throttle: 0,
          brake: Math.max(assisted.brake, clamp((t.forwardSpeed - asked) * 0.3, 0, 1)),
        };
      }
      return {
        ...assisted,
        throttle: Math.min(assisted.throttle, clamp((asked - t.forwardSpeed) * 0.35, 0, 1)),
      };
    }

    const target = a.targetSpeed;
    const err = target - t.forwardSpeed;
    const accelCap = clamp(this.accelLimit / FULL_THROTTLE_ACCEL, 0.05, 1);
    const throttle = clamp(Math.min(clamp(err * 0.5, 0, 1), accelCap), 0, 1);
    const brake = err < -0.3 ? clamp(-err * 0.35, 0, 1) : 0;

    // Keep the car still while it waits (brake alone would engage reverse once stopped).
    this.sim.holdBrake = a.phase === 'wait' && Math.abs(t.forwardSpeed) < 0.5;

    if (a.phase === 'reverse') {
      return { ...NO_INPUT, throttle: 0, brake: clamp(-target * 0.4, 0, 1), steer };
    }
    return { ...NO_INPUT, throttle, brake, steer };
  }

  private warn(text: string): void {
    if (this.warnings.length < 8) this.warnings.push(text);
  }

  private fail(error: ScriptError): void {
    this.status = 'error';
    this.error = error;
    this.message = error.message;
  }
}
