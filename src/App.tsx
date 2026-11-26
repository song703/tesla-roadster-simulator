/** App shell: the classroom layout (Shell) with the 3D scene inside it. */
import { lazy, Suspense, useEffect, useState } from 'react';
import { host } from './app/host';
import { attachKeyboard } from './app/input';
import AudioBridge from './audio/AudioBridge';
import { SAMPLES } from './scripting/samples';
import ArticleOverlay from './ui/ArticleOverlay';
import { useApp } from './state/store';
import { Shell } from './ui/Shell';

const Experience = lazy(() => import('./scene/Experience'));

function hasWebGL2(): boolean {
  try {
    return !!document.createElement('canvas').getContext('webgl2');
  } catch {
    return false;
  }
}

function NoWebGL() {
  return (
    <main className="nowebgl">
      <h1>Tesla Roadster 2 STEM Programming Simulator</h1>
      <p className="muted">Unofficial educational project. Not affiliated with Tesla.</p>
      <p>
        Your browser can’t run the 3D simulator because WebGL 2 isn’t available. You can still read
        how the physics works.
      </p>
      <p>
        <a className="btn btn-dark" href={`${import.meta.env.BASE_URL}how-it-works/`}>
          How the physics works
        </a>
      </p>
    </main>
  );
}

export function App() {
  const [webgl] = useState(hasWebGL2);
  const set = useApp((s) => s.set);
  const articleOpen = useApp((s) => s.articleOpen);

  useEffect(() => attachKeyboard(host.onAction, () => !useApp.getState().articleOpen), []);

  // ?play=beginner|intermediate|advanced|ramp runs that sample once the scene is ready.
  // ramp switches to the curl-ramp site first, so the cold-gas launch is the real sim.
  useEffect(() => {
    const id = new URLSearchParams(window.location.search).get('play');
    const sample = SAMPLES.find((s) => s.id === id);
    if (!sample) return;
    let started = false;
    const unsub = useApp.subscribe((state) => {
      if (started || state.load.stage !== 'ready') return;
      if (host.site !== sample.site) {
        void host.switchSite(sample.site);
        return;
      }
      started = true;
      useApp.getState().set({
        program: sample.code,
        tutorialOpen: false,
        muted: true,
      });
      window.setTimeout(() => host.runProgram(sample.code), 700);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!webgl) return;
    set({ load: { stage: 'scene', progress: 0.2, label: 'Loading scene' } });
    const onFirst = () => {
      host
        .load((p, label) =>
          set({ load: { stage: p >= 1 ? 'ready' : 'physics', progress: 0.4 + 0.6 * p, label } }),
        )
        .catch(() => set({ load: { stage: 'error', progress: 0, label: 'Error' } }));
    };
    window.addEventListener('trs:first-frame', onFirst, { once: true });
    return () => window.removeEventListener('trs:first-frame', onFirst);
  }, [webgl, set]);

  if (!webgl) return <NoWebGL />;
  return (
    <>
      <AudioBridge />
      {articleOpen && <ArticleOverlay />}
      <Shell
        scene={
          <Suspense fallback={null}>
            <Experience />
          </Suspense>
        }
      />
    </>
  );
}
