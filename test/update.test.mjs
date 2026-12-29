// The look for a newer Coffee Shop CTO: every 10th watched job, said only when behind, never in a job's way.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { newer } from "../bin/coffee-update.mjs";

const root = fileURLToPath(new URL("..", import.meta.url));
const mine = JSON.parse(readFileSync(path.join(root, "package.json"), "utf8")).version;
const answers = (version) => `data:application/json,${encodeURIComponent(JSON.stringify({ version }))}`;

function machine(t, url) {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "coffee-update-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const jobs = path.join(dir, "jobs");
  mkdirSync(jobs);
  const node = (bin, ...args) => spawnSync(process.execPath, [path.join(root, "bin", bin), ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, COFFEE_JOBS_DIR: jobs, COFFEE_JOB_TICK_MS: "100", COFFEE_UPDATE_URL: url, NODE_OPTIONS: "" } });
  return {
    ask: () => node("coffee-update.mjs"),
    job: (script = "0") => node("coffee-job.mjs", "run", "tiny", "--", process.execPath, "-e", script),
    runs: () => readFileSync(path.join(jobs, "runs.json"), "utf8"),
    setRuns: (n) => writeFileSync(path.join(jobs, "runs.json"), n),
    project: (version) => { const at = path.join(dir, "node_modules", "coffee-shop-cto"); mkdirSync(at, { recursive: true }); writeFileSync(path.join(at, "package.json"), JSON.stringify({ version })); },
  };
}

test("update:newer compares each part as a number", () => {
  assert.deepEqual([["0.8.0", "0.7.0"], ["0.10.0", "0.9.9"], ["1.0.0", "0.99.0"], ["0.8.1", "0.8.0"]].map(([a, b]) => newer(a, b)), [true, true, true, true]);
  assert.deepEqual([["0.8.0", "0.8.0"], ["0.7.9", "0.8.0"], ["0.9.9", "0.10.0"]].map(([a, b]) => newer(a, b)), [false, false, false]);
});

test("update:the command says what is out, how to get it, and to ask first; up to date it says that", (t) => {
  const said = machine(t, answers("99.0.0")).ask().stdout;
  assert.ok(said.startsWith(`Coffee Shop CTO 99.0.0 is out: this plugin is ${mine}. Ask the human before updating.\n`));
  assert.match(said, /claude plugin update coffee-shop-cto@coffee-shop-cto/);
  assert.equal(machine(t, answers(mine)).ask().stdout, `Coffee Shop CTO ${mine} is the latest.\n`);
});

test("update:the checks installed in the project count too, when the plugin is up to date", (t) => {
  const m = machine(t, answers(mine));
  m.project("0.1.0");
  assert.equal(m.ask().stdout, `Coffee Shop CTO ${mine} is out: this project's checks are 0.1.0. Ask the human before updating.\n  npm install -D github:cooper-rm/coffee-shop-cto (in a pull request)\n`);
});

test("update:jobs count from 1; the 10th and the 20th look, the 9th and the 11th don't, a failed job counts too", (t) => {
  const m = machine(t, answers("99.0.0"));
  assert.doesNotMatch(m.job().stdout, /is out/);
  assert.equal(m.runs(), "1");
  m.setRuns("8");
  assert.doesNotMatch(m.job().stdout, /is out/);
  const tenth = m.job("process.exit(3)");
  assert.equal(tenth.status, 3);
  assert.match(tenth.stdout, /coffee-job: Coffee Shop CTO 99\.0\.0 is out/);
  assert.doesNotMatch(m.job().stdout, /is out/);
  m.setRuns("19");
  assert.match(m.job().stdout, /is out/);
  assert.equal(m.runs(), "20");
});

test("update:the 10th job up to date says nothing about it; a broken count starts again", (t) => {
  const m = machine(t, answers(mine));
  m.setRuns("9");
  assert.doesNotMatch(m.job().stdout, /Coffee Shop CTO/);
  m.setRuns("{not a number");
  assert.equal(m.job().status, 0);
  assert.equal(m.runs(), "1");
});

test("update:no answer leaves the job's own; the command says it could not ask", async (t) => {
  const silent = http.createServer(() => {});
  await new Promise((r) => silent.listen(0, "127.0.0.1", r));
  t.after(() => { silent.closeAllConnections(); silent.close(); });
  const m = machine(t, `http://127.0.0.1:${silent.address().port}/`);
  m.setRuns("9");
  const r = m.job();
  assert.deepEqual([r.status, r.stderr], [0, ""]);
  assert.match(r.stdout, /✔ tiny passed/);
  const asked = machine(t, "http://127.0.0.1:1/").ask();
  assert.deepEqual([asked.status, asked.stdout], [1, "Coffee Shop CTO: GitHub could not be reached, so whether there is a newer version is unknown.\n"]);
});

test("update:an answer that is no version is no answer", (t) => {
  assert.equal(machine(t, answers("99; rm -rf /")).ask().status, 1);
  assert.equal(machine(t, "data:text/html,<h1>sign in</h1>").ask().status, 1);
});
