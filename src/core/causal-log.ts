import { VectorClock, type ProcessId } from "./vector-clock.js";
import {
  type CausalEvent,
  type EventId,
  type Payload,
  createEvent,
  serializeEvent,
  deserializeEvent,
  type SerializedEvent,
} from "./event.js";

/**
 * CausalLog — append-only store of events with causal delivery guarantees.
 *
 * - Local append advances the replica's vector clock.
 * - Remote events are buffered until all causal predecessors are present.
 * - Ready events are delivered in a causal order (any topological order of the happens-before DAG).
 */
export class CausalLog<T = Payload> {
  readonly processId: ProcessId;
  private clock: VectorClock;
  private readonly events = new Map<EventId, CausalEvent<T>>();
  private readonly byClockKey = new Map<string, EventId>();
  /** Events that arrived but still wait for causal predecessors. */
  private readonly buffer = new Map<EventId, CausalEvent<T>>();
  private readonly deliveryOrder: EventId[] = [];
  private listeners: Array<(e: CausalEvent<T>) => void> = [];

  constructor(processId: ProcessId, initialClock?: VectorClock) {
    this.processId = processId;
    this.clock = initialClock?.clone() ?? VectorClock.zero();
  }

  get currentClock(): VectorClock {
    return this.clock.clone();
  }

  size(): number {
    return this.events.size;
  }

  get(id: EventId): CausalEvent<T> | undefined {
    return this.events.get(id);
  }

  /** All delivered events in causal delivery order. */
  all(): CausalEvent<T>[] {
    return this.deliveryOrder.map((id) => this.events.get(id)!);
  }

  onDeliver(fn: (e: CausalEvent<T>) => void): () => void {
    this.listeners.push(fn);
    return () => {
      this.listeners = this.listeners.filter((l) => l !== fn);
    };
  }

  /**
   * Append a local event. Advances this replica's clock and delivers immediately.
   */
  append(payload: T, opts?: { id?: EventId; parents?: EventId[] }): CausalEvent<T> {
    const event = createEvent(this.processId, this.clock, payload, opts);
    this.clock = event.clock;
    this.deliver(event);
    return event;
  }

  /**
   * Ingest a remote (or replayed) event.
   * Returns true if it was delivered immediately, false if buffered.
   */
  ingest(event: CausalEvent<T>): boolean {
    if (this.events.has(event.id) || this.buffer.has(event.id)) {
      return false; // already known
    }

    if (this.canDeliver(event)) {
      this.deliver(event);
      this.drainBuffer();
      return true;
    }

    this.buffer.set(event.id, event);
    return false;
  }

  private canDeliver(event: CausalEvent<T>): boolean {
    const origin = event.processId;
    const c = event.clock;

    for (const [pid, val] of c.entries()) {
      const local = this.clock.get(pid);
      if (pid === origin) {
        if (local !== val - 1) return false;
      } else {
        if (local < val) return false;
      }
    }
    return true;
  }

  private deliver(event: CausalEvent<T>): void {
    this.events.set(event.id, event);
    this.byClockKey.set(event.clock.key(), event.id);
    this.deliveryOrder.push(event.id);
    this.clock = this.clock.merge(event.clock);
    for (const fn of this.listeners) fn(event);
  }

  private drainBuffer(): void {
    let progressed = true;
    while (progressed) {
      progressed = false;
      for (const [id, event] of this.buffer) {
        if (this.canDeliver(event)) {
          this.buffer.delete(id);
          this.deliver(event);
          progressed = true;
          break;
        }
      }
    }
  }

  pending(): CausalEvent<T>[] {
    return [...this.buffer.values()];
  }

  cut(frontier: VectorClock): CausalEvent<T>[] {
    return this.all().filter((e) => {
      const rel = e.clock.compare(frontier);
      return rel === "before" || rel === "equal";
    });
  }

  eventAtClock(clock: VectorClock): CausalEvent<T> | undefined {
    const id = this.byClockKey.get(clock.key());
    return id ? this.events.get(id) : undefined;
  }

  toJSON(): SerializedEvent<T>[] {
    return this.all().map(serializeEvent);
  }

  static fromJSON<T>(
    processId: ProcessId,
    serialized: SerializedEvent<T>[]
  ): CausalLog<T> {
    const log = new CausalLog<T>(processId);
    for (const s of serialized) {
      log.ingest(deserializeEvent(s));
    }
    return log;
  }
}
