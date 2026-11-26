/**
 * The teaching circuit: a closed loop built from straights and circular arcs.
 *
 * Same module feeds three consumers, so the visuals, the maths and the progress readout can
 * never disagree:
 *   - the 3D ribbon (src/scene/track/Track.tsx)
 *   - the progress / lap / off-track readout (src/sim/world.ts)
 *   - the symbolic path preview used by the program editor (later phase)
 *
 * World frame: +Y up, yaw 0 faces +Z, +X is the car's left. Positive arc angle = left turn.
 */
import { add, length, scale, sub, type V3 } from '../physics/math';

export type Segment =
  | { kind: 'straight'; length: number }
  | { kind: 'arc'; radius: number; angle: number };

export interface CircuitSpec {
  id: TrackLayout;
  label: string;
  labelZh: string;
  segments: Segment[];
  /** Lane width, m (the car is 2 m wide). */
  width: number;
}

export type TrackLayout = 'oval' | 'stadium' | 'grand';

export interface Centerline {
  spec: CircuitSpec;
  /** Samples around the loop; the last sample is not the first again. */
  points: V3[];
  /** Arc length at each sample, m. */
  s: number[];
  /** Unit tangent at each sample. */
  dir: V3[];
  length: number;
  width: number;
  closed: boolean;
  startPos: V3;
  startYaw: number;
  /** Where the car is parked: just past the start line, so the gate is visible behind it. */
  spawnPos: V3;
}

const SAMPLE = 1;

export const dirOf = (theta: number): V3 => [Math.sin(theta), 0, Math.cos(theta)];
export const leftOf = (theta: number): V3 => [Math.cos(theta), 0, -Math.sin(theta)];

export function buildCenterline(spec: CircuitSpec, sample = SAMPLE): Centerline {
  const points: V3[] = [];
  const sAt: number[] = [];
  const dirs: V3[] = [];

  let p: V3 = [0, 0, 0];
  let theta = 0;
  let s = 0;

  const push = (pt: V3, d: V3, arc: number) => {
    points.push([pt[0], 0, pt[2]]);
    sAt.push(arc);
    dirs.push(d);
  };
  push(p, dirOf(theta), s);

  for (const seg of spec.segments) {
    if (seg.kind === 'straight') {
      const n = Math.max(1, Math.round(seg.length / sample));
      const d = dirOf(theta);
      for (let i = 1; i <= n; i++) {
        const t = (i / n) * seg.length;
        push([p[0] + d[0] * t, 0, p[2] + d[2] * t], d, s + t);
      }
      p = [p[0] + d[0] * seg.length, 0, p[2] + d[2] * seg.length];
      s += seg.length;
    } else {
      const r = seg.radius;
      const sign = seg.angle < 0 ? -1 : 1;
      const total = Math.abs(seg.angle);
      const centre = add(p, scale(leftOf(theta), r * sign));
      const n = Math.max(2, Math.round((total * r) / sample));
      for (let i = 1; i <= n; i++) {
        const phi = (i / n) * total;
        const th = theta + phi * sign;
        const pt = sub(centre, scale(leftOf(th), r * sign));
        push(pt, dirOf(th), s + (i / n) * (total * r));
      }
      theta += total * sign;
      p = sub(centre, scale(leftOf(theta), r * sign));
      s += total * r;
    }
  }

  const gap = length([points[0]![0] - p[0], 0, points[0]![2] - p[2]]);
  const spawnIndex = Math.min(points.length - 1, 4);
  const spawn = points[spawnIndex]!;

  return {
    spec,
    points,
    s: sAt,
    dir: dirs,
    length: s,
    width: spec.width,
    closed: gap < 0.75,
    startPos: [points[0]![0], 0, points[0]![2]],
    startYaw: Math.atan2(dirs[0]![0], dirs[0]![2]),
    spawnPos: [spawn[0], 0, spawn[2]],
  };
}

/** Two straights joined by two half-circles. Closed by construction. */
function stadium(straight: number, radius: number): Segment[] {
  return [
    { kind: 'straight', length: straight },
    { kind: 'arc', radius, angle: Math.PI },
    { kind: 'straight', length: straight },
    { kind: 'arc', radius, angle: Math.PI },
  ];
}

/** A rectangle with quarter-circle corners. Closed by construction. */
function roundedRect(lenA: number, lenB: number, radius: number): Segment[] {
  const out: Segment[] = [];
  for (let i = 0; i < 2; i++) {
    out.push({ kind: 'straight', length: lenA }, { kind: 'arc', radius, angle: Math.PI / 2 });
    out.push({ kind: 'straight', length: lenB }, { kind: 'arc', radius, angle: Math.PI / 2 });
  }
  return out;
}

export const CIRCUITS: Record<TrackLayout, CircuitSpec> = {
  oval: { id: 'oval', label: 'Oval', labelZh: '椭圆赛道', segments: stadium(120, 34), width: 12 },
  stadium: {
    id: 'stadium',
    label: 'Stadium',
    labelZh: '直道环形',
    segments: stadium(64, 21),
    width: 12,
  },
  grand: {
    id: 'grand',
    label: 'Grand circuit',
    labelZh: '完整环线',
    segments: roundedRect(78, 44, 24),
    width: 12,
  },
};

export interface Projection {
  /** Arc length from the start line, m. */
  s: number;
  /** Signed distance from the centreline, m (+ = left of travel). */
  lateral: number;
  tangent: V3;
  /** Index of the sample the projection sits after. */
  index: number;
}

/**
 * Closest point on the centreline. Pass the previous index as a hint so the search is local
 * (one frame of driving never moves the car far along the loop).
 */
export function projectOnCenterline(cl: Centerline, p: V3, hint = -1): Projection {
  const n = cl.points.length;
  let best: Projection = { s: 0, lateral: 0, tangent: cl.dir[0]!, index: 0 };
  let bestD2 = Infinity;

  const scan = (i: number) => {
    const a = cl.points[i]!;
    const b = cl.points[(i + 1) % n]!;
    const abx = b[0] - a[0];
    const abz = b[2] - a[2];
    const len2 = abx * abx + abz * abz || 1e-6;
    const t = Math.max(0, Math.min(1, ((p[0] - a[0]) * abx + (p[2] - a[2]) * abz) / len2));
    const cx = a[0] + abx * t;
    const cz = a[2] + abz * t;
    const dx = p[0] - cx;
    const dz = p[2] - cz;
    const d2 = dx * dx + dz * dz;
    if (d2 >= bestD2) return;
    const d = cl.dir[i]!;
    bestD2 = d2;
    const sA = cl.s[i]!;
    const sB = i + 1 < n ? cl.s[i + 1]! : cl.length;
    best = {
      s: sA + (sB - sA) * t,
      lateral: dx * d[2] + dz * -d[0],
      tangent: d,
      index: i,
    };
  };

  if (hint >= 0) {
    for (let k = -12; k <= 24; k++) scan((((hint + k) % n) + n) % n);
    // Fell off the local window (teleport, reset, or a very fast car): rescan everything.
    if (bestD2 > 900) {
      bestD2 = Infinity;
      for (let i = 0; i < n; i++) scan(i);
    }
  } else {
    for (let i = 0; i < n; i++) scan(i);
  }
  return best;
}

/** Centreline sample at arc length `s` (wraps around the loop). */
export function pointAt(cl: Centerline, s: number): { pos: V3; dir: V3 } {
  const L = cl.length;
  const wrapped = ((s % L) + L) % L;
  const i = Math.min(cl.points.length - 1, Math.max(0, Math.round(wrapped)));
  return { pos: cl.points[i]!, dir: cl.dir[i]! };
}
