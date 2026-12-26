import { test } from "node:test";
import assert from "node:assert/strict";
import { bidSummary } from "../src/summary.ts";

const v = (role: "gc" | "sub" | "owner") => ({ id: "u", role, projectIds: ["p1"] });

test("a GC sees the amount, formatted", () => {
  assert.deepEqual(bidSummary(v("gc"), { title: "Concrete", amountCents: 123456 }), { title: "Concrete", amount: "$1,234.56" });
  assert.equal(bidSummary(v("gc"), { title: "Zero", amountCents: 0 }).amount, "$0.00");
  assert.equal(bidSummary(v("gc"), { title: "Small", amountCents: 5 }).amount, "$0.05");
});
test("a sub and an owner get the title but no amount", () => {
  assert.deepEqual(bidSummary(v("sub"), { title: "Concrete", amountCents: 123456 }), { title: "Concrete", amount: null });
  assert.deepEqual(bidSummary(v("owner"), { title: "Concrete", amountCents: 123456 }), { title: "Concrete", amount: null });
});
