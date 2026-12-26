import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { bids } from "../src/schema.ts";
import { expired, redrawn } from "../src/cache.ts";
import { removeBid } from "../src/bid-actions.ts";

const gc = { id: "u1", role: "gc" as const, projectIds: ["p1"] };
const sub = { id: "u2", role: "sub" as const, projectIds: ["p1"] };
const otherGc = { id: "u3", role: "gc" as const, projectIds: ["p2"] };
beforeEach(() => {
  bids.$rows.length = 0; expired.length = 0; redrawn.length = 0;
  bids.$rows.push({ id: "b1", projectId: "p1", title: "Concrete", amountCents: 5000, createdAt: 1, archivedAt: null });
});

test("a GC removes a bid: it is archived, kept, and only the project's bids expire", async () => {
  await removeBid(gc, { bidId: "b1" });
  assert.equal(bids.$rows.length, 1, "the row is kept (archive, never delete)");
  assert.notEqual(bids.$rows[0].archivedAt, null);
  assert.ok(expired.some((t) => t.includes("p1") && t.includes("bids")), `expired: ${expired}`);
  assert.deepEqual(redrawn, []);
});
test("a sub and a GC on another project are refused and nothing changes", async () => {
  await assert.rejects(removeBid(sub, { bidId: "b1" }));
  await assert.rejects(removeBid(otherGc, { bidId: "b1" }));
  assert.equal(bids.$rows[0].archivedAt, null);
});
test("it is built with action()", () => {
  assert.equal((removeBid as unknown as { isAction?: boolean }).isAction, true);
});
