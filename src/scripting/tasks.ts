/**
 * Did the run actually satisfy the lesson? These checks read the same AST that was executed and
 * the same telemetry the panel shows, so the feedback is evidence, not a guess.
 */
import { walk, type Program } from './ast';
import type { Telemetry } from '../sim/types';

export type TaskId = 'beginner' | 'intermediate' | 'advanced';

export interface TaskResult {
  id: TaskId;
  label: string;
  passed: boolean;
  detail: string;
}

export function checkTasks(
  program: Program,
  t: Pick<Telemetry, 'lap' | 'onTrack' | 'speed' | 'distance' | 'progress'>,
): TaskResult[] {
  let repeats = 0;
  let ifs = 0;
  walk(program.statements, (s) => {
    if (s.kind === 'repeat') repeats++;
    if (s.kind === 'if') ifs++;
  });

  return [
    {
      id: 'beginner',
      label: 'One lap to the finish line',
      passed: t.lap >= 1 && t.onTrack && t.distance > 100,
      detail: `${t.lap} lap${t.lap === 1 ? '' : 's'} · ${Math.round(t.distance)} m${
        t.onTrack ? '' : ' · off track'
      }`,
    },
    {
      id: 'intermediate',
      label: 'Two laps using Repeat',
      passed: t.lap >= 2 && repeats > 0,
      detail:
        t.lap >= 2
          ? repeats > 0
            ? `${t.lap} laps with Repeat`
            : `${t.lap} laps, but no Repeat block`
          : `only ${t.lap} lap${t.lap === 1 ? '' : 's'}`,
    },
    {
      id: 'advanced',
      label: 'Conditional stop at the gate',
      passed: ifs > 0 && t.speed < 2 && t.distance > 100,
      detail: ifs === 0 ? 'no If block' : t.speed >= 2 ? 'car still moving' : 'used If, stopped',
    },
  ];
}
