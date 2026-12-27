// Each check script is held to a planted violation in a throwaway git repo:
// it must fail on the violation and pass on the clean case.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, rmSync } from "node:fs";
import { execFileSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import * as newDeps from "../checks/new-deps.mjs";
import * as dupes from "../checks/dupes.mjs";
import * as timing from "../checks/timing-budget.mjs";
import * as redFirst from "../checks/red-first.mjs";
import * as testsGuard from "../checks/tests-guard.mjs";
import * as allowlist from "../checks/allowlist-shrinks.mjs";

// A repo whose first commit holds `files`; returns its dir and a writer.
function repo(t, files) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "coffee-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const run = (...a) => execFileSync("git", a, { cwd: dir, encoding: "utf8" });
  const write = (f, s) => { mkdirSync(path.dirname(path.join(dir, f)), { recursive: true }); writeFileSync(path.join(dir, f), s); };
  run("init", "-q", "-b", "main");
  run("config", "user.email", "t@t"); run("config", "user.name", "t"); run("config", "commit.gpgsign", "false");
  for (const [f, s] of Object.entries(files)) write(f, s);
  run("add", "-A"); run("commit", "-qm", "base");
  return { dir, write };
}
const pkg = (deps) => JSON.stringify({ name: "x", dependencies: deps });

test("script:new-deps fails on a dependency added without approval", (t) => {
  const r = repo(t, { "package.json": pkg({ react: "1" }) });
  r.write("package.json", pkg({ react: "1", "left-pad": "1" }));
  assert.deepEqual(newDeps.check({ cwd: r.dir, base: "main" }), ["left-pad added without approval (add it to .coffee/approved-deps.txt once the human says yes)"]);
});
test("script:new-deps passes once the dependency is approved, and on unchanged or removed deps", (t) => {
  const r = repo(t, { "package.json": pkg({ react: "1", vue: "1" }) });
  assert.deepEqual(newDeps.check({ cwd: r.dir, base: "main" }), []);
  r.write("package.json", pkg({ react: "1", "left-pad": "1" }));
  r.write(".coffee/approved-deps.txt", "left-pad\n");
  assert.deepEqual(newDeps.check({ cwd: r.dir, base: "main" }), []);
});

// Twelve distinct lines; `name` and the first line differ per use.
const priced = (name, rate = "rate") => `export function ${name}(lines, ${rate}, taxed) {
  const kept = lines.filter((line) => !line.archived && line.amountCents !== 0);
  const subtotal = kept.reduce((sum, line) => sum + line.amountCents * line.quantity, 0);
  const markup = Math.round((subtotal * ${rate}) / 10000);
  const taxable = kept.filter((line) => line.taxable).reduce((sum, line) => sum + line.amountCents, 0);
  const tax = taxed ? Math.round((taxable * 825) / 10000) : 0;
  const discount = kept.length > 10 ? Math.round(subtotal / 100) : 0;
  const total = subtotal + markup + tax - discount;
  if (total < 0) throw new Error("A total can't be negative");
  return { subtotal, markup, tax, discount, total, count: kept.length };
}
`;

test("script:dupes fails on code copied from an unchanged file, naming both places", (t) => {
  const r = repo(t, { "src/bid.ts": priced("bidTotal") });
  r.write("src/invoice.ts", `export const VERSION = 1;\n${priced("bidTotal")}`);
  const found = dupes.check({ cwd: r.dir, base: "main", dir: "src" });
  assert.equal(found.length, 1);
  assert.match(found[0], /src\/invoice\.ts:2-\d+ copies src\/bid\.ts:1-\d+|src\/bid\.ts:1-\d+ copies src\/invoice\.ts:2-\d+/);
});
test("script:dupes fails on the same function with other names", (t) => {
  const r = repo(t, { "src/bid.ts": priced("bidTotal") });
  r.write("src/invoice.ts", priced("invoiceTotal", "percent").replaceAll("subtotal", "sum0").replaceAll("kept", "live").replaceAll("markup", "fee"));
  assert.equal(dupes.check({ cwd: r.dir, base: "main", dir: "src" }).length, 1);
});
test("script:dupes passes on copies that were already there, on copies in tests, and on unlike code", (t) => {
  const r = repo(t, { "src/a.ts": priced("one"), "src/b.ts": priced("one") });
  assert.deepEqual(dupes.check({ cwd: r.dir, base: "main", dir: "src" }), []);
  r.write("src/a.test.ts", priced("one"));
  r.write("src/c.ts", "export const greet = (name) => `Hello, ${name}`;\n");
  assert.deepEqual(dupes.check({ cwd: r.dir, base: "main", dir: "src" }), []);
});

test("script:timing-budget fails at 101 ms, any shift, a 51 ms save, a frame that never showed, and nothing timed", () => {
  const json = { results: {
    Takeoff: { 1440: { frame: 101, shift: 0 }, 390: { frame: 100, shift: 0.001 } },
    "To Do's": { 768: { frame: null, shift: 0 }, 1440: { frame: 40, shift: 0, save: 51 } },
  } };
  assert.deepEqual(timing.check(json), [
    "Takeoff @390: layout shift 0.001 > 0",
    "Takeoff @1440: frame 101 ms > 100 ms",
    "To Do's @768: frame never showed",
    "To Do's @1440: save 51 ms > 50 ms",
  ]);
  assert.deepEqual(timing.check({ results: {} }), ["no screens timed"]);
});
test("script:timing-budget passes exactly at the budget: frame 100 ms, shift 0, save 50 ms", () => {
  assert.deepEqual(timing.check({ results: { RFIs: { 1440: { frame: 100, shift: 0, save: 50 }, 390: { frame: 0, shift: 0 } } } }), []);
});

const NODE_TEST = `node --test {file}`;
const add = `export const add = (a, b) => a - b;\n`; // the bug
const fixed = `export const add = (a, b) => a + b;\n`;
const addTest = `import { test } from "node:test"; import assert from "node:assert/strict"; import { add } from "./add.mjs";\ntest("adds", () => assert.equal(add(2, 3), 5));\n`;
const weakTest = `import { test } from "node:test"; import assert from "node:assert/strict"; import { add } from "./add.mjs";\ntest("is a function", () => assert.equal(typeof add, "function"));\n`;

test("script:red-first fails on a new test that already passes on the base code", (t) => {
  const r = repo(t, { "add.mjs": add });
  r.write("add.mjs", fixed);
  r.write("add.test.mjs", weakTest);
  assert.deepEqual(redFirst.check({ cwd: r.dir, base: "main", command: NODE_TEST }), ["add.test.mjs passes without the change: not red first"]);
});
test("script:red-first passes on a new test that fails on the base code and nothing else changed", (t) => {
  const r = repo(t, { "add.mjs": add });
  assert.deepEqual(redFirst.check({ cwd: r.dir, base: "main", command: NODE_TEST }), []);
  r.write("add.mjs", fixed);
  r.write("add.test.mjs", addTest);
  assert.deepEqual(redFirst.check({ cwd: r.dir, base: "main", command: NODE_TEST }), []);
});

const twoTests = `test("a", () => { expect(1).toBe(1); });\ntest("b", () => { expect(2).toBe(2); });\n`;
test("script:tests-guard fails on a deleted test file, a removed test, a removed assertion and a .skip", (t) => {
  const r = repo(t, { "a.test.ts": twoTests, "b.test.ts": twoTests, "c.test.ts": twoTests, "d.test.ts": twoTests });
  rmSync(path.join(r.dir, "a.test.ts"));
  r.write("b.test.ts", `test("a", () => { expect(1).toBe(1); });\n`);
  r.write("c.test.ts", `test("a", () => { expect(1).toBe(1); });\ntest("b", () => {});\n`);
  r.write("d.test.ts", `test.skip("a", () => { expect(1).toBe(1); });\ntest("b", () => { expect(2).toBe(2); });\n`);
  assert.deepEqual(testsGuard.check({ cwd: r.dir, base: "main" }), [
    "a.test.ts deleted",
    "b.test.ts: fewer tests (2 → 1)",
    "b.test.ts: fewer assertions (2 → 1)",
    "c.test.ts: fewer assertions (2 → 1)",
    "d.test.ts: fewer tests (2 → 1)",
    "d.test.ts: .only / .skip / .todo",
  ]);
});
test("script:tests-guard passes when tests are only added or kept", (t) => {
  const r = repo(t, { "a.test.ts": twoTests });
  r.write("a.test.ts", twoTests + `test("c", () => { expect(3).toBe(3); });\n`);
  r.write("new.test.ts", twoTests);
  assert.deepEqual(testsGuard.check({ cwd: r.dir, base: "main" }), []);
});

test("script:allowlist-shrinks fails when an allowlist gains an entry, including in a new file", (t) => {
  const r = repo(t, { "allow.txt": "src/a.ts\nsrc/b.ts\n" });
  r.write("allow.txt", "src/a.ts\nsrc/b.ts\nsrc/c.ts\n");
  r.write("new-allow.txt", "src/d.ts\n");
  assert.deepEqual(allowlist.check({ cwd: r.dir, base: "main", files: ["allow.txt", "new-allow.txt"] }), ["allow.txt grew: src/c.ts", "new-allow.txt grew: src/d.ts"]);
});
test("script:allowlist-shrinks passes when entries are removed or only comments change", (t) => {
  const r = repo(t, { "allow.txt": "src/a.ts\nsrc/b.ts\n" });
  r.write("allow.txt", "# shrinking, 2026-12-26\nsrc/a.ts\n");
  assert.deepEqual(allowlist.check({ cwd: r.dir, base: "main", files: ["allow.txt"] }), []);
});
