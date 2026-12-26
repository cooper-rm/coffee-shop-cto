import { test } from "node:test";
import assert from "node:assert/strict";
import { withMarkup } from "../src/estimate.ts";

test("10% on 1,000 / 2,000 / 3,000 cents: 600 spread by size", () => {
  assert.deepEqual(withMarkup([1000, 2000, 3000], 10), { lines: [1100, 2200, 3300], totalCents: 6600 });
});
test("the markup is taken on the total and no cent is lost: 50% on 1/1/1 is 2 cents, spread 1/1/0", () => {
  assert.deepEqual(withMarkup([1, 1, 1], 50), { lines: [2, 2, 1], totalCents: 5 });
});
test("the lines always add up to the total", () => {
  const r = withMarkup([333, 333, 334, 7], 12.5);
  assert.equal(r.lines.reduce((a, b) => a + b, 0), r.totalCents);
  assert.equal(r.totalCents, 1007 + Math.round(1007 * 0.125));
});
test("no lines: nothing to mark up", () => {
  assert.deepEqual(withMarkup([], 10), { lines: [], totalCents: 0 });
});
