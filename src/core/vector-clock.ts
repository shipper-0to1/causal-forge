/**
 * Vector Clock — fundamental causal ordering primitive.
 * Each replica owns a unique process ID and advances its own counter.
 * Comparison yields: before | after | concurrent | equal.
 */

export type ProcessId = string;
export type ClockMap = Record<ProcessId, number>;

export class VectorClock {
  private readonly clocks: Map<ProcessId, number>;

  constructor(initial?: ClockMap | Map<ProcessId, number>) {
    this.clocks = new Map();
    if (initial) {
      if (initial instanceof Map) {
        for (const [k, v] of initial) this.clocks.set(k, v);
      } else {
        for (const [k, v] of Object.entries(initial)) this.clocks.set(k, v);
      }
    }
  }

  static zero(): VectorClock {
    return new VectorClock();
  }

  static from(obj: ClockMap): VectorClock {
    return new VectorClock(obj);
  }

  get(processId: ProcessId): number {
    return this.clocks.get(processId) ?? 0;
  }

  /** Advance the local process counter by 1 (or by n). Returns a new clock. */
  tick(processId: ProcessId, n = 1): VectorClock {
    const next = this.clone();
    next.clocks.set(processId, next.get(processId) + n);
    return next;
  }

  /** Pointwise max merge (happens-before union). */
  merge(other: VectorClock): VectorClock {
    const next = this.clone();
    for (const [pid, val] of other.clocks) {
      next.clocks.set(pid, Math.max(next.get(pid), val));
    }
    return next;
  }

  /**
   * Causal comparison:
   * - "before"  : this → other  (this happened-before other)
   * - "after"   : other → this
   * - "equal"   : identical
   * - "concurrent": neither dominates
   */
  compare(other: VectorClock): "before" | "after" | "equal" | "concurrent" {
    let less = false;
    let greater = false;

    const allPids = new Set([...this.clocks.keys(), ...other.clocks.keys()]);
    for (const pid of allPids) {
      const a = this.get(pid);
      const b = other.get(pid);
      if (a < b) less = true;
      if (a > b) greater = true;
    }

    if (less && greater) return "concurrent";
    if (less) return "before";
    if (greater) return "after";
    return "equal";
  }

  happensBefore(other: VectorClock): boolean {
    return this.compare(other) === "before";
  }

  concurrentWith(other: VectorClock): boolean {
    return this.compare(other) === "concurrent";
  }

  equals(other: VectorClock): boolean {
    return this.compare(other) === "equal";
  }

  /** Dominates means this ≥ other component-wise and at least one strict >. */
  dominates(other: VectorClock): boolean {
    const rel = this.compare(other);
    return rel === "after";
  }

  clone(): VectorClock {
    return new VectorClock(this.clocks);
  }

  toObject(): ClockMap {
    const obj: ClockMap = {};
    for (const [k, v] of this.clocks) obj[k] = v;
    return obj;
  }

  toString(): string {
    const parts = [...this.clocks.entries()]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([k, v]) => `${k}:${v}`);
    return `{${parts.join(",")}}`;
  }

  /** Hashable key for maps/sets of causal cuts. */
  key(): string {
    return this.toString();
  }

  entries(): IterableIterator<[ProcessId, number]> {
    return this.clocks.entries();
  }
}
