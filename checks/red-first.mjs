#!/usr/bin/env node
// Rule 9: every test file added or changed since <base> must FAIL when run
// against <base>'s code. A test that passes without the change proves nothing.
// Usage: coffee-red-first <base-ref> "<test command, {file} = the test file>"
import { cpSync, existsSync, mkdtempSync, mkdirSync, rmSync, symlinkSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { git, TEST_FILE, finish, isMain } from "./git.mjs";

export function changedTests(cwd, base) {
  const tracked = git(cwd, "diff", "--name-only", "--diff-filter=AM", base).split("\n");
  const untracked = git(cwd, "ls-files", "--others", "--exclude-standard").split("\n");
  return [...new Set([...tracked, ...untracked])].filter((f) => TEST_FILE.test(f)).sort();
}

export function check({ cwd = process.cwd(), base, command }) {
  const files = changedTests(cwd, base);
  if (files.length === 0) return [];
  const dir = mkdtempSync(path.join(os.tmpdir(), "red-first-"));
  rmSync(dir, { recursive: true });
  git(cwd, "worktree", "add", "--detach", "--quiet", dir, base);
  try {
    if (existsSync(path.join(cwd, "node_modules"))) symlinkSync(path.join(cwd, "node_modules"), path.join(dir, "node_modules"));
    // A test runner's own context variable would change how the nested run reports; drop it.
    const env = { ...process.env };
    delete env.NODE_TEST_CONTEXT;
    const problems = [];
    for (const file of files) {
      mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
      cpSync(path.join(cwd, file), path.join(dir, file));
      const run = spawnSync(command.replaceAll("{file}", file), { cwd: dir, env, shell: true, encoding: "utf8", timeout: 600_000 });
      if (run.status === 0) problems.push(`${file} passes without the change: not red first`);
    }
    return problems;
  } finally {
    git(cwd, "worktree", "remove", "--force", dir);
  }
}

if (isMain(import.meta.url)) finish("red-first", check({ base: process.argv[2] ?? "origin/main", command: process.argv[3] }));
