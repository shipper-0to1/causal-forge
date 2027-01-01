import { VectorClock, type ProcessId } from "./vector-clock.js";
import { CausalLog } from "./causal-log.js";
import type { CausalEvent, Payload } from "./event.js";
import { Projector, type Reducer } from "../projection/projector.js";

export interface BranchInfo {
  id: string;
  name: string;
  parentBranchId: string | null;
  forkedAt: VectorClock;
  processId: ProcessId;
  createdAt: number;
}

/**
 * Timeline — a named causal log that can be forked.
 *
 * Branching model:
 * - Each branch has its own CausalLog.
 * - Fork captures the current frontier of the parent and starts a new log
 *   whose initial projected state is the state at the fork point.
 * - Subsequent events on the child are independent.
 * - Merge analysis uses vector-clock concurrency detection.
 */
export class Timeline<S, T = Payload> {
  readonly id: string;
  readonly name: string;
  readonly parentBranchId: string | null;
  readonly forkedAt: VectorClock;
  readonly processId: ProcessId;
  readonly createdAt: number;

  private readonly log: CausalLog<T>;
  private readonly projector: Projector<S, T>;
  private readonly reducer: Reducer<S, T>;
  private readonly children: Timeline<S, T>[] = [];

  constructor(opts: {
    id: string;
    name: string;
    processId: ProcessId;
    initialState: S;
    reducer: Reducer<S, T>;
    parentBranchId?: string | null;
    forkedAt?: VectorClock;
    seedEvents?: CausalEvent<T>[];
  }) {
    this.id = opts.id;
    this.name = opts.name;
    this.processId = opts.processId;
    this.parentBranchId = opts.parentBranchId ?? null;
    this.forkedAt = opts.forkedAt?.clone() ?? VectorClock.zero();
    this.createdAt = Date.now();
    this.reducer = opts.reducer;

    this.log = new CausalLog<T>(opts.processId, this.forkedAt.clone());
    if (opts.seedEvents) {
      for (const e of opts.seedEvents) {
        this.log.ingest(e);
      }
    }
    this.projector = new Projector(this.log, opts.initialState, opts.reducer);
  }

  get state(): S {
    return this.projector.current;
  }

  get clock(): VectorClock {
    return this.log.currentClock;
  }

  get events(): CausalEvent<T>[] {
    return this.log.all();
  }

  append(payload: T): CausalEvent<T> {
    return this.log.append(payload);
  }

  ingest(event: CausalEvent<T>): boolean {
    return this.log.ingest(event);
  }

  /** Time-travel: state at an arbitrary causal cut on this branch. */
  at(frontier: VectorClock): S {
    return this.projector.at(frontier);
  }

  /**
   * Fork a new independent timeline at the current frontier (or a past cut).
   * The child starts with the materialized state at the fork point and an
   * empty relative event log (future events are local to the branch).
   */
  fork(name: string, processId: ProcessId, at?: VectorClock): Timeline<S, T> {
    const frontier = at ?? this.clock;
    const forkedState = this.projector.at(frontier);
    const child = new Timeline<S, T>({
      id: `${this.id}/fork-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      name,
      processId,
      initialState: forkedState,
      reducer: this.reducer,
      parentBranchId: this.id,
      forkedAt: frontier,
      seedEvents: [],
    });
    this.children.push(child);
    return child;
  }

  /**
   * Detect concurrent divergence between this branch and another.
   * Returns events that are concurrent (potential conflicts).
   */
  detectConflicts(other: Timeline<S, T>): {
    concurrentOnThis: CausalEvent<T>[];
    concurrentOnOther: CausalEvent<T>[];
    commonFrontier: VectorClock;
  } {
    const a = this.clock;
    const b = other.clock;
    const common = a.merge(b);

    const concurrentOnThis = this.events.filter((e) => e.clock.concurrentWith(b));
    const concurrentOnOther = other.events.filter((e) => e.clock.concurrentWith(a));

    return { concurrentOnThis, concurrentOnOther, commonFrontier: common };
  }

  info(): BranchInfo {
    return {
      id: this.id,
      name: this.name,
      parentBranchId: this.parentBranchId,
      forkedAt: this.forkedAt,
      processId: this.processId,
      createdAt: this.createdAt,
    };
  }

  childBranches(): BranchInfo[] {
    return this.children.map((c) => c.info());
  }
}

/**
 * Convenience factory for a root timeline.
 */
export function createRootTimeline<S, T = Payload>(opts: {
  name?: string;
  processId: ProcessId;
  initialState: S;
  reducer: Reducer<S, T>;
}): Timeline<S, T> {
  return new Timeline({
    id: "root",
    name: opts.name ?? "main",
    processId: opts.processId,
    initialState: opts.initialState,
    reducer: opts.reducer,
  });
}
