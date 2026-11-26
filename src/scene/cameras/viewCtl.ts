/**
 * Imperative camera commands shared between the view buttons and the orbit rig.
 * The UI calls `viewCtl.push(...)`; the rig applies the command to the live camera.
 */
export type ViewCommand =
  | { kind: 'rotate'; dir: -1 | 1 }
  | { kind: 'tilt'; dir: -1 | 1 }
  | { kind: 'zoom'; dir: -1 | 1 }
  | { kind: 'reset' };

type Listener = (command: ViewCommand) => void;

class ViewControl {
  private listeners = new Set<Listener>();
  /** Commands issued before the rig mounts are replayed on subscribe. */
  private pending: ViewCommand[] = [];

  push(command: ViewCommand): void {
    if (this.listeners.size === 0) {
      this.pending.push(command);
      return;
    }
    for (const listener of this.listeners) listener(command);
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    for (const command of this.pending) listener(command);
    this.pending = [];
    return () => {
      this.listeners.delete(listener);
    };
  }
}

export const viewCtl = new ViewControl();
