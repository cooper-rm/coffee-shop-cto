// How many agents a session has working, for the project that caps them ("coffeeShop": { "maxAgents": 2 }). Counted from
// what Claude Code tells the hook: asked for, started, ended. Per session; an agent already on is never stopped.
import { readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { behindDoor, DIR } from "./coffee-job.mjs";

const FILE = path.join(DIR, "agents.json");
/** Asked for and not started a minute later: the person said no, or it failed. */
const ASKED_MS = 60_000;
const SESSIONS = 50;

function readAll() {
  try {
    return JSON.parse(readFileSync(FILE, "utf8"));
  } catch {
    return {};
  }
}
/** Changes one session's count in one go: nine asked for at once are nine hooks at once. */
const change = (session, next) =>
  behindDoor(() => {
    const { [session]: mine = { on: [], asked: [] }, ...others } = readAll();
    const { answer, on, asked } = next({ on: mine.on, asked: mine.asked.filter((at) => Date.now() - at < ASKED_MS) });
    writeFileSync(FILE, JSON.stringify(Object.fromEntries([...Object.entries(others), [session, { on, asked }]].slice(-SESSIONS))));
    return answer;
  });

/** One more, unless `max` are on or on their way; how many are when it can't be. */
export const askFor = (session, max) =>
  change(session, ({ on, asked }) => {
    const working = on.length + asked.length;
    return working >= max ? { answer: working, on, asked } : { answer: null, on, asked: [...asked, Date.now()] };
  });
export const started = (session, id) => change(session, ({ on, asked }) => ({ on: [...new Set([...on, id])], asked: asked.slice(1) }));
export const ended = (session, id) => change(session, ({ on, asked }) => ({ on: on.filter((o) => o !== id), asked }));
/** What Claude Code itself says is still on: one killed without a word is let go here. */
export const settle = (session, ids) => change(session, () => ({ on: ids, asked: [] }));
