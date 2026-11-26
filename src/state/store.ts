/** App state (UI + lesson). Per-frame physics data lives in the sim's telemetry, not here. */
import { create } from 'zustand';
import type { JumpResult, JumpStage } from '../sim/jump';
import type { TrackLayout } from '../sim/circuit';
import type { Issue } from '../scripting/validate';
import type { RecordRow } from '../app/runner';
import type { TaskResult } from '../scripting/tasks';
import { SAMPLES } from '../scripting/samples';

export type Quality = 'low' | 'medium' | 'high';
export type RunMode = 'idle' | 'manual' | 'program' | 'done';
export type RunState = 'idle' | 'running' | 'done' | 'error';

export interface LoadState {
  stage: 'idle' | 'scene' | 'physics' | 'ready' | 'error';
  progress: number;
  label: string;
}

export interface AppState {
  load: LoadState;
  mode: RunMode;
  stage: JumpStage;
  result: JumpResult | null;
  articleOpen: boolean;
  muted: boolean;
  quality: Quality;
  reducedMotion: boolean;
  /** Sim is paused (Run / Pause or the P key). */
  paused: boolean;
  /** The route preview overlay is on. */
  previewPath: boolean;
  /** Tutorial / student tasks dialog is open. */
  tutorialOpen: boolean;
  /** Which circuit the lesson uses. */
  track: TrackLayout;
  /** Which site is loaded: the flat teaching circuit or the curl-ramp jump. */
  site: 'circuit' | 'jump';
  /** Source text in the program editor. */
  program: string;
  /** Undo stack for the editor (most recent last). */
  history: string[];
  /** Validation / runtime problems shown under the editor. */
  issues: Issue[];
  runState: RunState;
  runMessage: string;
  /** Rows captured by Record Data. */
  records: RecordRow[];
  /** Non-fatal problems from the last run (task time limits). */
  warnings: string[];
  /** Lesson checks evaluated after the last run. */
  taskResults: TaskResult[];
  set: (patch: Partial<AppState>) => void;
}

const prefersReducedMotion = (): boolean => {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
};

export const useApp = create<AppState>((set) => ({
  load: { stage: 'idle', progress: 0, label: '' },
  mode: 'idle',
  stage: 'ready',
  result: null,
  articleOpen: false,
  muted: false,
  quality: 'high',
  reducedMotion: prefersReducedMotion(),
  paused: false,
  previewPath: false,
  tutorialOpen: false,
  track: 'stadium',
  site: 'circuit',
  program: SAMPLES[0]!.code,
  history: [],
  issues: [],
  runState: 'idle',
  runMessage: '',
  records: [],
  warnings: [],
  taskResults: [],
  set: (patch) => set(patch),
}));
