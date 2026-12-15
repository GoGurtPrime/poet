import type { Board } from '@/core/types';

/**
 * Undo/redo for one open board view. Board records are immutable, so a
 * snapshot is just the three arrays as they were; nothing is copied.
 */
export type Snapshot = Pick<Board, 'items' | 'strokes' | 'connectors'>;

export const snapshotOf = (b: Board): Snapshot => ({ items: b.items, strokes: b.strokes, connectors: b.connectors });

export class History {
  private undoStack: Snapshot[] = [];
  private redoStack: Snapshot[] = [];
  constructor(private limit = 50) {}

  /** Record the state before a change. Clears the redo stack. */
  push(s: Snapshot) {
    const top = this.undoStack[this.undoStack.length - 1];
    if (top && top.items === s.items && top.strokes === s.strokes && top.connectors === s.connectors) return;
    this.undoStack.push(s);
    if (this.undoStack.length > this.limit) this.undoStack.shift();
    this.redoStack = [];
  }

  /** The state to go back to, given the current one. Null when there is nothing to undo. */
  undo(current: Snapshot): Snapshot | null {
    const s = this.undoStack.pop();
    if (!s) return null;
    this.redoStack.push(current);
    return s;
  }

  redo(current: Snapshot): Snapshot | null {
    const s = this.redoStack.pop();
    if (!s) return null;
    this.undoStack.push(current);
    return s;
  }

  get canUndo() {
    return this.undoStack.length > 0;
  }
  get canRedo() {
    return this.redoStack.length > 0;
  }
}
