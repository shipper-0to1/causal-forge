import { VectorClock, type ProcessId, type ClockMap } from "./vector-clock.js";

export type EventId = string;
export type Payload = unknown;

export interface CausalEvent<T = Payload> {
  /** Globally unique event id (usually `${processId}:${localSeq}` or uuid). */
  id: EventId;
  /** Originating process / replica. */
  processId: ProcessId;
  /** Vector clock *after* this event was applied at its origin. */
  clock: VectorClock;
  /** Application-level payload. */
  payload: T;
  /** Optional wall-clock timestamp for human display only (not causal). */
  wallTime?: number;
  /** Parent event ids this event causally depends on (optional, derived from clock). */
  parents?: EventId[];
}

export interface SerializedEvent<T = Payload> {
  id: EventId;
  processId: ProcessId;
  clock: ClockMap;
  payload: T;
  wallTime?: number;
  parents?: EventId[];
}

export function serializeEvent<T>(e: CausalEvent<T>): SerializedEvent<T> {
  return {
    id: e.id,
    processId: e.processId,
    clock: e.clock.toObject(),
    payload: e.payload,
    wallTime: e.wallTime,
    parents: e.parents,
  };
}

export function deserializeEvent<T>(s: SerializedEvent<T>): CausalEvent<T> {
  return {
    id: s.id,
    processId: s.processId,
    clock: VectorClock.from(s.clock),
    payload: s.payload,
    wallTime: s.wallTime,
    parents: s.parents,
  };
}

/** Create a new event advancing the given clock for `processId`. */
export function createEvent<T>(
  processId: ProcessId,
  currentClock: VectorClock,
  payload: T,
  opts?: { id?: EventId; parents?: EventId[]; wallTime?: number }
): CausalEvent<T> {
  const clock = currentClock.tick(processId);
  const id = opts?.id ?? `${processId}:${clock.get(processId)}`;
  return {
    id,
    processId,
    clock,
    payload,
    wallTime: opts?.wallTime ?? Date.now(),
    parents: opts?.parents,
  };
}
