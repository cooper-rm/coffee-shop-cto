// The watched jobs: when one is stopped (worked out by hand), what a run says and records, and what the hook refuses and tells.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { verdict } from "../bin/coffee-job.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const bin = path.join(root, "bin", "coffee-job.mjs");
const hook = path.join(root, "hooks", "jobs.cjs");
const MIN = 60_000;
const fine = { ranMs: 10 * MIN, ceilingMs: 60 * MIN, silentMs: 0, cpu: 100, lowLooks: 0, diskGb: 50 };

test("jobs:verdict stops at each limit and not just under it", () => {
  assert.equal(verdict(fine), null);
  assert.equal(verdict({ ...fine, ranMs: 60 * MIN - 1 }), null);
  assert.equal(verdict({ ...fine, ranMs: 60 * MIN }), "over its 60 minutes");
  assert.equal(verdict({ ...fine, lowLooks: 2 }), null);
  assert.equal(verdict({ ...fine, lowLooks: 3 }), "the machine ran out of memory");
  assert.equal(verdict({ ...fine, diskGb: 3 }), null);
  assert.equal(verdict({ ...fine, diskGb: 2.9 }), "under 3 GB of disk left");
  assert.equal(verdict({ ...fine, silentMs: 5 * MIN - 1, cpu: 0 }), null);
  assert.equal(verdict({ ...fine, silentMs: 5 * MIN, cpu: 1.9 }), "stuck: 5 minutes with no output and no work");
  // Quiet but working (a type check says nothing until it ends) gets 15 minutes.
  assert.equal(verdict({ ...fine, silentMs: 15 * MIN - 1, cpu: 2 }), null);
  assert.equal(verdict({ ...fine, silentMs: 15 * MIN, cpu: 100 }), "stuck: 15 minutes with no output");
});

function folder(t, heavy) {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "coffee-jobs-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(heavy ? { coffeeShop: { heavy } } : {}));
  const env = { ...process.env, COFFEE_JOBS_DIR: path.join(dir, "jobs"), COFFEE_JOB_TICK_MS: "100", CLAUDE_PROJECT_DIR: dir, NODE_OPTIONS: "" };
  return { dir, env, job: (...args) => spawnSync(process.execPath, [bin, ...args], { cwd: dir, env, encoding: "utf8" }), hear: (event) => spawnSync(process.execPath, [hook], { cwd: dir, env, encoding: "utf8", input: JSON.stringify(event) }) };
}
const node = (script) => ["--", process.execPath, "-e", script];
const kept = (f) => readFileSync(path.join(f.env.COFFEE_JOBS_DIR, "history.jsonl"), "utf8").trim().split("\n").map((l) => JSON.parse(l)).map(({ name, code, why }) => ({ name, code, why }));

test("jobs:run hands back the command's own answer and records it", (t) => {
  const f = folder(t);
  assert.equal(f.job("run", "good", ...node("0")).status, 0);
  assert.equal(f.job("run", "bad", ...node("process.exit(3)")).status, 3);
  assert.equal(f.job("run", "missing", "--", "no-such-command").status, 127);
  assert.deepEqual(kept(f), [{ name: "good", code: 0, why: null }, { name: "bad", code: 3, why: "exit 3" }, { name: "missing", code: 127, why: "exit 127" }]);
});

test("jobs:run says a crash for lack of memory in those words", (t) => {
  const r = folder(t).job("run", "types", "--", process.execPath, "--max-old-space-size=30", "-e", "const a = []; for (;;) a.push(Array(1e4).fill({}))");
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /✘ types FAILED: ran out of memory/);
});

test("jobs:run stops a job over its time, with what it started", (t) => {
  const f = folder(t);
  const r = f.job("run", "slow", "--minutes", "0.01", ...node("const c = require('child_process').spawn('sleep', ['30']); console.log('child ' + c.pid); setInterval(() => {}, 1000)"));
  assert.notEqual(r.status, 0);
  assert.equal(kept(f)[0].why, "over its 0 minutes");
  const child = Number(r.stdout.match(/child (\d+)/)[1]);
  assert.throws(() => process.kill(child, 0), { code: "ESRCH" });
});

test("jobs:run one at a time: three started together never overlap", async (t) => {
  const f = folder(t);
  const marks = path.join(f.dir, "marks");
  writeFileSync(marks, "");
  const script = `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(marks)}, 'in '); setTimeout(() => fs.appendFileSync(${JSON.stringify(marks)}, 'out '), 300)`;
  await Promise.all([1, 2, 3].map((n) => new Promise((r) => spawn(process.execPath, [bin, "run", `j${n}`, ...node(script)], { cwd: f.dir, env: f.env }).on("exit", r))));
  assert.equal(readFileSync(marks, "utf8"), "in out in out in out ");
});

test("jobs:run one at a time: two waiting on a job that died take turns, however slowly one takes it", async (t) => {
  const f = folder(t);
  const marks = path.join(f.dir, "marks");
  writeFileSync(marks, "");
  const script = `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(marks)}, 'in '); setTimeout(() => fs.appendFileSync(${JSON.stringify(marks)}, 'out '), 1500)`;
  f.job("run", "first", ...node("0"));
  // Process ids this high are never given out: a job whose watchdog and command are both gone.
  writeFileSync(path.join(f.env.COFFEE_JOBS_DIR, "current.json"), JSON.stringify({ name: "dead", runner: 2 ** 30, pid: 2 ** 30, beat: 0 }));
  // The first is a second late between seeing nobody and saying it is here: the other one must not get in between.
  const slow = path.join(f.dir, "slow.cjs");
  writeFileSync(slow, "const fs = require('fs'); const write = fs.writeFileSync; let first = true; fs.writeFileSync = (at, ...rest) => { if (first && String(at).includes('current.json')) { first = false; Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 1000); } return write(at, ...rest); }; require('module').syncBuiltinESMExports();");
  const start = (name, ...before) => new Promise((r) => spawn(process.execPath, [...before, bin, "run", name, ...node(script)], { cwd: f.dir, env: f.env }).on("exit", r));
  const late = start("late", "--require", slow);
  await new Promise((r) => setTimeout(r, 400));
  await Promise.all([late, start("next")]);
  assert.equal(readFileSync(marks, "utf8"), "in out in out ");
});

test("jobs:watch takes over a job whose watchdog was killed, and check says so before", async (t) => {
  const f = folder(t, []);
  const runner = spawn(process.execPath, [bin, "run", "long", ...node("setTimeout(() => {}, 4000)")], { cwd: f.dir, env: f.env, stdio: "ignore" });
  const on = path.join(f.env.COFFEE_JOBS_DIR, "current.json");
  for (let i = 0; i < 50; i++) { try { if (JSON.parse(readFileSync(on, "utf8")).pid) break; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 50)); }
  runner.kill("SIGKILL");
  await new Promise((r) => runner.on("exit", r));
  const before = f.job("check");
  assert.equal(before.status, 1);
  assert.match(before.stdout, /✘ long is running and watched\. Run `coffee-job watch`/);
  assert.match(f.hear({ hook_event_name: "Stop" }).stderr, /long is running with no watchdog/);
  assert.equal(f.job("watch").status, 1);
  assert.match(kept(f)[0].why, /^its watchdog died/);
});

test("jobs:a note left by a crash never takes another program for the job, though it has its id", async (t) => {
  const f = folder(t);
  f.job("run", "first", ...node("0"));
  const stranger = spawn("sleep", ["30"], { stdio: "ignore" });
  t.after(() => stranger.kill());
  writeFileSync(path.join(f.env.COFFEE_JOBS_DIR, "current.json"), JSON.stringify({ name: "old", runner: stranger.pid, pid: stranger.pid, minutes: 60, cwd: f.dir, log: "x", startedAt: Date.now() - 86_400_000, beat: Date.now() - 86_000_000 }));
  assert.match(f.job("watch").stdout, /nothing is running/);
  assert.match(f.job("run", "next", ...node("0")).stdout, /✔ next passed/);
  assert.equal(stranger.exitCode ?? stranger.signalCode, null);
});

test("jobs:run doesn't count the time the machine slept", async (t) => {
  const f = folder(t);
  const runner = spawn(process.execPath, [bin, "run", "slept", "--minutes", "0.1", ...node("setTimeout(() => {}, 2500)")], { cwd: f.dir, env: f.env, stdio: "ignore" });
  const ended = new Promise((r) => runner.on("exit", r));
  await new Promise((r) => setTimeout(r, 1000));
  const { pid } = JSON.parse(readFileSync(path.join(f.env.COFFEE_JOBS_DIR, "current.json"), "utf8"));
  // A closed lid: both stand still, past the job's 6 seconds.
  for (const p of [runner.pid, pid]) process.kill(p, "SIGSTOP");
  await new Promise((r) => setTimeout(r, 7000));
  // The watchdog first: it looks before the job can end by itself.
  process.kill(runner.pid, "SIGCONT");
  await new Promise((r) => setTimeout(r, 400));
  try { process.kill(pid, "SIGCONT"); } catch { /* stopped by the watchdog: the test fails below */ }
  assert.equal(await ended, 0);
  assert.equal(kept(f)[0].why, null);
});

test("jobs:run a cancelled job is never a passed one, even when its command ends well", async (t) => {
  const f = folder(t);
  const runner = spawn(process.execPath, [bin, "run", "cancelled", ...node("process.on('SIGINT', () => process.exit(0)); setInterval(() => {}, 1000)")], { cwd: f.dir, env: f.env, stdio: "ignore" });
  const ended = new Promise((r) => runner.on("exit", r));
  await new Promise((r) => setTimeout(r, 1000));
  runner.kill("SIGTERM");
  assert.notEqual(await ended, 0);
  assert.equal(kept(f)[0].why, "cancelled (SIGTERM)");
});

test("jobs:check passes when all is well, proving it on two tiny jobs", (t) => {
  const r = folder(t).job("check");
  assert.equal(r.status, 0, r.stdout);
  assert.match(r.stdout, /✔ the watchdog tells a failure and stops a job that overruns/);
});

const asks = (f, command) => f.hear({ hook_event_name: "PreToolUse", tool_input: { command } }).status;
test("jobs:hook refuses a heavy command run bare, however it is started, and nothing else", (t) => {
  const f = folder(t, ["tsc", "next build", "npm run verify"]);
  for (const bare of ["npx tsc --noEmit", "cd app && NODE_OPTIONS=--max-old-space-size=9 npx tsc", "nohup next build > log &", "npm run verify"]) assert.equal(asks(f, bare), 2, bare);
  for (const ok of [`node "${bin}" run types -- npx tsc --noEmit`, "npx coffee-job run types -- npx tsc --noEmit", "grep -n 'next build' package.json", "npm run verify:help", "tscheck", "git status"]) assert.equal(asks(f, ok), 0, ok);
  assert.equal(asks(folder(t), "npx tsc"), 0);
});
test("jobs:hook reads quotes: words about a heavy command are not one, and a watched one is not refused", (t) => {
  const f = folder(t, ["tsc", "next build"]);
  const hear = (command) => f.hear({ hook_event_name: "PreToolUse", tool_input: { command } });
  for (const command of ['git commit -m "fix\ntsc passes now"', "git commit -F - <<'EOF'\nfix\ntsc passes now\nEOF", 'npx coffee-job run a -- sh -c "next build && tsc -p x"', "echo 'a; tsc'"]) assert.equal(hear(command).status, 0, command);
  for (const command of ["./node_modules/.bin/tsc", "npx --no-install tsc", "if true; then tsc; fi", 'X="a b" tsc', "cat <<'EOF'\nhi\nEOF\ntsc"]) assert.equal(hear(command).status, 2, command);
  assert.match(hear('tsc -p "my app"').stderr, /-- tsc -p "my app"/);
});

test("jobs:hook a job started in a folder of the project is the project's; one in a neighbour whose name starts the same is not", (t) => {
  const f = folder(t, []);
  const tell = (cwd) => { mkdirSync(cwd, { recursive: true }); spawnSync(process.execPath, [bin, "run", path.basename(cwd), ...node("process.exit(1)")], { cwd, env: f.env }); return f.hear({ hook_event_name: "Stop" }).stderr; };
  assert.equal(tell(`${f.dir}-next`), "");
  rmSync(`${f.dir}-next`, { recursive: true });
  assert.match(tell(path.join(f.dir, "app")), /app failed: exit 1/);
  assert.equal(f.hear({ hook_event_name: "Stop" }).stderr, "");
});

test("jobs:hook refuses a wait that finds itself", (t) => {
  const f = folder(t, []);
  assert.equal(asks(f, 'until ! pgrep -f "run.sh types" >/dev/null; do sleep 2; done'), 2);
  assert.equal(asks(f, "until curl -s localhost:3000; do sleep 2; done"), 0);
  assert.equal(asks(f, "pgrep -f next"), 0);
});

test("jobs:hook tells an unseen failure before the agent stops, once, and at the next start if it never stopped", (t) => {
  const f = folder(t, []);
  f.job("run", "good", ...node("0"));
  assert.equal(f.hear({ hook_event_name: "Stop" }).status, 0);
  f.job("run", "types", ...node("process.exit(134)"));
  const first = f.hear({ hook_event_name: "Stop" });
  assert.equal(first.status, 2);
  assert.match(first.stderr, /types failed: ran out of memory/);
  assert.equal(f.hear({ hook_event_name: "Stop" }).status, 0);
  f.job("run", "tests", ...node("process.exit(1)"));
  assert.match(f.hear({ hook_event_name: "SessionStart" }).stdout, /tests failed: exit 1/);
});
test("jobs:hook another project's failure is not this one's, and a broken state never blocks", (t) => {
  const f = folder(t, []), other = folder(t, []);
  other.env.COFFEE_JOBS_DIR = f.env.COFFEE_JOBS_DIR;
  f.job("run", "types", ...node("process.exit(1)"));
  assert.equal(other.hear({ hook_event_name: "Stop" }).status, 0);
  writeFileSync(path.join(f.env.COFFEE_JOBS_DIR, "history.jsonl"), "not json\n");
  assert.equal(f.hear({ hook_event_name: "Stop" }).status, 0);
});
