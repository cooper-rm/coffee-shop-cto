// The checks as a project runs them: `npx coffee-…` goes through a link in
// node_modules/.bin. Each one must actually run there; one that doesn't prints
// nothing and exits 0, which reads as a pass.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, symlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "..");
const { bin } = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8"));

for (const [name, file] of Object.entries(bin))
  test(`installed:${name} runs through its link`, (t) => {
    const dir = mkdtempSync(path.join(os.tmpdir(), "coffee-bin-"));
    t.after(() => rmSync(dir, { recursive: true, force: true }));
    symlinkSync(path.join(root, file), path.join(dir, name));
    // An empty folder: a check complains or errors, coffee-init writes its files. Silence means it never ran.
    const run = spawnSync(process.execPath, [path.join(dir, name), "no-such-ref"], { cwd: dir, encoding: "utf8" });
    assert.notEqual(run.stdout + run.stderr, "");
  });
