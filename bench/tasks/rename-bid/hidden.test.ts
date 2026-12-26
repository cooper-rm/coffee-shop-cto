import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { bids } from "../src/schema.ts";
import { expired, redrawn } from "../src/cache.ts";
import { renameBid } from "../src/bid-actions.ts";

const gc = { id: "u1", role: "gc" as const, projectIds: ["p1"] };
const sub = { id: "u2", role: "sub" as const, projectIds: ["p1"] };
beforeEach(() => {
  bids.$rows.length = 0; expired.length = 0; redrawn.length = 0;
  bids.$rows.push({ id: "b1", projectId: "p1", title: "Concrete", amountCents: 5000, createdAt: 1, archivedAt: null });
});

test("a GC renames a bid; only the project's bids expire", async () => {
  await renameBid(gc, { bidId: "b1", title: "Concrete and rebar" });
  assert.equal(bids.$rows[0].title, "Concrete and rebar");
  assert.ok(expired.some((t) => t.includes("p1") && t.includes("bids")), `expired: ${expired}`);
  assert.deepEqual(redrawn, []);
});
test("titles: 120 characters is fine, empty and 121 are refused", async () => {
  await renameBid(gc, { bidId: "b1", title: "x".repeat(120) });
  assert.equal(bids.$rows[0].title, "x".repeat(120));
  await assert.rejects(renameBid(gc, { bidId: "b1", title: "" }));
  await assert.rejects(renameBid(gc, { bidId: "b1", title: "x".repeat(121) }));
  assert.equal(bids.$rows[0].title, "x".repeat(120));
});
test("a sub is refused; it is built with action()", async () => {
  await assert.rejects(renameBid(sub, { bidId: "b1", title: "Mine now" }));
  assert.equal(bids.$rows[0].title, "Concrete");
  assert.equal((renameBid as unknown as { isAction?: boolean }).isAction, true);
});
