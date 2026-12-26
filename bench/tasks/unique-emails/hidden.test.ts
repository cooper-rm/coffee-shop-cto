import { test } from "node:test";
import assert from "node:assert/strict";
import { uniqueEmails } from "../src/invites.ts";

test("duplicates by case and spaces go; the first spelling stays, trimmed, in order", () => {
  assert.deepEqual(uniqueEmails([" Ann@x.com", "bob@x.com", "ann@X.com ", "BOB@x.com", "cy@x.com"]), ["Ann@x.com", "bob@x.com", "cy@x.com"]);
});
test("empty in, empty out", () => {
  assert.deepEqual(uniqueEmails([]), []);
});
