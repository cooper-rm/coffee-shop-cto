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

const ID = "coffee-shop-cto@coffee-shop-cto";
/** `installed`: what a stand-in `claude` has (the real one is never on the path here); null: no Claude Code. `stuck`: its updates do nothing. */
function machine(t, url, installed = null, stuck = false) {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "coffee-update-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  const jobs = path.join(dir, "jobs");
  mkdirSync(jobs);
  const bin = path.join(dir, "bin"), has = path.join(dir, "has.json"), calls = path.join(dir, "calls");
  mkdirSync(bin);
  writeFileSync(calls, "");
  if (installed) {
    writeFileSync(has, JSON.stringify(installed.map((p) => ({ id: ID, projectPath: p.scope === "project" ? dir : undefined, ...p }))));
    writeFileSync(path.join(bin, "claude"), `#!${process.execPath}
const fs = require("fs"), [, , , verb, ...rest] = process.argv, has = JSON.parse(fs.readFileSync(${JSON.stringify(has)}));
if (verb === "list") return console.log(JSON.stringify(has));
fs.appendFileSync(${JSON.stringify(calls)}, [verb, ...rest].join(" ") + "\\n");
if (verb === "update" && !${stuck}) fs.writeFileSync(${JSON.stringify(has)}, JSON.stringify(has.map((p) => (p.id === rest[0] && p.scope === rest[2] ? { ...p, version: "99.0.0" } : p))));
`, { mode: 0o755 });
  }
  const node = (file, ...args) => spawnSync(process.execPath, [path.join(root, "bin", file), ...args], { cwd: dir, encoding: "utf8", env: { ...process.env, PATH: `${bin}:/usr/bin:/bin`, COFFEE_JOBS_DIR: jobs, COFFEE_JOB_TICK_MS: "100", COFFEE_UPDATE_URL: url, NODE_OPTIONS: "" } });
  return {
    calls: () => readFileSync(calls, "utf8"),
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

test("update:the plugin updates itself, each copy where it is installed, and says from what to what", (t) => {
  const m = machine(t, answers("99.0.0"), [{ scope: "user", version: "0.5.0" }, { scope: "project", version: "0.7.0" }, { id: "other@x", scope: "user", version: "0.1.0" }]);
  assert.equal(m.ask().stdout, "Coffee Shop CTO updated itself to 99.0.0 (was 0.5.0, 0.7.0). New sessions use it.\n");
  assert.equal(m.calls(), `marketplace update coffee-shop-cto\nupdate ${ID} --scope user\nupdate ${ID} --scope project\n`);
});

test("update:up to date, or ahead of main, or another project's copy: nothing is run", (t) => {
  const m = machine(t, answers("0.8.0"), [{ scope: "user", version: "0.8.0" }, { scope: "project", version: "0.9.0" }, { scope: "project", version: "0.1.0", projectPath: "/somewhere/else" }]);
  assert.equal(m.ask().stdout, "Coffee Shop CTO 0.8.0 is the latest.\n");
  assert.equal(m.calls(), "");
});

test("update:an update that didn't take is said, with what to run", (t) => {
  assert.equal(machine(t, answers("99.0.0"), [{ scope: "user", version: "0.5.0" }], true).ask().stdout, "Coffee Shop CTO 99.0.0 is out and could not update itself (still 0.5.0). Run: claude plugin marketplace update coffee-shop-cto && claude plugin update coffee-shop-cto@coffee-shop-cto\n");
});

test("update:the project's checks are not changed under its feet: said, for the next pull request", (t) => {
  const m = machine(t, answers("99.0.0"));
  m.project("0.1.0");
  assert.equal(m.ask().stdout, "This project's Coffee Shop checks are 0.1.0, 99.0.0 is out. Move them in your next pull request: npm install -D github:cooper-rm/coffee-shop-cto\n");
});

test("update:jobs count from 1; the 10th and the 20th look, the 9th and the 11th don't, a failed job counts too", (t) => {
  const m = machine(t, answers("99.0.0"));
  m.project("0.1.0");
  assert.doesNotMatch(m.job().stdout, /is out/);
  assert.equal(m.runs(), "1");
  m.setRuns("8");
  assert.doesNotMatch(m.job().stdout, /is out/);
  const tenth = m.job("process.exit(3)");
  assert.equal(tenth.status, 3);
  assert.match(tenth.stdout, /coffee-job: This project's Coffee Shop checks are 0\.1\.0, 99\.0\.0 is out/);
  assert.doesNotMatch(m.job().stdout, /is out/);
  m.setRuns("19");
  assert.match(m.job().stdout, /is out/);
  assert.equal(m.runs(), "20");
});

test("update:the 10th job up to date says nothing about it; a broken count starts again", (t) => {
  const m = machine(t, answers(mine));
  m.setRuns("9");
  assert.doesNotMatch(m.job().stdout, /Coffee Shop/);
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
