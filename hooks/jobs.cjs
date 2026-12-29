#!/usr/bin/env node
// Keeps heavy commands watched, in projects that ask for it ("coffeeShop": { "heavy": [...] } in package.json):
//   before a command   a heavy one not started through coffee-job is refused, with the line to run instead; so is a
//                      wait on `pgrep -f`, which finds its own command line and never ends
//   session start, and before the agent stops   a job that failed and nobody looked at, or that lost its watchdog, is said
const fs = require("fs");
const path = require("path");
const { pathToFileURL } = require("url");

const job = path.join(__dirname, "..", "bin", "coffee-job.mjs");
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
  return found ? `Heavy command: run it watched, in the background, so a crash or a hang is seen at once:\nnode "${job}" run <name> [--minutes N] -- ${found}` : null;
}

async function news() {
  const { current, markSeen, unseen, within } = await import(pathToFileURL(job).href);
  const said = unseen(root).map((j) => `${j.name} failed: ${j.why}. Log: ${j.log}`);
  if (said.length) markSeen(root);
  const now = current();
  if (now && !now.watched && within(now.cwd, root)) said.push(`${now.name} is running with no watchdog. Run in the background: node "${job}" watch`);
  return said.join("\n");
}

async function main(input) {
  const heavy = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).coffeeShop?.heavy;
  if (!Array.isArray(heavy)) return;
  const event = JSON.parse(input);
  if (event.hook_event_name === "PreToolUse") {
    const why = refusal(event.tool_input?.command ?? "", heavy);
    if (why) return refuse(why);
  } else {
    // Told once already in this stop: never hold the agent twice.
    if (event.stop_hook_active) return;
    const said = await news();
    if (said && event.hook_event_name === "Stop") return refuse(`Before you stop, a job needs you:\n${said}`);
    if (said) process.stdout.write(`Jobs that need you:\n${said}\n`);
  }
}
const refuse = (words) => (process.stderr.write(`${words}\n`), (process.exitCode = 2));

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => void main(input).catch(() => { /* A broken hook never blocks the work. */ }));
