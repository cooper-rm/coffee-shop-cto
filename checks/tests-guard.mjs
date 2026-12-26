#!/usr/bin/env node
// Rule 9: never delete, skip or weaken a test. Fails when a test file that
// existed at <base> is gone, has fewer tests or fewer assertions, or any test
// file has .only / .skip / .todo.
// Usage: coffee-tests-guard <base-ref>
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { git, atBase, TEST_FILE, finish, isMain } from "./git.mjs";

const count = (src, re) => (src.match(re) ?? []).length;
const TESTS = /\b(it|test)(\.each\([^)]*\))?\s*\(/g;
const ASSERTS = /\b(expect|assert)\b\s*[.(]/g;
const SKIPS = /\b(describe|it|test)\.(only|skip|todo)\b|\b(xit|xdescribe|fit|fdescribe)\s*\(/;

export function check({ cwd = process.cwd(), base }) {
  const problems = [];
  const before = git(cwd, "ls-tree", "-r", "--name-only", base).split("\n").filter((f) => TEST_FILE.test(f));
  for (const file of before) {
    const full = path.join(cwd, file);
    if (!existsSync(full)) { problems.push(`${file} deleted`); continue; }
    const was = atBase(cwd, base, file), now = readFileSync(full, "utf8");
    if (count(now, TESTS) < count(was, TESTS)) problems.push(`${file}: fewer tests (${count(was, TESTS)} → ${count(now, TESTS)})`);
    if (count(now, ASSERTS) < count(was, ASSERTS)) problems.push(`${file}: fewer assertions (${count(was, ASSERTS)} → ${count(now, ASSERTS)})`);
  }
  const current = git(cwd, "ls-files", "--cached", "--others", "--exclude-standard").split("\n").filter((f) => TEST_FILE.test(f));
  for (const file of current) {
    const full = path.join(cwd, file);
    if (existsSync(full) && SKIPS.test(readFileSync(full, "utf8"))) problems.push(`${file}: .only / .skip / .todo`);
  }
  return problems;
}

if (isMain(import.meta.url)) finish("tests-guard", check({ base: process.argv[2] ?? "origin/main" }));
