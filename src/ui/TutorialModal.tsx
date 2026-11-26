/**
 * Tutorial / student tasks. Three graded missions that map onto the three things the lesson
 * teaches: kinematics parameters, loops, and conditions.
 */
import { useEffect } from 'react';
import { useApp } from '../state/store';

const TASKS = [
  {
    level: 'Beginner',
    zh: '初级任务',
    title: 'Reach the finish line',
    body: 'Set the maximum speed, then let the car follow the track for one lap.',
    goal: 'Goal: complete one lap without leaving the lane.',
  },
  {
    level: 'Intermediate',
    zh: '中级任务',
    title: 'Two clean laps',
    body: 'Wrap the driving commands in a Repeat block so the car drives several laps on its own.',
    goal: 'Goal: use Repeat, keep every lap on track.',
  },
  {
    level: 'Advanced',
    zh: '高级任务',
    title: 'Brake on a condition',
    body: 'Use If … then to change the car’s motion when it is near the finish or above a target speed.',
    goal: 'Goal: a conditional stop or speed change near the gate.',
  },
] as const;

export function TutorialModal({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const esc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-label="Tutorial">
      <div className="modal">
        <header className="modal-head">
          <h2>Tutorial</h2>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            ×
          </button>
        </header>

        <div className="modal-body">
          <section>
            <h3>How to use the simulator</h3>
            <ol className="ticks">
              <li>
                Pick a command block on the right. It is inserted at the cursor, so your existing
                program is never overwritten.
              </li>
              <li>
                Type numbers (or a variable name) in the box next to the block, then press the block
                to add it to the program.
              </li>
              <li>
                Press <b>Path Preview</b> to see the route, then <b>Run / Pause</b> to drive it.
              </li>
              <li>
                <b>Reset</b> puts the car back on the start line and clears the run data.
              </li>
              <li>Drag the 3D view to orbit; use the view buttons under it to rotate and zoom.</li>
            </ol>
          </section>

          <section>
            <h3>Student tasks</h3>
            <div className="tasks">
              {TASKS.map((t) => (
                <article key={t.level} className={`task task-${t.level.toLowerCase()}`}>
                  <div className="task-level">
                    {t.level} <span>{t.zh}</span>
                  </div>
                  <h4>{t.title}</h4>
                  <p>{t.body}</p>
                  <p className="task-goal">{t.goal}</p>
                </article>
              ))}
            </div>
          </section>

          <section>
            <h3>Two sites, one physics engine</h3>
            <p>
              Programs run on <b>both</b> sites. On the <b>Circuit</b> you steer with{' '}
              <code>Follow Track</code>, <code>Turn</code> and <code>Drive</code>. On the{' '}
              <b>Curl ramp</b> the <code>Launch</code> block drives the Roadster up the 170° curl:
              suction holds it upside down, the flight computer rolls it level in mid-air, the
              cold-gas thrusters correct the attitude and it lands on its wheels.
            </p>
          </section>

          <section>
            <h3>Program shape</h3>
            <pre className="sample">{`Start
Accelerate 4
Drive Forward 60
Turn Left 90
Repeat 2 times {
  Drive Forward 40
  Turn Right 90
}
Stop`}</pre>
            <p className="muted">
              Every program starts with <code>Start</code> and ends with <code>Stop</code>. Running
              code is interpreted by a restricted parser — never <code>eval</code> — with fixed
              limits on loops, steps and run time.
            </p>
          </section>
        </div>

        <footer className="modal-foot">
          <button
            type="button"
            className="btn"
            onClick={() => {
              onClose();
              useApp.getState().set({ articleOpen: true });
            }}
          >
            How the physics works
          </button>
          <button type="button" className="btn btn-dark" onClick={onClose}>
            Got it
          </button>
        </footer>
      </div>
    </div>
  );
}
