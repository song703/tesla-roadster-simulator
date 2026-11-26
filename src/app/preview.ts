/**
 * Route preview: a fast kinematic dry run of the program, drawn before the car moves.
 *
 * It replays the *same* command semantics as ProgramRunner (accelerate/brake/drive/turn/follow/
 * wait/if/repeat) with the same shared constants, so what the blue line shows is what the car
 * will actually do — not the centreline. Nothing here touches the physics world.
 */
import { Interpreter, type Task } from '../scripting/interpreter';
import type { Program } from '../scripting/ast';
import { LIMITS, type Limits } from '../scripting/limits';
import { ScriptError } from '../scripting/tokens';
import {
  CIRCUITS,
  buildCenterline,
  pointAt,
  projectOnCenterline,
  type Centerline,
  type TrackLayout,
} from '../sim/circuit';
import {
  BRAKE_DECEL,
  CURVE_LAT_ACCEL,
  DEFAULT_DRIVE_SPEED,
  REVERSE_SPEED,
  TURN_RADIUS,
  TURN_SPEED,
} from './motion';

const DT = 1 / 30;
const DEG = Math.PI / 180;
const clamp = (v: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, v));
const norm = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));

const TURN_UNWIND = 10 * DEG;
const TURN_TOLERANCE = 0.5 * DEG;

export interface PreviewResult {
  /** Polyline in world space, [x, z]. */
  points: [number, number][];
  /** Path length, m. */
  distance: number;
  /** Simulated time, s. */
  duration: number;
  /** Laps completed. */
  lap: number;
  /** Heading at the end of the run, rad. */
  heading: number;
  /** True when the whole program was simulated (not cut off by a limit or an error). */
  complete: boolean;
  /** The program uses Launch, which only exists on the curl ramp. */
  needsRamp: boolean;
}

const EMPTY: PreviewResult = {
  points: [],
  distance: 0,
  duration: 0,
  lap: 0,
  heading: 0,
  complete: false,
  needsRamp: false,
};

interface State {
  x: number;
  z: number;
  heading: number;
  speed: number;
  cruise: number;
  maxSpeed: number;
  accelLimit: number;
  distance: number;
  time: number;
  lap: number;
  /** Arc length along the centreline while following it. */
  laneS: number;
  lateral: number;
  progress: number;
}

export function previewRoute(
  program: Program,
  layout: TrackLayout,
  limits: Limits = LIMITS,
): PreviewResult {
  const cl: Centerline = buildCenterline(CIRCUITS[layout]);
  const L = cl.length;
  const state: State = {
    x: cl.spawnPos[0],
    z: cl.spawnPos[2],
    heading: cl.startYaw,
    speed: 0,
    cruise: 0,
    maxSpeed: 22,
    accelLimit: 6,
    distance: 0,
    time: 0,
    lap: 0,
    laneS: projectOnCenterline(cl, cl.spawnPos).s,
    lateral: 0,
    progress: 0,
  };

  const points: [number, number][] = [[state.x, state.z]];
  const budget = Math.min(limits.maxSimSeconds, 150);
  let needsRamp = false;

  const pushPoint = () => {
    const last = points[points.length - 1]!;
    if (Math.hypot(state.x - last[0], state.z - last[1]) < 0.4) return;
    if (points.length < 4000) points.push([state.x, state.z]);
  };

  /** One kinematic step towards `target` speed along the current heading. */
  const advance = (target: number, dt = DT): void => {
    const err = target - state.speed;
    const accel = clamp(err * 9, -BRAKE_DECEL, state.accelLimit);
    state.speed = err === 0 ? target : state.speed + accel * dt;
    if (Math.abs(target - state.speed) < 0.03) state.speed = target;
    state.x += Math.sin(state.heading) * state.speed * dt;
    state.z += Math.cos(state.heading) * state.speed * dt;
    state.distance += Math.abs(state.speed) * dt;
    state.time += dt;
  };

  const advanceArc = (steer: number, target: number, dt = DT): void => {
    const forwards = Math.sign(state.speed) || 1;
    state.heading = norm(
      state.heading + ((steer * forwards * Math.abs(state.speed)) / TURN_RADIUS) * dt,
    );
    advance(target, dt);
  };

  const followLane = (target: number, dt = DT): void => {
    const v = Math.max(0, target);
    state.speed = v;
    const ds = v * dt;
    state.laneS += ds;
    state.distance += ds;
    state.time += dt;
    state.lap = Math.floor(state.laneS / L);
    state.progress = (state.laneS % L) / L;
    const at = pointAt(cl, state.laneS);
    state.x = at.pos[0];
    state.z = at.pos[2];
    state.heading = Math.atan2(at.dir[0], at.dir[2]);
    state.lateral = 0;
  };

  const speedTarget = (): number =>
    state.cruise > 0.6 ? Math.min(state.cruise, state.maxSpeed) : state.maxSpeed;

  const interp = new Interpreter(program, {
    limits,
    readState: () => ({
      speed: Math.abs(state.speed),
      accel: 0,
      distance: state.distance,
      time: state.time,
      progress: state.progress,
      lap: state.lap,
      lateral: state.lateral,
      ontrack: true,
      heading: state.heading,
      altitude: 0,
      air: 0,
      upright: 1,
    }),
  });

  const turnSign = (task: Extract<Task, { kind: 'turn' }>) => (task.dir === 'left' ? 1 : -1);

  try {
    for (;;) {
      const task = interp.next();
      if (!task) break;
      if (task.kind === 'stop') break;
      if (task.kind === 'setMaxSpeed') {
        state.maxSpeed = Math.min(Math.max(0, task.value), 90);
        continue;
      }
      if (task.kind === 'setAcceleration') {
        state.accelLimit = clamp(task.value, 0.2, 20);
        continue;
      }
      if (task.kind === 'record') continue;
      if (task.kind === 'launch') {
        needsRamp = true;
        break;
      }

      let guard = 0;
      if (task.kind === 'accelerate') {
        state.cruise = clamp(state.cruise + task.value, 0, state.maxSpeed);
        const target = state.cruise;
        const t0 = state.time;
        do {
          advance(target);
          pushPoint();
        } while (Math.abs(state.speed - target) > 0.3 || state.time - t0 < 0.2);
      } else if (task.kind === 'brake') {
        state.cruise = clamp(state.cruise - task.value, 0, state.maxSpeed);
        const target = state.cruise;
        const t0 = state.time;
        do {
          advance(target);
          pushPoint();
        } while (state.speed > target + 0.3 || state.time - t0 < 0.2);
      } else if (task.kind === 'drive') {
        const forward = task.dir === 'forward';
        const cruise =
          state.cruise > 0.6 ? Math.min(state.cruise, state.maxSpeed) : DEFAULT_DRIVE_SPEED;
        const target = forward ? cruise : -REVERSE_SPEED;
        const d0 = state.distance;
        do {
          advance(target);
          pushPoint();
        } while (state.distance - d0 < task.distance && state.time < budget && ++guard < 9000);
      } else if (task.kind === 'turn') {
        const sgn = turnSign(task);
        // Brake to the turn speed first, then trace a fixed-radius arc.
        while (state.speed > TURN_SPEED + 0.6 && state.time < budget) {
          advance(TURN_SPEED);
          pushPoint();
        }
        const to = norm(state.heading + sgn * task.degrees * DEG);
        do {
          const err = norm(to - state.heading);
          const steer = Math.abs(err) > TURN_UNWIND ? sgn : clamp(err / TURN_UNWIND, -1, 1);
          advanceArc(steer, TURN_SPEED);
          pushPoint();
          if (Math.abs(err) < TURN_TOLERANCE) break;
          if (sgn * err < -TURN_TOLERANCE) break;
        } while (state.time < budget && ++guard < 9000);
      } else if (task.kind === 'followTrack') {
        const target = speedTarget();
        const lap0 = Math.floor(state.laneS / L);
        // Speed cap from curvature, sampled ahead of the car.
        do {
          const here = pointAt(cl, state.laneS);
          const ahead = pointAt(cl, state.laneS + 12);
          const k =
            Math.abs(
              norm(Math.atan2(ahead.dir[0], ahead.dir[2]) - Math.atan2(here.dir[0], here.dir[2])),
            ) / 12;
          const vMax = k > 1e-4 ? Math.sqrt(CURVE_LAT_ACCEL / k) : Infinity;
          followLane(Math.min(target, vMax));
          pushPoint();
        } while (state.laneS - lap0 * L < L + 2 && state.time < budget && ++guard < 20000);
      } else if (task.kind === 'wait') {
        while (state.speed > 0.05 && state.time < budget) {
          advance(0);
          pushPoint();
        }
        state.speed = 0;
        state.time += task.seconds;
      }

      if (state.time >= budget) break;
    }
  } catch (e) {
    if (!(e instanceof ScriptError)) throw e;
    return {
      ...EMPTY,
      points,
      distance: state.distance,
      duration: state.time,
      lap: state.lap,
      heading: state.heading,
    };
  }

  return {
    points: needsRamp ? [] : points,
    distance: state.distance,
    duration: state.time,
    lap: state.lap,
    heading: state.heading,
    complete: !needsRamp,
    needsRamp,
  };
}
