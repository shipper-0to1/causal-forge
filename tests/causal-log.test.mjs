import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { CausalLog } from "../dist/index.js";

describe("CausalLog", () => {
  it("appends and delivers locally", () => {
    const log = new CausalLog("p1");
    const e = log.append({ x: 1 });
    assert.equal(log.size(), 1);
    assert.equal(log.get(e.id)?.payload.x, 1);
    assert.equal(log.currentClock.get("p1"), 1);
  });

  it("buffers out-of-order remote events", () => {
    const a = new CausalLog("alice");
    const b = new CausalLog("bob");

    const e1 = a.append({ n: 1 });
    const e2 = a.append({ n: 2 });

    const delivered = b.ingest(e2);
    assert.equal(delivered, false);
    assert.equal(b.size(), 0);
    assert.equal(b.pending().length, 1);

    b.ingest(e1);
    assert.equal(b.size(), 2);
    assert.equal(b.pending().length, 0);
    assert.deepEqual(
      b.all().map((e) => e.payload.n),
      [1, 2]
    );
  });
});
