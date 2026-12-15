/**
 * Lightweight Undo/Redo history stack storing serialized snapshots.
 */
export class UndoHistory<T> {
  private readonly maxDepth: number;
  private undoStack: string[] = [];
  private redoStack: string[] = [];

  constructor(maxDepth = 35) {
    this.maxDepth = maxDepth;
  }

  public clear(): void {
    this.undoStack = [];
    this.redoStack = [];
  }

  public pushSnapshot(state: T): void {
    const serialized = JSON.stringify(state);
    if (this.undoStack.length > 0 && this.undoStack[this.undoStack.length - 1] === serialized) {
      return;
    }
    this.undoStack.push(serialized);
    if (this.undoStack.length > this.maxDepth) {
      this.undoStack.shift();
    }
    this.redoStack = [];
  }

  public canUndo(): boolean {
    return this.undoStack.length > 0;
  }

  public canRedo(): boolean {
    return this.redoStack.length > 0;
  }

  public undo(currentState: T): T | null {
    const prev = this.undoStack.pop();
    if (!prev) return null;
    this.redoStack.push(JSON.stringify(currentState));
    return JSON.parse(prev) as T;
  }

  public redo(currentState: T): T | null {
    const next = this.redoStack.pop();
    if (!next) return null;
    this.undoStack.push(JSON.stringify(currentState));
    return JSON.parse(next) as T;
  }
}
