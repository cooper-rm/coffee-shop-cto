// How many agents a session has working, for the project that caps them ("coffeeShop": { "maxAgents": 2 }). Counted from
// what Claude Code tells the hook: asked for, started, ended. Per session; an agent already on is never stopped, and a
// count that can't be sure lets one through rather than hold the work up.
import { readFileSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { behindDoor, DIR, HOOK_WAIT_MS } from "./coffee-job.mjs";

const FILE = path.join(DIR, "agents.json");
/** Asked for and not started a minute later: the person said no, or it failed. */
const ASKED_MS = 60_000;
/** Started and nothing written for this long: killed without a word. A command an agent waits on has 10 minutes. */
const QUIET_MS = 15 * 60_000;
const SESSIONS = 50;

function readAll() {
  try {
    const all = JSON.parse(readFileSync(FILE, "utf8"));
    return Object.fromEntries(Object.entries(all).filter(([, s]) => Array.isArray(s?.on) && s.on.every((o) => typeof o?.id === "string" && Number.isFinite(o.at)) && Array.isArray(s.asked) && s.asked.every(Number.isFinite)));
  } catch {
    return {};
  }
}
/** An agent writes its own transcript beside the session's. */
function quiet(transcript, { id, at }) {
  const wrote = transcript ? statSync(path.join(transcript.replace(/\.jsonl$/, ""), "subagents", `agent-${id}.jsonl`), { throwIfNoEntry: false })?.mtimeMs : null;
  return Date.now() - Math.max(at, wrote ?? 0) > QUIET_MS;
}
/** Changes one session's count in one go: nine asked for at once are nine hooks at once. */
const change = (session, next) =>
  behindDoor(() => {
    const { [session]: mine = { on: [], asked: [] }, ...others } = readAll();
    const { answer, on, asked } = next({ on: mine.on, asked: mine.asked.filter((at) => Date.now() - at < ASKED_MS) });
    writeFileSync(FILE, JSON.stringify(Object.fromEntries([...Object.entries(others), [session, { on, asked }]].slice(-SESSIONS))));
    return answer;
  }, HOOK_WAIT_MS);

/** One more, unless `max` are on or on their way; how many are when it can't be. */
export const askFor = (session, max, transcript) =>
  change(session, (had) => {
    const on = had.on.filter((o) => !quiet(transcript, o));
    const working = on.length + had.asked.length;
    return working >= max ? { answer: working, on, asked: had.asked } : { answer: null, on, asked: [...had.asked, Date.now()] };
  });
const now = (id) => ({ id, at: Date.now() });
export const started = (session, id) => change(session, ({ on, asked }) => ({ on: [...on.filter((o) => o.id !== id), now(id)], asked: asked.slice(1) }));
export const ended = (session, id) => change(session, ({ on, asked }) => ({ on: on.filter((o) => o.id !== id), asked }));
/** What Claude Code itself says is still on: one killed without a word is let go here. */
export const settle = (session, ids) => change(session, () => ({ on: ids.map(now), asked: [] }));
