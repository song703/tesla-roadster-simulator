/**
 * Fidelity tests: every block must do exactly what it says, on the real physics.
 *
 * These are the guard rails for the classroom promise — if the car drifts away from the program,
 * a student would blame their code. Each test drives a program headless, records a trace (and
 * `Record Data` probes), and checks the physical outcome against the written instruction.
 */
import { beforeAll, describe, expect, it } from 'vitest';
import { ProgramRunner, type RecordRow } from '../../src/app/runner';
import { JumpMonitor } from '../../src/sim/jump';
import { NO_INPUT } from '../../src/sim/types';
import { Sim, loadRapier } from '../../src/sim/world';
import { parse } from '../../src/scripting/parser';
import { validate } from '../../src/scripting/validate';

beforeAll(async () => {
  await loadRapier();
});

interface Frame {
  t: number;
  speed: number;
  forward: number;
  heading: number;
  x: number;
  z: number;
  distance: number;
  lateral: number;
  altitude: number;
}

interface Run {
  frames: Frame[];
  records: RecordRow[];
  settled: Frame;
  runner: ProgramRunner;
  monitor: JumpMonitor;
  seconds: number;
}

function play(code: string, site: 'circuit' | 'jump' = 'circuit', maxSeconds = 240): Run {
  const sim = new Sim('rocket', undefined, site === 'jump' ? null : 'stadium');
  for (let i = 0; i < 240; i++) sim.step();
  sim.updateTelemetry();

  const monitor = new JumpMonitor();
  if (site === 'jump') {
    sim.listeners.add((s, info) => monitor.onStep(s, info));
    monitor.start(sim);
  }

  const runner = new ProgramRunner(sim, parse(code), { jumpMonitor: monitor });
  const frames: Frame[] = [];
  const sample = (): Frame => {
    const tel = sim.telemetry;
    return {
      t: tel.time,
      speed: tel.speed,
      forward: tel.forwardSpeed,
      heading: tel.heading,
      x: tel.position[0],
      z: tel.position[2],
      distance: tel.distance,
      lateral: tel.lateral,
      altitude: tel.altitude,
    };
  };

  let t = 0;
  while (!runner.finished && t < maxSeconds) {
    runner.step();
    sim.input = runner.input;
    for (let k = 0; k < 2; k++) sim.step();
    sim.updateTelemetry();
    frames.push(sample());
    t += 2 / 120;
  }

  // Let the car come to rest after the program so "Stopped" can be checked honestly.
  sim.holdBrake = true;
  sim.input = NO_INPUT;
  for (let i = 0; i < 360; i++) sim.step();
  sim.updateTelemetry();
  const settled = sample();
  sim.dispose();

  return { frames, records: runner.records, settled, runner, monitor, seconds: t };
}

const deg = (r: number) => (r * 180) / Math.PI;

function at(run: Run, relative: number): Frame {
  const target = (run.frames[0]?.t ?? 0) + relative;
  return run.frames.reduce((best, f) =>
    Math.abs(f.t - target) < Math.abs(best.t - target) ? f : best,
  );
}

describe('command fidelity', () => {
  it('Accelerate reaches the requested speed', () => {
    const run = play('Start\nAccelerate 8\nRecord Data\nStop');
    expect(run.runner.status).toBe('done');
    expect(run.records[0]!.speed).toBeGreaterThan(7.7);
    expect(run.records[0]!.speed).toBeLessThan(8.3);
  });

  it('Accelerate adds up across blocks', () => {
    const run = play('Start\nAccelerate 8\nAccelerate 4\nRecord Data\nStop');
    expect(run.records[0]!.speed).toBeGreaterThan(11.7);
    expect(run.records[0]!.speed).toBeLessThan(12.3);
  });

  it('Brake removes exactly the requested speed', () => {
    const run = play('Start\nAccelerate 12\nBrake 6\nRecord Data\nStop');
    expect(run.records[0]!.speed).toBeGreaterThan(5.7);
    expect(run.records[0]!.speed).toBeLessThan(6.3);
  });

  it('Set Max Speed caps Accelerate', () => {
    const run = play('Start\nSet Max Speed 10\nAccelerate 25\nRecord Data\nStop');
    expect(run.records[0]!.speed).toBeGreaterThan(9.7);
    expect(run.records[0]!.speed).toBeLessThan(10.3);
  });

  it('Drive Forward covers the requested distance in a straight line', () => {
    const run = play('Start\nDrive Forward 40\nRecord Data\nStop');
    const start = run.frames[0]!;
    expect(run.records[0]!.distance - start.distance).toBeGreaterThan(38.5);
    expect(run.records[0]!.distance - start.distance).toBeLessThan(41.5);
    const headingDrift = Math.abs(deg(run.frames[run.frames.length - 1]!.heading - start.heading));
    expect(headingDrift).toBeLessThan(4);
  });

  it('Turn Left 90 turns the car by 90°', () => {
    const run = play('Start\nTurn Left 90\nStop');
    const turned = deg(run.frames[run.frames.length - 1]!.heading - run.frames[0]!.heading);
    expect(turned).toBeGreaterThan(86);
    expect(turned).toBeLessThan(94);
  });

  it('Turn Right 180 turns the car half a turn', () => {
    const run = play('Start\nTurn Right 180\nStop');
    const turned = deg(run.frames[run.frames.length - 1]!.heading - run.frames[0]!.heading);
    expect(turned).toBeLessThan(-174);
    expect(turned).toBeGreaterThan(-186);
  });

  it('a turn is followed by driving in the new direction', () => {
    const run = play('Start\nTurn Left 90\nDrive Forward 15\nStop');
    const start = run.frames[0]!;
    const afterTurn = run.frames.find(
      (f) => f.t > 0.5 && Math.abs(deg(f.heading - start.heading)) > 85,
    )!;
    const end = run.frames[run.frames.length - 1]!;
    const dx = end.x - afterTurn.x;
    const dz = end.z - afterTurn.z;
    expect(Math.hypot(dx, dz)).toBeGreaterThan(12);
    const direction = Math.atan2(dx, dz);
    const error = Math.abs(
      deg(
        Math.atan2(
          Math.sin(direction - afterTurn.heading),
          Math.cos(direction - afterTurn.heading),
        ),
      ),
    );
    expect(error).toBeLessThan(12);
  });

  it('Wait holds the car still for the requested time', () => {
    const run = play('Start\nAccelerate 6\nWait 3\nStop');
    const still = run.frames.filter((f) => f.speed < 0.1);
    expect(still.length).toBeGreaterThan(0);
    const first = still[0]!;
    const last = still[still.length - 1]!;
    expect(last.t - first.t).toBeGreaterThan(2.9);
    expect(Math.hypot(last.x - first.x, last.z - first.z)).toBeLessThan(0.4);
  });

  it('Set Acceleration limits how hard the car pulls', () => {
    const soft = play('Start\nSet Acceleration 2\nAccelerate 12\nStop');
    const hard = play('Start\nAccelerate 12\nStop');
    const softGain = at(soft, 1.0).forward - at(soft, 0.4).forward;
    const hardGain = at(hard, 1.0).forward - at(hard, 0.4).forward;
    // Soft: 2 m/s² for 0.6 s ≈ 1.2 m/s. Hard: several times that.
    expect(softGain).toBeGreaterThan(0.6);
    expect(softGain).toBeLessThan(2.2);
    expect(hardGain).toBeGreaterThan(softGain * 2);
  });

  it('Repeat runs the block the requested number of times', () => {
    const run = play(`Start
Repeat 3 times {
  Drive Forward 10
  Record Data
}
Stop`);
    expect(run.records.length).toBe(3);
    const travelled = run.records[2]!.distance - run.frames[0]!.distance;
    expect(travelled).toBeGreaterThan(29);
    expect(travelled).toBeLessThan(33);
  });

  it('If … then takes the branch the condition asks for', () => {
    const yes = play('Start\nIf distance < 1 then Accelerate 6\nRecord Data\nStop');
    expect(yes.records[0]!.speed).toBeGreaterThan(5.6);

    const no = play('Start\nIf distance > 1 then Accelerate 6\nRecord Data\nStop');
    expect(no.records[0]!.speed).toBeLessThan(0.2);
  });

  it('If … then … else picks the other branch', () => {
    const run = play(
      'Start\nIf distance < 1 then Accelerate 3 else Accelerate 12\nRecord Data\nStop',
    );
    expect(run.records[0]!.speed).toBeGreaterThan(2.7);
    expect(run.records[0]!.speed).toBeLessThan(3.3);
  });

  it('Follow Track stays in the lane and completes one lap', () => {
    const run = play('Start\nSet Max Speed 16\nFollow Track\nStop', 'circuit', 120);
    expect(run.runner.status).toBe('done');
    expect(run.frames.filter((f) => Math.abs(f.lateral) > 3)).toHaveLength(0);
    expect(run.frames[run.frames.length - 1]!.distance).toBeGreaterThan(240);
  });

  it('Repeat with Follow Track really drives every lap', () => {
    const run = play(
      `Start
Set Max Speed 16
Repeat 2 times {
  Follow Track
  Record Data
}
Stop`,
      'circuit',
      200,
    );
    expect(run.runner.status).toBe('done');
    expect(run.records.length).toBe(2);
    expect(run.records[0]!.distance).toBeGreaterThan(230);
    expect(run.records[1]!.distance - run.records[0]!.distance).toBeGreaterThan(230);
    const last = run.frames[run.frames.length - 1]!;
    expect(last.distance).toBeGreaterThan(480);
    expect(last.lateral).toBeLessThan(3);
  });

  it('four corners with four sides come back to the start', () => {
    const run = play(
      `Start
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Stop`,
      'circuit',
      60,
    );
    const first = run.frames[0]!;
    const last = run.frames[run.frames.length - 1]!;
    const gap = Math.hypot(last.x - first.x, last.z - first.z);
    expect(gap).toBeLessThan(1.5);
    expect(Math.abs(last.distance - first.distance)).toBeGreaterThan(90);
  });

  it('Stop ends the program and brings the car to rest', () => {
    const run = play('Start\nAccelerate 10\nStop');
    expect(run.runner.status).toBe('done');
    expect(run.settled.speed).toBeLessThan(0.5);
  });

  it('the same program produces the same result twice', () => {
    const code = 'Start\nAccelerate 7\nDrive Forward 25\nTurn Left 45\nDrive Forward 10\nStop';
    const a = play(code);
    const b = play(code);
    expect(Math.hypot(a.settled.x - b.settled.x, a.settled.z - b.settled.z)).toBeLessThan(1);
    expect(Math.abs(deg(a.settled.heading - b.settled.heading))).toBeLessThan(3);
  });

  it('warns instead of silently skipping when a task runs out of time', () => {
    // A glide that can never cover the distance in one task window: the runner must record a
    // warning rather than pretend the instruction succeeded.
    const run = play('Start\nDrive Forward 4000\nStop', 'circuit', 400);
    expect(run.runner.warnings.length).toBeGreaterThan(0);
    expect(run.runner.message).toBe('Stopped');
  });
});

describe('curl ramp programs', () => {
  it('Launch clears the ramp and lands', () => {
    const run = play('Start\nLaunch\nStop', 'jump', 90);
    expect(run.runner.status).toBe('done');
    expect(run.monitor.result).not.toBeNull();
    expect(run.monitor.result!.reachedRamp).toBe(true);
    expect(run.monitor.result!.success).toBe(true);
    expect(run.monitor.result!.maxHeight).toBeGreaterThan(8);
    expect(run.frames[run.frames.length - 1]!.altitude).toBeLessThan(1.5);
  });

  it('a program can record data after the landing', () => {
    const run = play('Start\nLaunch\nRecord Data\nStop', 'jump', 90);
    expect(run.runner.status).toBe('done');
    expect(run.records.length).toBe(1);
  });

  it('Launch is refused on the circuit', () => {
    const issues = validate(parse('Start\nLaunch\nStop'), undefined, 'circuit');
    expect(issues.some((i) => /Curl ramp/.test(i.message))).toBe(true);
  });

  it('Follow Track is refused on the ramp', () => {
    const issues = validate(parse('Start\nFollow Track\nStop'), undefined, 'jump');
    expect(issues.some((i) => /circuit/.test(i.message))).toBe(true);
  });

  it('Launch respects the speed the student set', () => {
    const slow = play('Start\nSet Max Speed 6\nLaunch\nStop', 'jump', 90);
    const fast = play('Start\nSet Max Speed 20\nLaunch\nStop', 'jump', 90);
    const maxSlow = Math.max(...slow.frames.map((f) => f.forward));
    const maxFast = Math.max(...fast.frames.map((f) => f.forward));
    expect(maxSlow).toBeLessThan(6.8);
    expect(maxFast).toBeGreaterThan(12);
    expect(slow.monitor.result!.reachedRamp).toBe(true);
    expect(fast.monitor.result!.success).toBe(true);
    // A slower run-up must produce a lower jump, not the same one.
    expect(fast.monitor.result!.maxHeight).toBeGreaterThan(slow.monitor.result!.maxHeight);
  });
});
