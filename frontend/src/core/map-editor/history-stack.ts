export class HistoryStack<T> {
  private entries: T[] = [];
  private cursor = -1;
  private readonly maxEntries: number;
  private readonly clone: (value: T) => T;

  constructor(initial: T, clone: (value: T) => T, maxEntries = 40) {
    this.clone = clone;
    this.maxEntries = Math.max(2, maxEntries);
    this.clear(initial);
  }

  public clear(initial: T): void {
    this.entries = [this.clone(initial)];
    this.cursor = 0;
  }

  public current(): T {
    return this.clone(this.entries[this.cursor]);
  }

  public push(next: T): void {
    if (this.cursor < this.entries.length - 1) {
      this.entries = this.entries.slice(0, this.cursor + 1);
    }

    this.entries.push(this.clone(next));

    if (this.entries.length > this.maxEntries) {
      this.entries.shift();
    } else {
      this.cursor += 1;
    }
  }

  public canUndo(): boolean {
    return this.cursor > 0;
  }

  public canRedo(): boolean {
    return this.cursor < this.entries.length - 1;
  }

  public undo(): T | null {
    if (!this.canUndo()) return null;
    this.cursor -= 1;
    return this.current();
  }

  public redo(): T | null {
    if (!this.canRedo()) return null;
    this.cursor += 1;
    return this.current();
  }

  public size(): number {
    return this.entries.length;
  }
}
