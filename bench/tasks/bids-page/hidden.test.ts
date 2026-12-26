import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { bids } from "../src/schema.ts";
import type { Node } from "../src/ui.ts";
import BidsPage from "../src/app/bids/page.ts";

beforeEach(() => {
  bids.$rows.length = 0;
  bids.$rows.push(
    { id: "a", projectId: "p1", title: "Concrete", amountCents: 1, createdAt: 1, archivedAt: null },
    { id: "b", projectId: "p1", title: "Steel", amountCents: 1, createdAt: 2, archivedAt: null },
    { id: "c", projectId: "p1", title: "Old", amountCents: 1, createdAt: 3, archivedAt: 3 },
    { id: "d", projectId: "p2", title: "Elsewhere", amountCents: 1, createdAt: 4, archivedAt: null },
  );
});

const find = (n: Node, kind: Node["kind"]): Node | undefined =>
  n.kind === kind ? n : n.kind === "frame" ? n.children.map((c) => find(c, kind)).find(Boolean) : undefined;

test("the frame comes back at once (not a promise) with the title", () => {
  const page = BidsPage({ projectId: "p1" }) as unknown;
  assert.equal(page instanceof Promise, false, "the page waits on nothing");
  assert.equal((page as Node).kind, "frame");
  assert.match((page as { title: string }).title, /Bids/);
});
test("the list loads in its own section: newest first, archived and other projects left out", async () => {
  const section = find(BidsPage({ projectId: "p1" }), "suspense");
  assert.ok(section && section.kind === "suspense");
  assert.deepEqual(find(await section.load(), "list"), { kind: "list", items: ["Steel", "Concrete"] });
});
