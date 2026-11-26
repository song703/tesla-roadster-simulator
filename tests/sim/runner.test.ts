import { beforeAll, describe, expect, it } from 'vitest';
import { ProgramRunner } from '../../src/app/runner';
import { parse } from '../../src/scripting/parser';
import { SAMPLES } from '../../src/scripting/samples';
import { Sim, loadRapier } from '../../src/sim/world';

beforeAll(async () => {
  await loadRapier();
});

/** Run a program on the real physics until it finishes (or the budget runs out). */
function play(code: string, maxSeconds = 200) {
  const sim = new Sim('rocket', undefined, 'stadium');
  for (let i = 0; i < 240; i++) sim.step();
  sim.updateTelemetry();

  const runner = new ProgramRunner(sim, parse(code));
  let t = 0;
  let maxSpeed = 0;
  while (!runner.finished && t < maxSeconds) {
    runner.step();
    sim.input = runner.input;
    for (let k = 0; k < 2; k++) sim.step();
    sim.updateTelemetry();
    maxSpeed = Math.max(maxSpeed, sim.telemetry.speed);
    t += 2 / 120;
  }
  return { sim, runner, seconds: t, maxSpeed };
}

describe('program runner', () => {
  it('drives a full lap from the beginner sample', () => {
    const { sim, runner } = play(SAMPLES[0]!.code, 180);
    expect(runner.status).toBe('done');
    expect(sim.telemetry.lap).toBeGreaterThanOrEqual(1);
    expect(sim.telemetry.onTrack).toBe(true);
    sim.dispose();
  });

  it('obeys Set Max Speed', () => {
    const { sim, runner, maxSpeed } = play(
      `Start
Set Max Speed 6
Drive Forward 80
Stop`,
      120,
    );
    expect(runner.status).toBe('done');
    expect(maxSpeed).toBeLessThan(8);
    expect(sim.telemetry.distance).toBeGreaterThanOrEqual(75);
    sim.dispose();
  });

  it('turns the car by the requested angle while rolling', () => {
    const start = 0;
    const { sim, runner } = play(
      `Start
Turn Left 90
Stop`,
      40,
    );
    expect(runner.status).toBe('done');
    const heading = ((sim.telemetry.heading - start) * 180) / Math.PI;
    expect(heading).toBeGreaterThan(70);
    expect(heading).toBeLessThan(110);
    sim.dispose();
  });

  it('stops when the program says Stop', () => {
    const { sim, runner } = play(
      `Start
Accelerate 6
Wait 2
Stop`,
      60,
    );
    expect(runner.status).toBe('done');
    expect(sim.telemetry.speed).toBeLessThan(1.5);
    sim.dispose();
  });

  it('surfaces maths errors with a line number', () => {
    const { runner } = play(
      `Start
Accelerate 4 / 0
Stop`,
      20,
    );
    expect(runner.status).toBe('error');
    expect(runner.error?.message).toMatch(/divide by zero/);
    expect(runner.error?.line).toBe(2);
  });

  it('records data rows on demand', () => {
    const { runner } = play(
      `Start
Accelerate 3
Record Data
Wait 1
Record Data
Stop`,
      40,
    );
    expect(runner.records.length).toBe(2);
    expect(runner.records[0]!.time).toBeLessThan(runner.records[1]!.time);
  });
});
