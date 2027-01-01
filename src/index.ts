/**
 * CausalForge
 * ───────────
 * Causal event-sourcing engine with vector clocks, deterministic projections,
 * time-travel, and timeline branching.
 *
 * Core concepts
 * ─────────────
 * - VectorClock      : classic happens-before ordering
 * - CausalEvent      : payload + vector clock + origin
 * - CausalLog        : append-only log with causal delivery & buffering
 * - Projector        : pure reducers + snapshots + time-travel
 * - Timeline         : named branch that can be forked and compared
 */

export { VectorClock, type ProcessId, type ClockMap } from "./core/vector-clock.js";
export {
  type CausalEvent,
  type EventId,
  type Payload,
  type SerializedEvent,
  createEvent,
  serializeEvent,
  deserializeEvent,
} from "./core/event.js";
export { CausalLog } from "./core/causal-log.js";
export { Projector, type Reducer, type ProjectionSnapshot } from "./projection/projector.js";
export {
  Timeline,
  createRootTimeline,
  type BranchInfo,
} from "./core/timeline.js";

// Re-export a ready-to-use domain example (shared task board)
export {
  type Task,
  type BoardState,
  type BoardEvent,
  boardReducer,
  createBoard,
} from "./domain/board.js";
