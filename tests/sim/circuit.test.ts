import { beforeAll, describe, expect, it } from 'vitest';
import {
  CIRCUITS,
  buildCenterline,
  pointAt,
  projectOnCenterline,
  type TrackLayout,
} from '../../src/sim/circuit';
import { NO_INPUT } from '../../src/sim/types';
import { Sim, loadRapier } from '../../src/sim/world';
import type { V3 } from '../../src/physics/math';

beforeAll(async () => {
  await loadRapier();
});

const LAYOUTS = Object.keys(CIRCUITS) as TrackLayout[];
const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

/** A simple Stanley-style follower, only used by these tests. */
function drive(sim: Sim, seconds: number, throttle = 0.18) {
  let hint = -1;
  const cl = sim.circuit!;
  for (let i = 0; i < seconds * 120; i++) {
    const t = sim.telemetry;
    const pr = projectOnCenterline(cl, t.position, hint);
    hint = pr.index;
    const look = pointAt(cl, pr.s + 12);
    const targetYaw = Math.atan2(look.pos[0] - t.position[0], look.pos[2] - t.position[2]);
    const err = norm(targetYaw - t.heading);
    sim.input = {
      ...NO_INPUT,
      throttle,
      steer: Math.max(-1, Math.min(1, err * 2.2 - pr.lateral * 0.06)),
    };
    sim.step();
    sim.updateTelemetry();
  }
  return sim.telemetry;
}

describe('circuit geometry', () => {
  it.each(LAYOUTS)('%s is a closed loop with sane dimensions', (id) => {
    const cl = buildCenterline(CIRCUITS[id]);
    expect(cl.closed).toBe(true);
    expect(cl.length).toBeGreaterThan(150);
    expect(cl.length).toBeLessThan(1200);
    expect(cl.points.length).toBeGreaterThan(150);
    // Every sample sits at its recorded arc length (samples are ~1 m apart).
    expect(cl.s[cl.s.length - 1]!).toBeCloseTo(cl.length, 0);
    // The gate is behind the spawn point.
    expect(cl.spawnPos[2]).toBeGreaterThan(cl.startPos[2] - 1);
  });

  it('projects a point on the centreline to its arc length and zero offset', () => {
    const cl = buildCenterline(CIRCUITS.stadium);
    const pr = projectOnCenterline(cl, [0, 0, 30] as V3);
    expect(pr.s).toBeGreaterThan(28);
    expect(pr.s).toBeLessThan(32);
    expect(Math.abs(pr.lateral)).toBeLessThan(0.6);
  });

  it('reports a positive lateral offset to the left of travel', () => {
    const cl = buildCenterline(CIRCUITS.stadium);
    const left = projectOnCenterline(cl, [3, 0, 30] as V3);
    expect(left.lateral).toBeGreaterThan(2.4);
    const right = projectOnCenterline(cl, [-3, 0, 30] as V3);
    expect(right.lateral).toBeLessThan(-2.4);
  });

  it('finds the nearest point after a teleport even when the hint is stale', () => {
    const cl = buildCenterline(CIRCUITS.stadium);
    // A point on the far straight, with a hint pointing at the first straight.
    const far = pointAt(cl, cl.length * 0.75);
    const pr = projectOnCenterline(cl, far.pos, 0);
    expect(Math.abs(pr.s - cl.length * 0.75)).toBeLessThan(cl.length * 0.1);
  });
});

describe('circuit sim', () => {
  it('spawns just past the start line, on its wheels, and integrates distance', () => {
    const sim = new Sim('rocket', undefined, 'stadium');
    for (let i = 0; i < 240; i++) sim.step();
    sim.updateTelemetry();
    expect(sim.telemetry.wheelsInContact).toBe(4);
    expect(sim.telemetry.distance).toBeLessThan(1);

    sim.input = { ...NO_INPUT, throttle: 0.25 };
    for (let i = 0; i < 360; i++) sim.step();
    sim.updateTelemetry();
    expect(sim.telemetry.distance).toBeGreaterThan(15);
    expect(sim.telemetry.accel).toBeGreaterThan(0);
    expect(sim.telemetry.progress).toBeGreaterThan(0.01);
    expect(sim.telemetry.onTrack).toBe(true);
    sim.dispose();
  });

  it('counts a completed lap when the car follows the centreline', () => {
    const sim = new Sim('rocket', undefined, 'stadium');
    for (let i = 0; i < 240; i++) sim.step();
    const t = drive(sim, 100);
    expect(t.lap).toBeGreaterThanOrEqual(1);
    expect(t.distance).toBeGreaterThan(sim.circuit!.length);
    expect(Math.abs(t.lateral)).toBeLessThan(sim.circuit!.width / 2);
    sim.dispose();
  });

  it('flags the car as off track when it drives straight off the lane', () => {
    const sim = new Sim('rocket', undefined, 'stadium');
    for (let i = 0; i < 240; i++) sim.step();
    sim.input = { ...NO_INPUT, throttle: 0.35 };
    let offAt = -1;
    for (let i = 0; i < 120 * 20 && offAt < 0; i++) {
      sim.step();
      sim.updateTelemetry();
      if (!sim.telemetry.onTrack) offAt = sim.time;
    }
    expect(offAt).toBeGreaterThan(0);
    sim.dispose();
  });
});
