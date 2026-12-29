#!/usr/bin/env node
// Keeps Coffee Shop CTO up to date (Morgan, 2026-12-28: it updates by itself). Asks GitHub for the version on main, sending
// nothing about you; a newer one is installed over this machine's Claude Code plugin.
//   coffee-update   now, and says either way. coffee-job does it every 10th job, and speaks only when something was older.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import path from "node:path";
import { isMain } from "../checks/git.mjs";

const URL_MAIN = process.env.COFFEE_UPDATE_URL || "https://raw.githubusercontent.com/cooper-rm/coffee-shop-cto/main/package.json";
const TIMEOUT_MS = 3000;
const CLAUDE_MS = 60_000;
const NAME = "coffee-shop-cto";
const ID = `${NAME}@${NAME}`;

const versionIn = (p) => (typeof p?.version === "string" && /^\d+\.\d+\.\d+$/.test(p.version) ? p.version : null);
const installed = (file) => { try { return versionIn(JSON.parse(readFileSync(file, "utf8"))); } catch { return null; } };

export function newer(a, b) {
  const [x, y] = [a, b].map((v) => v.split(".").map(Number));
  const at = x.findIndex((n, i) => n !== y[i]);
  return at >= 0 && x[at] > y[at];
}

/** The latest version, or null when nobody answers. */
export const latest = () =>
  fetch(URL_MAIN, { signal: AbortSignal.timeout(TIMEOUT_MS) }).then((r) => (r.ok ? r.json() : null)).then(versionIn).catch(() => null);

const claude = (...args) => spawnSync("claude", ["plugin", ...args], { encoding: "utf8", timeout: CLAUDE_MS });
/** The plugin's copies this machine uses here: yours, and this project's. No Claude Code: none. */
function copies() {
  try {
    return JSON.parse(claude("list", "--json").stdout).filter((p) => p.id === ID && versionIn(p) && (!p.projectPath || p.projectPath === process.cwd()));
  } catch {
    return [];
  }
}

/** Brings the plugin's copies to `now`, and says what was done or is left to do; null when nothing is older. */
export function update(now) {
  const said = [];
  const old = copies().filter((p) => newer(now, p.version));
  if (old.length) {
    claude("marketplace", "update", NAME);
    for (const p of old) claude("update", ID, "--scope", p.scope);
    const left = copies().filter((p) => newer(now, p.version));
    const were = (list) => [...new Set(list.map((p) => p.version))].join(", ");
    said.push(left.length ? `Coffee Shop CTO ${now} is out and could not update itself (still ${were(left)}). Run: claude plugin marketplace update ${NAME} && claude plugin update ${ID}` : `Coffee Shop CTO updated itself to ${now} (was ${were(old)}). New sessions use it.`);
  }
  // Pinned in the project's own package.json, for everyone on it: a change to review, not one to make under a running job.
  const project = installed(path.join(process.cwd(), "node_modules", NAME, "package.json"));
  if (project && newer(now, project)) said.push(`This project's Coffee Shop checks are ${project}, ${now} is out. Move them in your next pull request: npm install -D github:cooper-rm/${NAME}`);
  return said.join("\n") || null;
}

if (isMain(import.meta.url)) {
  const now = await latest();
  console.log(now ? (update(now) ?? `Coffee Shop CTO ${now} is the latest.`) : "Coffee Shop CTO: GitHub could not be reached, so whether there is a newer version is unknown.");
  process.exitCode = now ? 0 : 1;
}
