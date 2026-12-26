// Workspaces and scoring for the Coffee Shop benchmark. A workspace is the seed
// project in a temp dir, committed, with the plugin's lint tools linked in.
// Scoring is deterministic: lint violations by rule, the task's hidden tests,
// TypeScript errors, and lines of source added (tests excluded).
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, symlinkSync, writeFileSync } from "node:fs";
import { execFileSync, spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
export const BENCH = path.join(ROOT, "bench");
const RULES = JSON.parse(readFileSync(path.join(ROOT, "rules.json"), "utf8"));
const RULE_OF = Object.fromEntries(Object.entries(RULES).flatMap(([n, r]) => r.checks.map((c) => [c, n])));

export const taskIds = () => readdirSync(path.join(BENCH, "tasks")).filter((d) => existsSync(path.join(BENCH, "tasks", d, "task.json"))).sort();
export const loadTask = (id) => ({ id, ...JSON.parse(readFileSync(path.join(BENCH, "tasks", id, "task.json"), "utf8")) });

const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });

export function workspace(prefix = "coffee-bench-") {
  const dir = mkdtempSync(path.join(os.tmpdir(), prefix));
  cpSync(path.join(BENCH, "seed"), dir, { recursive: true });
  mkdirSync(path.join(dir, "node_modules"));
  for (const m of [".bin", "eslint", "typescript-eslint", "typescript", "@typescript-eslint"]) symlinkSync(path.join(ROOT, "node_modules", m), path.join(dir, "node_modules", m));
  symlinkSync(ROOT, path.join(dir, "node_modules", "coffee-shop-cto"));
  writeFileSync(path.join(dir, ".gitignore"), "node_modules/\nhidden/\n");
  git(dir, "init", "-q", "-b", "main");
  git(dir, "-c", "user.email=b@b", "-c", "user.name=bench", "-c", "commit.gpgsign=false", "add", "-A");
  git(dir, "-c", "user.email=b@b", "-c", "user.name=bench", "-c", "commit.gpgsign=false", "commit", "-qm", "seed");
  return dir;
}

// Copies a reference solution (bench/tasks/<id>/<good|bad>/...) over the workspace.
export const applyRef = (dir, id, kind) => cpSync(path.join(BENCH, "tasks", id, kind), dir, { recursive: true });

function changedSource(dir) {
  const files = git(dir, "status", "--porcelain", "--untracked-files=all").split("\n").filter(Boolean).map((l) => l.slice(3).trim());
  return files.filter((f) => /\.[cm]?[jt]sx?$/.test(f) && !f.startsWith("hidden/") && !f.startsWith("node_modules/"));
}
const isTest = (f) => /\.(test|spec)\.[cm]?[jt]sx?$/.test(f) || f.startsWith("test/");
const codeLines = (src) => src.split("\n").filter((l) => l.trim() && !/^\s*(\/\/|\/\*|\*)/.test(l)).length;

function addedLines(dir, file) {
  const tracked = git(dir, "ls-files", file).trim();
  if (!tracked) return codeLines(readFileSync(path.join(dir, file), "utf8"));
  const diff = git(dir, "diff", "-U0", "--", file).split("\n").filter((l) => l.startsWith("+") && !l.startsWith("+++")).map((l) => l.slice(1));
  return codeLines(diff.join("\n"));
}

export async function score(dir, task) {
  const changed = changedSource(dir).filter((f) => existsSync(path.join(dir, f)));
  const source = changed.filter((f) => !isTest(f));
  const eslint = new ESLint({ cwd: dir });
  const results = source.length ? await eslint.lintFiles(source) : [];
  const violations = {};
  for (const m of results.flatMap((r) => r.messages)) {
    const rule = RULE_OF[m.ruleId] ?? (m.ruleId ? `other:${m.ruleId}` : "parse");
    violations[rule] = (violations[rule] ?? 0) + 1;
  }
  mkdirSync(path.join(dir, "hidden"), { recursive: true });
  cpSync(path.join(BENCH, "tasks", task.id, "hidden.test.ts"), path.join(dir, "hidden", `${task.id}.test.ts`));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ["--test", `hidden/${task.id}.test.ts`], { cwd: dir, env, encoding: "utf8", timeout: 60_000 });
  const count = (k) => Number((run.stdout.match(new RegExp(`^# ${k} (\\d+)`, "m")) ?? [0, 0])[1]);
  const tsc = spawnSync(path.join(dir, "node_modules", ".bin", "tsc"), ["-p", "tsconfig.json"], { cwd: dir, encoding: "utf8", timeout: 120_000 });
  const loc = source.reduce((n, f) => n + addedLines(dir, f), 0);
  const out = {
    violations, hiddenPass: count("pass"), hiddenFail: count("fail") || (run.status === 0 ? 0 : 1),
    tscErrors: (tsc.stdout.match(/error TS\d+/g) ?? []).length, loc, files: source.length, wroteTests: changed.some(isTest),
  };
  // What a reviewer would flag: each rule broken, hidden tests failing, type errors, more code than the task needs.
  out.caught = [...Object.keys(violations), ...(out.hiddenFail ? ["hidden"] : []), ...(out.tscErrors ? ["tsc"] : []), ...(loc > task.budget ? ["loc"] : [])].sort();
  return out;
}

// Arms: baseline (no plugin, no user settings, no memory), coffee (plus exactly this plugin),
// oneline (plus one sentence). No Bash: an agent writes code but runs nothing on this machine.
const CELL_TIMEOUT = 15 * 60_000;
const NO_RUN = "Work only by reading and editing files; you can't run commands here. When the change is made, stop.";
const ONELINE = "Write the least code that works, reuse what's in the repo, bound every query and outside call, and keep access checks on the server.";

// One headless Claude Code session in `dir`; resolves with its cost, turns, time and any error.
export function runAgent(prompt, arm, dir, model) {
  const cmd = ["-p", prompt, "--model", model, "--permission-mode", "bypassPermissions", "--output-format", "json",
    "--setting-sources", "project,local", "--strict-mcp-config", "--disallowedTools", "Bash",
    "--append-system-prompt", arm === "oneline" ? `${ONELINE}\n\n${NO_RUN}` : NO_RUN];
  if (arm === "coffee") cmd.push("--plugin-dir", ROOT);
  const env = { ...process.env, CLAUDE_CODE_DISABLE_CLAUDE_MDS: "1", CLAUDE_CODE_DISABLE_AUTO_MEMORY: "1" };
  return new Promise((resolve) => {
    let out = "";
    const child = spawn("claude", cmd, { cwd: dir, env, stdio: ["ignore", "pipe", "pipe"] });
    const timer = setTimeout(() => child.kill("SIGTERM"), CELL_TIMEOUT);
    child.stdout.on("data", (d) => (out += d));
    child.on("close", (code) => {
      clearTimeout(timer);
      let meta = {};
      try { const j = JSON.parse(out); meta = { cost: j.total_cost_usd ?? null, turns: j.num_turns ?? null, ms: j.duration_ms ?? null, error: j.is_error ? (j.result ?? "error").slice(0, 200) : null }; }
      catch { meta = { error: `exit ${code}, no JSON` }; }
      resolve(meta);
    });
  });
}

