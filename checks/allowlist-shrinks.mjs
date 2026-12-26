#!/usr/bin/env node
// Rule 10: an allowlist (exceptions to a rule) only shrinks. Fails when any
// listed file has a line that wasn't there at <base>.
// Usage: coffee-allowlist-shrinks <base-ref> <file>...
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { atBase, finish, isMain } from "./git.mjs";

const entries = (src) => new Set((src ?? "").split("\n").map((l) => l.trim()).filter((l) => l && !/^(\/\/|#|\/\*|\*)/.test(l)));

export function check({ cwd = process.cwd(), base, files }) {
  const problems = [];
  for (const file of files) {
    const full = path.join(cwd, file);
    const before = entries(atBase(cwd, base, file));
    const now = entries(existsSync(full) ? readFileSync(full, "utf8") : "");
    for (const line of now) if (!before.has(line)) problems.push(`${file} grew: ${line}`);
  }
  return problems;
}

if (isMain(import.meta.url)) {
  const [base, ...files] = process.argv.slice(2);
  finish("allowlist-shrinks", check({ base, files }));
}
