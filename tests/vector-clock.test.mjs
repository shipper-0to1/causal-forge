import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { VectorClock } from "../dist/index.js";

describe("VectorClock", () => {
  it("starts at zero", () => {
    const c = VectorClock.zero();
    assert.equal(c.get("a"), 0);
  });

  it("ticks and compares", () => {
    const a1 = VectorClock.zero().tick("a");
    const a2 = a1.tick("a");
    assert.equal(a1.compare(a2), "before");
    assert.equal(a2.compare(a1), "after");
    assert.equal(a1.compare(a1), "equal");
  });

  it("detects concurrency", () => {
    const a = VectorClock.zero().tick("a");
    const b = VectorClock.zero().tick("b");
    assert.equal(a.compare(b), "concurrent");
    assert.ok(a.concurrentWith(b));
  });

  it("merges correctly", () => {
    const a = VectorClock.zero().tick("a").tick("a");
    const b = VectorClock.zero().tick("b");
    const m = a.merge(b);
    assert.equal(m.get("a"), 2);
    assert.equal(m.get("b"), 1);
    assert.equal(a.compare(m), "before");
  });
});
