/**
 * Live STEM readout under the 3D view. Reads the sim's telemetry at 10 Hz, so the numbers
 * always match what the car is physically doing (no separate bookkeeping).
 */
import { useEffect, useState } from 'react';
import { host } from '../app/host';

interface Snapshot {
  speed: number;
  accel: number;
  distance: number;
  time: number;
  position: [number, number, number];
  progress: number;
  lap: number;
  onTrack: boolean;
  heading: number;
}

function useSnapshot(interval = 100): Snapshot | null {
  const [snap, setSnap] = useState<Snapshot | null>(null);
  useEffect(() => {
    let raf = 0;
    let last = 0;
    const loop = (now: number) => {
      raf = requestAnimationFrame(loop);
      if (now - last < interval) return;
      last = now;
      const t = host.sim?.telemetry;
      if (!t) return;
      setSnap({
        speed: t.speed,
        accel: t.accel,
        distance: t.distance,
        time: t.time,
        position: [t.position[0], t.position[1], t.position[2]],
        progress: t.progress,
        lap: t.lap,
        onTrack: t.onTrack,
        heading: t.heading,
      });
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, [interval]);
  return snap;
}

const f = (v: number, digits = 1) => (Number.isFinite(v) ? v.toFixed(digits) : '—');

function Cell({
  label,
  value,
  unit,
  wide,
}: {
  label: string;
  value: string;
  unit?: string;
  wide?: boolean;
}) {
  return (
    <div className={wide ? 'cell cell-wide' : 'cell'}>
      <div className="cell-label">{label}</div>
      <div className="cell-value">
        {value}
        {unit ? <span className="cell-unit">{unit}</span> : null}
      </div>
    </div>
  );
}

export function DataPanel() {
  const s = useSnapshot();
  const progress = Math.max(0, Math.min(1, s?.progress ?? 0));
  return (
    <div className="stage-data" aria-label="Live physics data">
      <Cell label="Speed" value={f(s?.speed ?? 0)} unit="m/s" />
      <Cell label="Acceleration" value={f(s?.accel ?? 0, 2)} unit="m/s²" />
      <Cell label="Distance" value={f(s?.distance ?? 0)} unit="m" />
      <Cell label="Time" value={f(s?.time ?? 0)} unit="s" />
      <Cell
        label="Position"
        value={
          s ? `(${f(s.position[0])}, ${f(s.position[1])}, ${f(s.position[2])})` : '(0.0, 0.0, 0.0)'
        }
        unit="m"
        wide
      />
      <div className="cell">
        <div className="cell-label">Heading</div>
        <div className="cell-value heading">
          <span
            className="heading-arrow"
            style={{ transform: `rotate(${-(s?.heading ?? 0) * (180 / Math.PI)}deg)` }}
            aria-hidden="true"
          >
            ▲
          </span>
          {f(((s?.heading ?? 0) * 180) / Math.PI, 0)}°
        </div>
      </div>
      <Cell
        label={s && s.lap > 0 ? `Track progress · lap ${s.lap}` : 'Track progress'}
        value={`${Math.round(progress * 100)}%`}
        wide
      />
      <div className="cell cell-bar">
        <div className="progress">
          <div className="progress-fill" style={{ width: `${progress * 100}%` }} />
        </div>
        <div className={`track-flag ${s?.onTrack ? 'ok' : 'off'}`}>
          {s?.onTrack ? 'On track' : 'Off track'}
        </div>
      </div>
    </div>
  );
}
