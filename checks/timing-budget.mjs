#!/usr/bin/env node
// Rules 7 and 8: every timed screen shows its frame in ≤ 100 ms with no layout
// shift, and every timed save shows in ≤ 50 ms.
// Input: { results: { <screen>: { <width>: { frame, shift, save? } } } }
// Usage: coffee-timing-budget <results.json>
import { readFileSync } from "node:fs";
import { finish, isMain } from "./git.mjs";

export const BUDGET = { frame: 100, save: 50, shift: 0 };

export function check(json, budget = BUDGET) {
  const problems = [];
  const results = json.results ?? {};
  if (Object.keys(results).length === 0) problems.push("no screens timed");
  for (const [screen, widths] of Object.entries(results)) {
    for (const [width, r] of Object.entries(widths)) {
      const at = `${screen} @${width}`;
      if (r.frame == null) problems.push(`${at}: frame never showed`);
      else if (r.frame > budget.frame) problems.push(`${at}: frame ${r.frame} ms > ${budget.frame} ms`);
      if ((r.shift ?? 0) > budget.shift) problems.push(`${at}: layout shift ${r.shift} > ${budget.shift}`);
      if (r.save != null && r.save > budget.save) problems.push(`${at}: save ${r.save} ms > ${budget.save} ms`);
    }
  }
  return problems;
}

if (isMain(import.meta.url)) finish("timing-budget", check(JSON.parse(readFileSync(process.argv[2], "utf8"))));
