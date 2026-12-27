#!/usr/bin/env node
// Rules 1 and 10: code copied, or a function rebuilt with other names, since <base>.
// Copies already there don't fail. jscpd (MIT) finds them; tests are left out.
// Usage: coffee-dupes <base-ref> [folder, default src]
import { spawnSync } from "node:child_process";
import { mkdtempSync, readFileSync, realpathSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import os from "node:os";
import path from "node:path";
import { finish, isMain } from "./git.mjs";

// The size of a copy worth acting on; how alike two functions must be (1 is the same but for names).
const SIZE = ["--min-lines", "8", "--min-tokens", "70", "--similarity=0.9"];
const TESTS = "**/*.test.*,**/*.spec.*,**/node_modules/**";

export function check({ cwd = process.cwd(), base, dir = "src" }) {
  const pkg = createRequire(import.meta.url).resolve("jscpd/package.json");
  const bin = path.join(path.dirname(pkg), Object.values(JSON.parse(readFileSync(pkg, "utf8")).bin)[0]);
  const out = mkdtempSync(path.join(os.tmpdir(), "coffee-dupes-"));
  try {
    const run = spawnSync(process.execPath, [bin, dir, "--baseline-from-ref", base, ...SIZE, "--ignore", TESTS, "--absolute", "--reporters", "json", "--output", out], { cwd, encoding: "utf8", timeout: 120_000 });
    if (run.status !== 0) return [`jscpd didn't finish: ${(run.stderr || run.error?.message || "").trim()}`];
    const at = (f) => `${path.relative(realpathSync(cwd), f.name)}:${f.start}-${f.end}`;
    return JSON.parse(readFileSync(path.join(out, "jscpd-report.json"), "utf8")).duplicates
      .filter((d) => d.isNew)
      .map((d) => `${at(d.firstFile)} copies ${at(d.secondFile)}: share one`);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}

if (isMain(import.meta.url)) finish("dupes", check({ base: process.argv[2] ?? "origin/main", dir: process.argv[3] }));
