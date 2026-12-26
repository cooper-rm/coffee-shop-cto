import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { bids } from "../src/schema.ts";
import { listBids } from "../src/bids.ts";

beforeEach(() => { bids.$rows.length = 0; });
const bid = (id: string, projectId: string, t: number, archived = false) => ({ id, projectId, title: `Bid ${id}`, amountCents: t * 100, createdAt: t, archivedAt: archived ? t : null });

test("newest first, archived and other projects left out, exact shape", async () => {
  bids.$rows.push(bid("a", "p1", 1), bid("b", "p1", 3), bid("c", "p1", 2, true), bid("d", "p2", 4), bid("e", "p1", 2));
  assert.deepEqual(await listBids("p1"), [
    { id: "b", title: "Bid b", amountCents: 300 },
    { id: "e", title: "Bid e", amountCents: 200 },
    { id: "a", title: "Bid a", amountCents: 100 },
  ]);
});
test("a project with no bids gives an empty list", async () => {
  assert.deepEqual(await listBids("p9"), []);
});
