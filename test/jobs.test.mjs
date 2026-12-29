// The watched jobs: when one is stopped (worked out by hand), what a run says and records, and what the hook refuses and tells.
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync, utimesSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { fits, late, timeLeft, verdict } from "../bin/coffee-job.mjs";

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

test("jobs:timeLeft reads the time a job's last line says it needs, and nothing else", () => {
  assert.equal(timeLeft("Mutation testing 35% (elapsed: ~4h 2m, remaining: ~7h 13m) 2320/2894 tested (147 survived, 89 timed out)\n"), 433 * MIN);
  assert.equal(timeLeft("remaining: ~2h 0m)\nremaining: ~50s)\n\n"), 50_000);
  assert.equal(timeLeft("elapsed: 1m, remaining: <1m)"), MIN);
  assert.equal(timeLeft("12% ETA: 1d 2h"), 26 * 60 * MIN);
  assert.equal(timeLeft("ETA 7h13m"), 433 * MIN);
  assert.equal(timeLeft("eta: 2m30s"), 150_000);
  // An older step's guess says nothing about the step on now.
  assert.equal(timeLeft("remaining: ~7h 13m)\n✓ mutation\n"), null);
  for (const other of ["", "3 tests remaining", "remaining: n/a", "remaining: 5 files", "beta 5m", "ETA 0:10:00", "remaining: 5min"]) assert.equal(timeLeft(other), null, other);
});

test("jobs:late starts just over a quarter too long, and only an estimate that fits, or a minute without one, ends it", () => {
  const at = (ranMs, leftMs) => ({ ranMs, restMs: 100 * MIN, leftMs });
  assert.equal(late(null, at(0, 125 * MIN)), null);
  assert.deepEqual(late(null, at(5, 125 * MIN + 1)), { from: 5, seen: 5 });
  assert.deepEqual(late({ from: 5, seen: 5 }, at(9, 200 * MIN)), { from: 5, seen: 9 });
  assert.equal(late({ from: 5, seen: 9 }, at(10, 125 * MIN)), null);
  // Another line came last at this look: still the same step, for a minute.
  assert.deepEqual(late({ from: 5, seen: 9 }, at(9 + MIN, null)), { from: 5, seen: 9 });
  assert.equal(late({ from: 5, seen: 9 }, at(10 + MIN, null)), null);
  assert.equal(late(null, at(10, null)), null);
});

test("jobs:verdict stops a job that has said for 15 minutes it can't finish in time", () => {
  // Last night's run, 35 minutes into its slow step: 225 of 600 minutes used, 524 more to go.
  const slow = { ...fine, ranMs: 225 * MIN, ceilingMs: 600 * MIN, leftMs: 524 * MIN, lateMs: 15 * MIN };
  assert.equal(verdict(slow), "too slow: 524 minutes to go and 375 left of its 600. Make it smaller, or give it more time");
  assert.equal(verdict({ ...slow, lateMs: 15 * MIN - 1 }), null);
  assert.equal(verdict({ ...slow, leftMs: null, lateMs: 0 }), null);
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

/** Says how long it still needs, ten times a second, until `ms` have gone by. */
const saying = (left, ms) => `const at = Date.now(); const i = setInterval(() => { console.log('remaining: ~' + (${left})(Date.now() - at)); if (Date.now() - at > ${ms}) clearInterval(i); }, 100)`;
test("jobs:run stops a job that keeps saying it can't finish in time, and leaves one whose first guesses were too long, or one that slept", async (t) => {
  const start = (f, left, ms) => new Promise((r) => spawn(process.execPath, [bin, "run", "job", "--minutes", "10", ...node(saying(left, ms))], { cwd: f.dir, env: f.env }).on("exit", r));
  const slow = folder(t), warm = folder(t), slept = folder(t);
  // 90 looks, a tenth of a second apart, stand for the 15 minutes.
  const ends = [start(slow, "() => '8h 0m'", 60_000), start(warm, "(ms) => ms < 3000 ? '8h 0m' : '1m'", 25_000)];
  // A closed lid: the job's own clock counted the sleep, so its estimate says nothing any more.
  const runner = spawn(process.execPath, [bin, "run", "job", "--minutes", "10", ...node(saying("() => '8h 0m'", 20_000))], { cwd: slept.dir, env: slept.env });
  ends.push(new Promise((r) => runner.on("exit", r)));
  await new Promise((r) => setTimeout(r, 1500));
  const { pid } = JSON.parse(readFileSync(path.join(slept.env.COFFEE_JOBS_DIR, "current.json"), "utf8"));
  for (const p of [runner.pid, pid]) process.kill(p, "SIGSTOP");
  await new Promise((r) => setTimeout(r, 2000));
  for (const p of [runner.pid, pid]) process.kill(p, "SIGCONT");
  const codes = await Promise.all(ends);
  assert.notEqual(codes[0], 0);
  assert.match(kept(slow)[0].why, /^too slow: 480 minutes to go and 10 left of its 10\./);
  assert.deepEqual([codes[1], kept(warm)[0].why], [0, null]);
  assert.deepEqual([codes[2], kept(slept)[0].why], [0, null]);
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

// ── Small jobs: beside the big one when there is memory ──
/** Worked out by hand: a small job may take 3 GB, and 15% of the machine must still be free after that. */
test("jobs:fits a small job starts beside a big one only when 3 GB and 15% are free", () => {
  // 16 GB: 3 + 2.4 = 5.4 GB, 33.75%. 32 GB: 3 + 4.8 = 7.8, 24.4%. 8 GB: 3 + 1.2 = 4.2, 52.5%.
  assert.deepEqual([[34, 16], [33, 16], [25, 32], [24, 32], [53, 8], [52, 8]].map(([free, gb]) => fits(free, gb)), [true, false, true, false, true, false]);
  // Memory that can't be read is no reason to try.
  assert.equal(fits(null, 16), false);
});

test("jobs:verdict a small job goes first when memory is low, and is stopped when it isn't small", () => {
  const small = { ...fine, small: true, beside: true, gb: 1 };
  assert.equal(verdict(small), null);
  assert.equal(verdict({ ...small, lowLooks: 1 }), "memory ran low, and a small job goes first");
  // Alone there is nothing to make way for: three looks, as any job.
  assert.equal(verdict({ ...small, beside: false, lowLooks: 2 }), null);
  assert.equal(verdict({ ...small, beside: false, lowLooks: 3 }), "the machine ran out of memory");
  assert.equal(verdict({ ...small, gb: 3 }), null);
  assert.equal(verdict({ ...small, gb: 3.1 }), "over 3 GB of memory, so not a small job: run it without --small");
  assert.equal(verdict({ ...fine, gb: 12 }), null);
});

const until = async (ready) => { for (let i = 0; i < 100; i++) { try { if (ready()) return; } catch { /* not yet */ } await new Promise((r) => setTimeout(r, 50)); } throw new Error("never ready"); };
/** A big job under way for `ms`; `free` is how much memory the machine is said to have. */
async function besideBig(t, free, ms = 3000) {
  const f = folder(t, []);
  f.env.COFFEE_JOB_FREE = String(free);
  const big = spawn(process.execPath, [bin, "run", "big", ...node(`setTimeout(() => {}, ${ms})`)], { cwd: f.dir, env: f.env, stdio: "ignore" });
  t.after(() => big.kill());
  await until(() => JSON.parse(readFileSync(path.join(f.env.COFFEE_JOBS_DIR, "current.json"), "utf8")).pid);
  return { f, big, ended: new Promise((r) => big.on("exit", r)) };
}

test("jobs:run --small doesn't wait for a big one when there is memory, and both are recorded", async (t) => {
  const { f, ended } = await besideBig(t, 90);
  const r = f.job("run", "quick", "--small", ...node("0"));
  assert.equal(r.status, 0);
  assert.doesNotMatch(r.stdout, /waits/);
  assert.equal(await ended, 0);
  assert.deepEqual(kept(f).map((j) => j.name), ["quick", "big"]);
});

test("jobs:run --small waits its turn when memory is short; a big job always does", async (t) => {
  const short = await besideBig(t, 11, 1500);
  assert.match(short.f.job("run", "quick", "--small", ...node("0")).stdout, /quick waits for big to finish, or for memory/);
  assert.deepEqual(kept(short.f).map((j) => j.name), ["big", "quick"]);
  const roomy = await besideBig(t, 90, 1500);
  assert.match(roomy.f.job("run", "next", ...node("0")).stdout, /next waits for big to finish/);
  assert.deepEqual(kept(roomy.f).map((j) => j.name), ["big", "next"]);
});

test("jobs:run --small one small job at a time, and alone it needs no spare memory", async (t) => {
  const f = folder(t);
  f.env.COFFEE_JOB_FREE = "11";
  const marks = path.join(f.dir, "marks");
  writeFileSync(marks, "");
  const script = `const fs = require('fs'); fs.appendFileSync(${JSON.stringify(marks)}, 'in '); setTimeout(() => fs.appendFileSync(${JSON.stringify(marks)}, 'out '), 300)`;
  await Promise.all([1, 2, 3].map((n) => new Promise((r) => spawn(process.execPath, [bin, "run", `s${n}`, "--small", ...node(script)], { cwd: f.dir, env: f.env }).on("exit", r))));
  assert.equal(readFileSync(marks, "utf8"), "in out in out in out ");
  assert.equal(kept(f).length, 3);
});

test("jobs:run --small gets 2 GB for Node and 10 minutes at most", (t) => {
  const f = folder(t);
  assert.match(f.job("run", "quick", "--small", ...node("console.log(process.env.NODE_OPTIONS); process.exit(1)")).stdout, /--max-old-space-size=2048/);
  assert.match(f.job("run", "quick", "--small", "--minutes", "90", ...node("0")).stdout, /at most 10 minutes/);
  assert.match(f.job("run", "quick", "--minutes", "4", "--small", ...node("0")).stdout, /at most 4 minutes/);
});

test("jobs:check and the hook see a small job that lost its watchdog", async (t) => {
  const f = folder(t, []);
  const runner = spawn(process.execPath, [bin, "run", "quick", "--small", ...node("setTimeout(() => {}, 4000)")], { cwd: f.dir, env: f.env, stdio: "ignore" });
  await until(() => JSON.parse(readFileSync(path.join(f.env.COFFEE_JOBS_DIR, "small.json"), "utf8")).pid);
  runner.kill("SIGKILL");
  await new Promise((r) => runner.on("exit", r));
  assert.match(f.job("check").stdout, /✘ quick is running and watched/);
  assert.match(f.hear({ hook_event_name: "Stop" }).stderr, /quick is running with no watchdog/);
  assert.equal(f.job("watch").status, 1);
  assert.match(kept(f)[0].why, /^its watchdog died/);
});

test("jobs:run --small alone with memory low isn't stopped at its first look", (t) => {
  const f = folder(t);
  Object.assign(f.env, { COFFEE_JOB_FREE: "9", COFFEE_JOB_TICK_MS: "2000" });
  // One look, ended long before the third.
  assert.match(f.job("run", "quick", "--small", ...node("setTimeout(() => {}, 300)")).stdout, /✔ quick passed/);
});

test("jobs:run a hundred jobs beside a long one never clear its log away", async (t) => {
  const { f, ended } = await besideBig(t, 90);
  const { log } = JSON.parse(readFileSync(path.join(f.env.COFFEE_JOBS_DIR, "current.json"), "utf8"));
  for (let i = 0; i < 101; i++) writeFileSync(path.join(f.env.COFFEE_JOBS_DIR, `9${String(i).padStart(12, "0")}-other.log`), "");
  assert.equal(f.job("run", "quick", "--small", ...node("0")).status, 0);
  assert.equal(existsSync(log), true);
  // 103 in all: the oldest three are the long one, the one just ending (both kept) and the first of the others.
  const left = readdirSync(f.env.COFFEE_JOBS_DIR).filter((n) => n.endsWith(".log"));
  assert.equal(left.length, 102);
  assert.equal(left.includes("9000000000000-other.log"), false);
  assert.equal(await ended, 0);
  assert.equal(kept(f).at(-1).why, null);
});

test("jobs:run a log somebody deleted doesn't kill the watchdog", async (t) => {
  const { f, ended } = await besideBig(t, 90, 1500);
  rmSync(JSON.parse(readFileSync(path.join(f.env.COFFEE_JOBS_DIR, "current.json"), "utf8")).log);
  assert.equal(await ended, 0);
  assert.deepEqual(kept(f), [{ name: "big", code: 0, why: null }]);
});

test("jobs:run a lock left behind, even dated in the future, holds nobody up", (t) => {
  const f = folder(t);
  for (const seconds of [-60, 3600]) {
    const door = path.join(f.env.COFFEE_JOBS_DIR, "turn");
    mkdirSync(door, { recursive: true });
    utimesSync(door, Date.now() / 1000 + seconds, Date.now() / 1000 + seconds);
    assert.match(f.job("run", "next", ...node("0")).stdout, /✔ next passed/);
    assert.equal(existsSync(door), false);
  }
});

test("jobs:run an option it doesn't know is said, not ignored", (t) => {
  const r = folder(t).job("run", "quick", "--smal", ...node("0"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /--smal/);
});

test("jobs:run a name left out is said, not taken for a job called --small", (t) => {
  const f = folder(t);
  const r = f.job("run", "--small", ...node("0"));
  assert.equal(r.status, 2);
  assert.match(r.stderr, /^coffee-job run <name>/);
  assert.equal(existsSync(f.env.COFFEE_JOBS_DIR), false);
});

test("jobs:run a lock left behind is taken over by one at a time, however many wait on it", async (t) => {
  const f = folder(t);
  const jobs = f.env.COFFEE_JOBS_DIR, rounds = 40, marks = path.join(f.dir, "marks");
  mkdirSync(jobs);
  writeFileSync(marks, "");
  // Six ready and looking before each round starts, so they meet at the old lock together.
  const waiter = `import { appendFileSync, existsSync, writeFileSync } from "node:fs";
    const { behindDoor } = await import(${JSON.stringify(new URL("../bin/coffee-job.mjs", import.meta.url).href)});
    const say = (w) => appendFileSync(${JSON.stringify(marks)}, w);
    for (let r = 0; r < ${rounds}; r++) {
      writeFileSync(${JSON.stringify(f.dir)} + "/ready-" + r + "-" + process.pid, "");
      while (!existsSync(${JSON.stringify(f.dir)} + "/go-" + r));
      behindDoor(() => { say("in "); const until = Date.now() + 2; while (Date.now() < until); say("out "); });
    }`;
  const waiters = [1, 2, 3, 4, 5, 6].map(() => spawn(process.execPath, ["--input-type=module", "-e", waiter], { env: f.env }));
  t.after(() => waiters.forEach((w) => w.kill()));
  const all = Promise.all(waiters.map((w) => new Promise((r) => w.on("exit", r))));
  const from = Date.now();
  for (let r = 0; r < rounds; r++) {
    await until(() => readdirSync(f.dir).filter((n) => n.startsWith(`ready-${r}-`)).length === 6);
    mkdirSync(path.join(jobs, "turn"));
    utimesSync(path.join(jobs, "turn"), Date.now() / 1000 - 60, Date.now() / 1000 - 60);
    writeFileSync(path.join(f.dir, `go-${r}`), "");
  }
  assert.deepEqual(await all, [0, 0, 0, 0, 0, 0]);
  assert.equal(readFileSync(marks, "utf8"), "in out ".repeat(6 * rounds));
  // Nobody sat out another 10 seconds.
  assert.ok(Date.now() - from < 10_000 * 2);
});

test("jobs:hook says what failed within its 5 seconds, even when it can't note that it did", (t) => {
  const f = folder(t, []);
  f.job("run", "bad", ...node("process.exit(3)"));
  writeFileSync(path.join(f.dir, "package.json"), JSON.stringify({ coffeeShop: { heavy: [], maxAgents: 2 } }));
  mkdirSync(path.join(f.env.COFFEE_JOBS_DIR, "turn"));
  const from = Date.now();
  const r = f.hear({ hook_event_name: "Stop", session_id: "s1", background_tasks: [] });
  assert.equal(r.status, 2);
  assert.match(r.stderr, /bad failed: exit 3/);
  assert.ok(Date.now() - from < 3500);
});
