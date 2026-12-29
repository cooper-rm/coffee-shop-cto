#!/usr/bin/env node
// Keeps heavy commands watched, in projects that ask for it ("coffeeShop": { "heavy": [...] } in package.json):
//   before a command   a heavy one not started through coffee-job is refused, with the line to run instead; so is a
//                      wait on `pgrep -f`, which finds its own command line and never ends
//   before an agent    more at once than the project allows ("maxAgents": 2 beside "heavy"; off unless set) is refused
//   session start, and before the agent stops   a job that failed and nobody looked at, or that lost its watchdog, is said
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const job = path.join(__dirname, "..", "bin", "coffee-job.mjs");
const cap = path.join(__dirname, "..", "bin", "agent-cap.mjs");
const root = process.env.CLAUDE_PROJECT_DIR || process.cwd();

/** The commands in a line, each without its variables and the words that only start it. What is quoted is one word, never a command. */
function commands(line) {
  const kept = [];
  const plain = line.replace(/<<-?\s*(['"]?)(\w+)\1[\s\S]*?\n\s*\2(?=\s|$)/g, "").replace(/"(?:\\.|[^"\\])*"|'[^']*'/g, (q) => `\0${kept.push(q) - 1}\0`);
  return plain
    .split(/&&|\|\||[;|&\n()]/)
    .map((c) => c.trim().replace(/^((\w+=\S*|then|do|else|if|while|until|!|\{|nohup|time|exec|caffeinate( -\w+)*|npx( -\S+)*)\s+)*/, "").replace(/^\S*node_modules\/\.bin\//, ""))
    .map((c) => c.replace(/\0(\d+)\0/g, (_, i) => kept[i]));
}

function refusal(line, heavy) {
  if (/\b(until|while)\b[^;\n]*\bpgrep\s+-\w*f/.test(line))
    return "This wait never ends: `pgrep -f` finds the waiting command itself. Start the job in the background with coffee-job; you are told when it ends.";
  const found = commands(line).find((c) => heavy.some((h) => c === h || c.startsWith(`${h} `)));
  return found ? `Heavy command: run it watched, in the background, so a crash or a hang is seen at once:\nnode "${job}" run <name> [--minutes N] -- ${found}\nA short, light one (10 minutes, 3 GB at most): add --small before the --, and it needn't wait for a big one while there is memory.` : null;
}

async function news() {
  const { markSeen, running, unseen, within } = await import(pathToFileURL(job).href);
  const said = unseen(root).map((j) => `${j.name} failed: ${j.why}. Log: ${j.log}`);
  for (const now of running()) if (!now.watched && within(now.cwd, root)) said.push(`${now.name} is running with no watchdog. Run in the background: node "${job}" watch`);
  return { said: said.join("\n"), heard: () => markSeen(root) };
}

/** Keeps count of the session's agents; why one more can't start now, or null. */
async function agents(event, max) {
  const { askFor, ended, settle, started } = await import(pathToFileURL(cap).href);
  const session = String(event.session_id);
  switch (event.hook_event_name) {
    case "PreToolUse": {
      // The built-in page reader: a plugin is told neither its start nor its end.
      const counts = AGENT.has(event.tool_name) && event.tool_input?.subagent_type !== "web-fetch";
      const working = counts ? askFor(session, max, event.transcript_path) : null;
      return working && `${working} ${working === 1 ? "agent is" : "agents are"} working, the most this project allows ("maxAgents": ${max} in package.json). Start this one when one ends, or do it yourself.`;
    }
    case "SubagentStart": return started(session, event.agent_id), null;
    case "SubagentStop": return ended(session, event.agent_id), null;
    // The turn ended: Claude Code names what is still on. A new or reopened session has none; a compacted one keeps its own.
    case "Stop": return Array.isArray(event.background_tasks) && settle(session, event.background_tasks.filter((t) => t.type === "subagent").map((t) => t.id)), null;
    case "SessionStart": return event.source !== "compact" && settle(session, []), null;
  }
  return null;
}
const AGENT = new Set(["Agent", "Task"]);

async function main(input) {
  const { heavy, maxAgents } = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).coffeeShop ?? {};
  const event = JSON.parse(input);
  const full = Number.isInteger(maxAgents) && maxAgents > 0 ? await agents(event, maxAgents) : null;
  if (full) return refuse(full);
  if (!Array.isArray(heavy) || AGENT.has(event.tool_name) || event.hook_event_name.startsWith("Subagent")) return;
  if (event.hook_event_name === "PreToolUse") {
    const why = refusal(event.tool_input?.command ?? "", heavy);
    if (why) return refuse(why);
  } else {
    // Told once already in this stop: never hold the agent twice.
    if (event.stop_hook_active) return;
    const { said, heard } = await news();
    if (!said) return;
    if (event.hook_event_name === "Stop") refuse(`Before you stop, a job needs you:\n${said}`);
    else process.stdout.write(`Jobs that need you:\n${said}\n`);
    // Said first, noted after: cut off in between, it is said again rather than never.
    heard();
  }
}
const refuse = (words) => (process.stderr.write(`${words}\n`), (process.exitCode = 2));

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => void main(input).catch(() => { /* A broken hook never blocks the work. */ }));
