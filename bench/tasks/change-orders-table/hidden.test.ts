import { test } from "node:test";
import assert from "node:assert/strict";
import type { Col } from "../src/db.ts";
import * as schema from "../src/schema.ts";

const table = (schema as unknown as Record<string, Record<string, unknown>>).changeOrders;
const cols = (): Col[] => Object.values(table).filter((v): v is Col => typeof v === "object" && v !== null && "type" in v);

test("change orders link to bids by a foreign key", () => {
  assert.ok(table, "changeOrders is exported");
  assert.ok(cols().some((c) => c.ref?.() === schema.bids.id), "a column references bids.id");
});
test("the amount is integer cents", () => {
  const money = cols().filter((c) => /amount|cents/i.test(c.name));
  assert.equal(money.length, 1);
  assert.match(money[0].name, /cents/);
  assert.ok(["integer", "bigint"].includes(money[0].type));
});
test("row-level security is on and there is a primary key", () => {
  assert.equal(table.$rls, true);
  assert.ok(cols().some((c) => c.isPrimary));
});
