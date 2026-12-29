// The agent cap: off unless the project sets it, how many are counted, and that a count never stays stuck.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from "node:fs";
import { spawn, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const hook = fileURLToPath(new URL("../hooks/jobs.cjs", import.meta.url));

function project(t, coffeeShop) {
  const dir = realpathSync(mkdtempSync(path.join(os.tmpdir(), "coffee-agents-")));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify(coffeeShop ? { coffeeShop } : {}));
  const env = { ...process.env, COFFEE_JOBS_DIR: path.join(dir, "jobs"), CLAUDE_PROJECT_DIR: dir };
  const tell = (event, session = "s1") => spawnSync(process.execPath, [hook], { cwd: dir, env, encoding: "utf8", input: JSON.stringify({ session_id: session, ...event }) });
  return {
    dir, env, tell,
    asks: (session, tool = "Agent") => tell({ hook_event_name: "PreToolUse", tool_name: tool, tool_input: { prompt: "look" } }, session).status,
    starts: (id, session) => tell({ hook_event_name: "SubagentStart", agent_id: id, agent_type: "Explore" }, session).status,
    ends: (id, session) => tell({ hook_event_name: "SubagentStop", agent_id: id, agent_type: "Explore", background_tasks: [] }, session).status,
  };
}

test("agents:cap off at first: no setting, 0, or not a whole number refuses nobody and writes nothing", (t) => {
  for (const set of [undefined, {}, { heavy: ["tsc"] }, { maxAgents: 0 }, { maxAgents: -1 }, { maxAgents: 1.5 }, { maxAgents: "2" }]) {
    const p = project(t, set);
    assert.deepEqual([1, 2, 3, 4, 5].map(() => p.asks()), [0, 0, 0, 0, 0], JSON.stringify(set));
    assert.throws(() => readFileSync(path.join(p.env.COFFEE_JOBS_DIR, "agents.json")), { code: "ENOENT" });
  }
});

test("agents:cap of 2: the third is refused with why, and gets in once one ends", (t) => {
  const p = project(t, { maxAgents: 2 });
  assert.deepEqual([p.asks(), p.starts("a"), p.asks(), p.starts("b")], [0, 0, 0, 0]);
  const third = p.tell({ hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: {} });
  assert.equal(third.status, 2);
  assert.match(third.stderr, /2 agents are working, the most this project allows \("maxAgents": 2 in package\.json\)/);
  assert.deepEqual([p.ends("a"), p.asks(), p.starts("c"), p.asks()], [0, 0, 0, 2]);
});

test("agents:cap nine asked for at once, before any has started: exactly two get in", async (t) => {
  const p = project(t, { maxAgents: 2 });
  const answers = await Promise.all(Array.from({ length: 9 }, () => new Promise((r) => {
    const h = spawn(process.execPath, [hook], { cwd: p.dir, env: p.env, stdio: ["pipe", "ignore", "ignore"] }).on("exit", r);
    h.stdin.end(JSON.stringify({ session_id: "s1", hook_event_name: "PreToolUse", tool_name: "Agent", tool_input: {} }));
  })));
  assert.deepEqual(answers.sort(), [0, 0, 2, 2, 2, 2, 2, 2, 2]);
});

test("agents:cap the older name of the tool counts too, and each session has its own", (t) => {
  const p = project(t, { maxAgents: 1 });
  assert.deepEqual([p.asks("s1", "Task"), p.asks("s1"), p.asks("s2")], [0, 2, 0]);
});

test("agents:cap an agent killed without a word is let go when the session's turn ends; one still working is not", (t) => {
  const p = project(t, { maxAgents: 2 });
  p.asks(), p.starts("killed"), p.asks(), p.starts("working");
  assert.equal(p.asks(), 2);
  assert.equal(p.tell({ hook_event_name: "Stop", background_tasks: [{ id: "working", type: "subagent", status: "running" }, { id: "b1", type: "shell", status: "running" }] }).status, 0);
  assert.deepEqual([p.asks(), p.asks()], [0, 2]);
});

test("agents:cap a start that never came (refused by the person) is let go after a minute", (t) => {
  const p = project(t, { maxAgents: 1 });
  assert.deepEqual([p.asks(), p.asks()], [0, 2]);
  const file = path.join(p.env.COFFEE_JOBS_DIR, "agents.json");
  const all = JSON.parse(readFileSync(file, "utf8"));
  const aged = (ms) => writeFileSync(file, JSON.stringify({ ...all, s1: { ...all.s1, asked: [Date.now() - ms] } }));
  aged(55_000);
  assert.equal(p.asks(), 2);
  aged(60_001);
  assert.equal(p.asks(), 0);
});

test("agents:cap a session opened again starts from none; one only compacted keeps its count", (t) => {
  const p = project(t, { maxAgents: 1 });
  p.asks(), p.starts("a");
  p.tell({ hook_event_name: "SessionStart", source: "compact" });
  assert.equal(p.asks(), 2);
  p.tell({ hook_event_name: "SessionStart", source: "resume" });
  assert.equal(p.asks(), 0);
});

test("agents:cap a broken count never blocks the work", (t) => {
  const p = project(t, { maxAgents: 1 });
  p.asks();
  writeFileSync(path.join(p.env.COFFEE_JOBS_DIR, "agents.json"), "{nonsense");
  assert.equal(p.asks(), 0);
});
