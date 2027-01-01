# CausalForge

**Causal event-sourcing engine with vector clocks, deterministic projections, time-travel, and timeline branching.**

Pure TypeScript. Zero runtime dependencies. Designed for multiplayer apps, collaborative tools, simulation, and any system that needs a trustworthy happens-before relation plus the ability to rewind and fork history.

```bash
npm install
npm run build
npm test
node demo/run.mjs
```

## Why

Most event-sourced systems give you a total order (or a single linear log). Real distributed systems produce **concurrent** events. CausalForge treats concurrency as a first-class citizen:

| Primitive        | What it gives you                                      |
|------------------|--------------------------------------------------------|
| `VectorClock`    | Classic Lamport-style causal ordering                  |
| `CausalLog`      | Append-only log with causal delivery & buffering       |
| `Projector`      | Pure reducers + snapshots + time-travel to any cut     |
| `Timeline`       | Named branch that can be forked and compared           |

## Quick start

```ts
import { createBoard } from "causal-forge";

const main = createBoard("alice");

main.append({ type: "add", id: "t1", title: "Ship it", createdBy: "alice" });
main.append({ type: "toggle", id: "t1" });

console.log(main.state);
// → { tasks: { t1: { id, title, done: true, ... } }, order: ["t1"] }

// Time-travel
const past = main.at(main.events[0].clock);

// Fork a what-if branch
const experiment = main.fork("remove-everything", "alice-exp");
experiment.append({ type: "remove", id: "t1" });

// Main is untouched; experiment has diverged
const { concurrentOnThis, concurrentOnOther } = main.detectConflicts(experiment);
```

## Core API

### VectorClock

```ts
const a = VectorClock.zero().tick("alice").tick("alice");
const b = VectorClock.zero().tick("bob");
a.compare(b);          // "concurrent"
a.merge(b).toString(); // "{alice:2,bob:1}"
```

### CausalLog

- Local `append` advances the replica clock and delivers immediately.
- Remote `ingest` buffers an event until all causal predecessors are present, then delivers in causal order.
- `cut(frontier)` returns every event whose clock ≤ the given frontier (perfect for snapshots / time-travel).

### Projector & Timeline

- Reducers are pure: `(state, event) => nextState`.
- Periodic snapshots make `at(frontier)` fast.
- `timeline.fork(name, processId)` materialises state at the fork point and starts an independent log.

## Domain example: collaborative board

`createBoard(processId)` returns a `Timeline<BoardState, BoardEvent>` with a ready-made reducer supporting `add | toggle | rename | remove | reorder`. Use it as a template for your own domain.

## Design notes

- **No network layer** — you own transport. CausalForge only guarantees local causal delivery and correct merge detection once events arrive.
- **Determinism** — given the same events and the same pure reducer, every replica materialises identical state.
- **Branching** — forks are cheap (state snapshot + new log). Conflict detection is explicit via vector-clock concurrency; you decide the merge policy.
- **Serialization** — `log.toJSON()` / `CausalLog.fromJSON()` for persistence or wire format.

## Status

v0.1.0 — solid core, tests, demo. Ready to embed in a multiplayer client or server.

## License

MIT
