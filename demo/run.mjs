/**
 * CausalForge live demo — two replicas + a branch, all pure TypeScript.
 * Run: node demo/run.mjs   (after npm run build)
 */

import {
  VectorClock,
  CausalLog,
  createBoard,
} from "../dist/index.js";

console.log("═══════════════════════════════════════════════════");
console.log("  CausalForge — causal event sourcing demo");
console.log("═══════════════════════════════════════════════════\n");

// ── 1. Vector clocks ──────────────────────────────────────────
const a = VectorClock.zero().tick("alice").tick("alice");
const b = VectorClock.zero().tick("bob");
const merged = a.merge(b);

console.log("1. Vector clocks");
console.log("   alice:", a.toString());
console.log("   bob:  ", b.toString());
console.log("   merge:", merged.toString());
console.log("   alice vs bob →", a.compare(b));
console.log();

// ── 2. Causal delivery between two replicas ───────────────────
console.log("2. Causal delivery (two replicas)");

const logA = new CausalLog("alice");
const logB = new CausalLog("bob");

const e1 = logA.append({ type: "add", id: "t1", title: "Ship CausalForge", createdBy: "alice" });
console.log("   alice appends:", e1.id, "clock", e1.clock.toString());

logB.ingest(e1);
console.log("   bob ingested e1, frontier", logB.currentClock.toString());

const e2 = logB.append({ type: "add", id: "t2", title: "Write tests", createdBy: "bob" });
console.log("   bob appends:", e2.id, "clock", e2.clock.toString());

logA.ingest(e2);
console.log("   alice ingested e2, frontier", logA.currentClock.toString());
console.log("   both have", logA.size(), "and", logB.size(), "events");
console.log();

// ── 3. Board timeline + time travel + fork ────────────────────
console.log("3. Board timeline, time-travel & branching");

const main = createBoard("alice", "main");
main.append({ type: "add", id: "t1", title: "Design vector clocks", createdBy: "alice" });
main.append({ type: "add", id: "t2", title: "Implement CausalLog", createdBy: "alice" });
main.append({ type: "toggle", id: "t1" });

console.log("   main state after 3 events:");
console.log("   ", JSON.stringify(main.state, null, 2).split("\n").join("\n    "));

const afterTwo = main.events[1].clock;
const past = main.at(afterTwo);
console.log("\n   time-travel to after 2nd event → tasks:", Object.keys(past.tasks));

const experiment = main.fork("what-if-remove-t1", "alice-branch");
experiment.append({ type: "remove", id: "t1" });
experiment.append({ type: "add", id: "t3", title: "Alternative approach", createdBy: "alice-branch" });

console.log("\n   forked branch 'what-if-remove-t1':");
console.log("   ", JSON.stringify(experiment.state, null, 2).split("\n").join("\n    "));

console.log("\n   main is unchanged:");
console.log("   tasks:", Object.keys(main.state.tasks));

const conflicts = main.detectConflicts(experiment);
console.log("\n   concurrency detection:");
console.log("   concurrent on main:     ", conflicts.concurrentOnThis.map((e) => e.id));
console.log("   concurrent on branch:   ", conflicts.concurrentOnOther.map((e) => e.id));

console.log("\n═══════════════════════════════════════════════════");
console.log("  Demo complete. Library is ready.");
console.log("═══════════════════════════════════════════════════");
