import { beforeAll, describe, expect, it } from 'vitest';
import { previewRoute } from '../../src/app/preview';
import { ProgramRunner } from '../../src/app/runner';
import { NO_INPUT } from '../../src/sim/types';
import { Sim, loadRapier } from '../../src/sim/world';
import { buildCenterline, CIRCUITS } from '../../src/sim/circuit';
import { parse } from '../../src/scripting/parser';

beforeAll(async () => {
  await loadRapier();
});

const preview = (code: string, layout: 'stadium' | 'oval' | 'grand' = 'stadium') =>
  previewRoute(parse(code), layout);

const endOf = (code: string) => {
  const p = preview(code).points;
  return p[p.length - 1]!;
};

/** Runs the program for real and returns where the car ends up (once it has stopped). */
function driveForReal(code: string) {
  const sim = new Sim('rocket', undefined, 'stadium');
  for (let i = 0; i < 240; i++) sim.step();
  sim.updateTelemetry();
  const runner = new ProgramRunner(sim, parse(code));
  let t = 0;
  while (!runner.finished && t < 180) {
    runner.step();
    sim.input = runner.input;
    for (let k = 0; k < 2; k++) sim.step();
    sim.updateTelemetry();
    t += 2 / 120;
  }
  sim.holdBrake = true;
  sim.input = NO_INPUT;
  for (let i = 0; i < 300; i++) sim.step();
  sim.updateTelemetry();
  const tel = sim.telemetry;
  const out = {
    x: tel.position[0],
    z: tel.position[2],
    heading: tel.heading,
    distance: tel.distance,
  };
  sim.dispose();
  return out;
}

describe('route preview', () => {
  it('drives the distance the program asks for', () => {
    const p = preview('Start\nDrive Forward 40\nStop');
    expect(p.distance).toBeGreaterThan(38);
    expect(p.distance).toBeLessThan(46);
    expect(p.points.length).toBeGreaterThan(3);
    const end = endOf('Start\nDrive Forward 40\nStop');
    const cl = buildCenterline(CIRCUITS.stadium);
    const dx = end[0] - cl.spawnPos[0];
    const dz = end[1] - cl.spawnPos[2];
    expect(Math.hypot(dx, dz)).toBeGreaterThan(37);
  });

  it('turns the car to the asked heading', () => {
    const cl = buildCenterline(CIRCUITS.stadium);
    const p = preview('Start\nTurn Left 90\nStop');
    const turned = Math.abs(
      Math.atan2(Math.sin(p.heading - cl.startYaw), Math.cos(p.heading - cl.startYaw)),
    );
    expect(turned).toBeGreaterThan((88 * Math.PI) / 180);
    expect(turned).toBeLessThan((92 * Math.PI) / 180);
  });

  it('closes a four-corner route (four sides, four turns)', () => {
    const code = `Start
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Drive Forward 15
Turn Left 90
Stop`;
    const p = preview(code);
    const start = p.points[0]!;
    const end = p.points[p.points.length - 1]!;
    expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeLessThan(3);
    expect(p.distance).toBeGreaterThan(90);
    expect(p.distance).toBeLessThan(115);
  });

  it('follows the centreline for one lap', () => {
    const cl = buildCenterline(CIRCUITS.stadium);
    const p = preview('Start\nSet Max Speed 18\nFollow Track\nStop');
    expect(p.distance).toBeGreaterThan(cl.length - 20);
    expect(p.distance).toBeLessThan(cl.length + 40);
    const start = p.points[0]!;
    const end = p.points[p.points.length - 1]!;
    expect(Math.hypot(end[0] - start[0], end[1] - start[1])).toBeLessThan(12);
    expect(p.lap).toBe(1);
  });

  it('agrees with the car on a straight-and-brake program', () => {
    const code = `Start
Accelerate 8
Drive Forward 30
Brake 4
Drive Forward 10
Stop`;
    const end = endOf(code);
    const real = driveForReal(code);
    expect(Math.hypot(end[0] - real.x, end[1] - real.z)).toBeLessThan(6);
  });

  it('agrees with the car on a single turn', () => {
    const code = 'Start\nDrive Forward 12\nTurn Left 90\nDrive Forward 5\nStop';
    const end = endOf(code);
    const real = driveForReal(code);
    expect(Math.hypot(end[0] - real.x, end[1] - real.z)).toBeLessThan(5);
  });

  it('says Launch needs the ramp instead of pretending', () => {
    const p = preview('Start\nLaunch\nStop');
    expect(p.needsRamp).toBe(true);
    expect(p.points.length).toBe(0);
  });

  it('stops at Stop and does not run past it', () => {
    const p = preview('Start\nDrive Forward 10\nStop\nDrive Forward 10');
    expect(p.distance).toBeLessThan(16);
  });
});
