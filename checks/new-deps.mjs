#!/usr/bin/env node
// Rule 1: a dependency added since <base> fails unless the human approved it
// (one package name per line in .coffee/approved-deps.txt).
// Usage: coffee-new-deps <base-ref>
import { readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { atBase, finish, isMain } from "./git.mjs";

const deps = (json) => {
  const p = JSON.parse(json ?? "{}");
  return new Set(Object.keys({ ...p.dependencies, ...p.devDependencies, ...p.optionalDependencies }));
};

export function check({ cwd = process.cwd(), base }) {
  const before = deps(atBase(cwd, base, "package.json"));
  const now = deps(readFileSync(path.join(cwd, "package.json"), "utf8"));
  const approvedFile = path.join(cwd, ".coffee", "approved-deps.txt");
  const approved = new Set(existsSync(approvedFile) ? readFileSync(approvedFile, "utf8").split("\n").map((l) => l.trim()) : []);
  return [...now].filter((d) => !before.has(d) && !approved.has(d)).map((d) => `${d} added without approval (add it to .coffee/approved-deps.txt once the human says yes)`);
}

if (isMain(import.meta.url)) finish("new-deps", check({ base: process.argv[2] ?? "origin/main" }));
