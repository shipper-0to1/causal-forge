import type { CausalEvent, Payload } from "../core/event.js";
import type { VectorClock } from "../core/vector-clock.js";
import type { CausalLog } from "../core/causal-log.js";

/**
 * Pure deterministic reducer.
 * Given previous state + event → next state.
 * Must be pure (no side effects, same inputs → same output).
 */
export type Reducer<S, T = Payload> = (state: S, event: CausalEvent<T>) => S;

export interface ProjectionSnapshot<S> {
  state: S;
  frontier: VectorClock;
  eventCount: number;
}

/**
 * Projector — materializes a deterministic view over a CausalLog.
 * Supports:
 *  - incremental fold
 *  - time-travel to any causal cut
 *  - snapshots for fast rewind
 */
export class Projector<S, T = Payload> {
  private state: S;
  private readonly initial: S;
  private readonly reducer: Reducer<S, T>;
  private readonly log: CausalLog<T>;
  private applied = 0;
  private snapshots: Array<ProjectionSnapshot<S>> = [];
  private readonly snapshotEvery: number;

  constructor(
    log: CausalLog<T>,
    initial: S,
    reducer: Reducer<S, T>,
    opts?: { snapshotEvery?: number }
  ) {
    this.log = log;
    this.initial = initial;
    this.state = initial;
    this.reducer = reducer;
    this.snapshotEvery = opts?.snapshotEvery ?? 32;

    for (const e of log.all()) {
      this.applyOne(e);
    }

    log.onDeliver((e) => this.applyOne(e));
  }

  get current(): S {
    return this.state;
  }

  get frontier(): VectorClock {
    return this.log.currentClock;
  }

  private applyOne(event: CausalEvent<T>): void {
    this.state = this.reducer(this.state, event);
    this.applied += 1;
    if (this.applied % this.snapshotEvery === 0) {
      this.snapshots.push({
        state: structuredClone(this.state),
        frontier: event.clock.clone(),
        eventCount: this.applied,
      });
    }
  }

  at(frontier: VectorClock): S {
    let best: ProjectionSnapshot<S> | null = null;
    for (const snap of this.snapshots) {
      const rel = snap.frontier.compare(frontier);
      if (rel === "before" || rel === "equal") {
        if (!best || snap.eventCount > best.eventCount) best = snap;
      }
    }

    let state = best ? structuredClone(best.state) : structuredClone(this.initial);
    const startFrom = best?.eventCount ?? 0;
    const events = this.log.cut(frontier);
    for (let i = startFrom; i < events.length; i++) {
      state = this.reducer(state, events[i]!);
    }
    return state;
  }

  fullReplay(): S {
    let state = structuredClone(this.initial);
    for (const e of this.log.all()) {
      state = this.reducer(state, e);
    }
    return state;
  }
}
