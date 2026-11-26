/**
 * The classroom shell: title bar, the 3D stage on the left (65 %), the white programming panel on
 * the right (35 %), the view buttons under the stage and the live STEM readout.
 */
import type { ReactNode } from 'react';
import { host } from '../app/host';
import type { TrackLayout } from '../sim/circuit';
import { viewCtl } from '../scene/cameras/viewCtl';
import { useApp } from '../state/store';
import { DataPanel } from './DataPanel';
import { ProgramPanel } from './ProgramPanel';
import { TutorialModal } from './TutorialModal';

const VIEW_BUTTONS: { label: string; command: Parameters<typeof viewCtl.push>[0] }[] = [
  { label: 'Rotate Left', command: { kind: 'rotate', dir: -1 } },
  { label: 'Rotate Right', command: { kind: 'rotate', dir: 1 } },
  { label: 'Up', command: { kind: 'tilt', dir: 1 } },
  { label: 'Down', command: { kind: 'tilt', dir: -1 } },
  { label: 'Zoom In', command: { kind: 'zoom', dir: -1 } },
  { label: 'Zoom Out', command: { kind: 'zoom', dir: 1 } },
  { label: 'Centre', command: { kind: 'reset' } },
];

function Loading() {
  const load = useApp((s) => s.load);
  const pct = Math.round(load.progress * 100);
  return (
    <div className="stage-loading" role="status">
      <div className="loading-bar">
        <div style={{ width: `${pct}%` }} />
      </div>
      <span>
        {load.stage === 'error' ? 'Could not load the physics engine' : load.label || 'Loading'}
      </span>
    </div>
  );
}

export function Shell({ scene }: { scene: ReactNode }) {
  const load = useApp((s) => s.load);
  const paused = useApp((s) => s.paused);
  const preview = useApp((s) => s.previewPath);
  const tutorialOpen = useApp((s) => s.tutorialOpen);
  const site = useApp((s) => s.site);
  const mode = useApp((s) => s.mode);
  const track = useApp((s) => s.track);
  const muted = useApp((s) => s.muted);
  const set = useApp((s) => s.set);
  const ready = load.stage === 'ready';

  return (
    <div className="app">
      <header className="app-header">
        <div className="app-headings">
          <h1 className="app-title">Tesla Roadster 2 STEM Programming Simulator</h1>
          <p className="app-sub">
            Use the programming commands to create a driving route for the car, then click Run /
            Pause to execute the instructions.
          </p>
        </div>
        <span className="app-badge">Unofficial educational project</span>
      </header>

      <div className="workspace">
        <section className="stage" aria-label="3D driving circuit">
          <div className="stage-canvas">
            {scene}
            {!ready && <Loading />}
          </div>

          <div className="view-bar">
            <span className="view-bar-label">View</span>
            {VIEW_BUTTONS.map((b) => (
              <button
                key={b.label}
                type="button"
                className="btn btn-view"
                disabled={site === 'jump'}
                onClick={() => viewCtl.push(b.command)}
              >
                {b.label}
              </button>
            ))}
            <label className="route-picker">
              <span className="view-bar-label">Route</span>
              <select
                className="sample-select"
                aria-label="Circuit layout"
                value={track}
                disabled={site === 'jump'}
                onChange={(e) => host.switchTrack(e.target.value as TrackLayout)}
              >
                <option value="stadium">Stadium</option>
                <option value="oval">Oval</option>
                <option value="grand">Grand circuit</option>
              </select>
            </label>
          </div>

          <DataPanel />
        </section>

        <aside className="panel" aria-label="Programming panel">
          <div className="panel-head">
            <button
              type="button"
              className="btn btn-dark"
              onClick={() => set({ tutorialOpen: true })}
            >
              Tutorial
            </button>
            <button
              type="button"
              className={muted ? 'btn btn-tiny' : 'btn btn-tiny is-on'}
              aria-pressed={!muted}
              title={muted ? 'Turn the sound on' : 'Mute the sound'}
              onClick={() => set({ muted: !muted })}
            >
              {muted ? 'Sound off' : 'Sound on'}
            </button>
            <div className="site-switch" role="group" aria-label="Site">
              <button
                type="button"
                className={site === 'circuit' ? 'seg is-on' : 'seg'}
                aria-pressed={site === 'circuit'}
                onClick={() => host.switchSite('circuit')}
              >
                Circuit
              </button>
              <button
                type="button"
                className={site === 'jump' ? 'seg is-on' : 'seg'}
                aria-pressed={site === 'jump'}
                onClick={() => host.switchSite('jump')}
              >
                Curl ramp
              </button>
            </div>
          </div>

          <div className="panel-body">
            <ProgramPanel />
          </div>

          <div className="control-bar">
            <button type="button" className="btn btn-run" onClick={() => host.runToggle()}>
              {paused ? 'Resume' : mode === 'program' ? 'Pause' : 'Run / Pause'}
            </button>
            <button type="button" className="btn" onClick={() => host.reset()}>
              Reset
            </button>
            <button
              type="button"
              className={preview ? 'btn is-on' : 'btn'}
              aria-pressed={preview}
              disabled={site === 'jump'}
              title="Draw the route the current program will drive"
              onClick={() => set({ previewPath: !preview })}
            >
              Path Preview
            </button>
          </div>
        </aside>
      </div>

      {tutorialOpen && <TutorialModal onClose={() => set({ tutorialOpen: false })} />}
    </div>
  );
}
