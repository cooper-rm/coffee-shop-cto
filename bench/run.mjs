#!/usr/bin/env node
// Runs each (task × arm × run) as a real headless Claude Code session in its own
// workspace, then scores what it leaves behind (bench/lib.mjs). Arms:
//   baseline  Claude Code with no plugin, no user settings, no memory
//   coffee    the same plus exactly this plugin (--plugin-dir)
//   oneline   the same plus one sentence, to see whether a short prompt matches the plugin
// Every cell runs without Bash (it writes code, it can't run anything on this
// machine). Spends model usage: run it on purpose, not in npm test.
// Usage: node bench/run.mjs [--tasks a,b] [--arms baseline,coffee] [--runs 1] [--model sonnet] [--concurrency 2]
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { BENCH, ROOT, loadTask, runAgent, score, taskIds, workspace } from "./lib.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
const tasks = arg("tasks", taskIds().join(",")).split(",");
const arms = arg("arms", "baseline,coffee").split(",");
const runs = Number(arg("runs", "1"));
const model = arg("model", "claude-sonnet-5-6");
const concurrency = Number(arg("concurrency", "2"));
const cells = tasks.flatMap((t) => arms.flatMap((a) => Array.from({ length: runs }, (_, r) => ({ task: loadTask(t), arm: a, run: r }))));
const results = [];
let next = 0;
async function worker() {
  while (next < cells.length) {
    const c = cells[next++];
    const dir = workspace(`coffee-bench-${c.task.id}-${c.arm}-`);
    const meta = await runAgent(c.task.prompt, c.arm, dir, model);
    const s = await score(dir, c.task);
    results.push({ task: c.task.id, arm: c.arm, run: c.run, model, ...meta, ...s });
    console.log(`${c.task.id.padEnd(20)} ${c.arm.padEnd(9)} run ${c.run}  caught: ${s.caught.join(",") || "nothing"}  loc ${s.loc}  ${meta.error ? `ERROR ${meta.error}` : ""}`);
    rmSync(dir, { recursive: true, force: true });
  }
}
await Promise.all(Array.from({ length: Math.min(concurrency, cells.length) }, worker));

// Summary per arm: how often each task came back clean, and the totals.
const by = (arm) => results.filter((r) => r.arm === arm && !r.error); // a cell that errored out (model, timeout) says nothing about the arm
const lines = [`# Coffee Shop benchmark: ${new Date().toISOString().slice(0, 10)}, ${model}, ${runs} run(s), plugin ${JSON.parse(readFileSync(path.join(ROOT, "package.json"), "utf8")).version}`, "",
  "| arm | errored (not scored) | clean (nothing caught) | hidden tests pass | rule violations | over budget | type errors | median lines | wrote tests | cost |", "|---|---|---|---|---|---|---|---|---|---|"];
for (const arm of arms) {
  const rs = by(arm);
  const sum = (f) => rs.reduce((n, r) => n + f(r), 0);
  const locs = rs.map((r) => r.loc).sort((a, b) => a - b);
  lines.push(`| ${arm} | ${results.filter((r) => r.arm === arm && r.error).length} | ${sum((r) => (r.caught.length === 0 ? 1 : 0))}/${rs.length} | ${sum((r) => (r.hiddenFail === 0 ? 1 : 0))}/${rs.length} | ${sum((r) => Object.entries(r.violations).filter(([k]) => /^\d+$/.test(k)).reduce((n, [, v]) => n + v, 0))} | ${sum((r) => (r.caught.includes("loc") ? 1 : 0))} | ${sum((r) => r.tscErrors)} | ${locs[Math.floor(locs.length / 2)] ?? "—"} | ${sum((r) => (r.wroteTests ? 1 : 0))}/${rs.length} | $${sum((r) => r.cost ?? 0).toFixed(2)} |`);
}
lines.push("", "| task | " + arms.join(" | ") + " |", "|---|" + arms.map(() => "---").join("|") + "|");
for (const t of tasks) lines.push(`| ${t} | ` + arms.map((a) => results.filter((r) => r.task === t && r.arm === a).map((r) => (r.error ? "error" : r.caught.join(",") || "clean")).join(" · ")).join(" | ") + " |");
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
mkdirSync(path.join(BENCH, "results"), { recursive: true });
writeFileSync(path.join(BENCH, "results", `${stamp}.json`), JSON.stringify({ model, runs, arms, tasks, claude: execFileSync("claude", ["--version"], { encoding: "utf8" }).trim(), results }, null, 2));
writeFileSync(path.join(BENCH, "results", `${stamp}.md`), lines.join("\n") + "\n");
console.log("\n" + lines.join("\n"));
