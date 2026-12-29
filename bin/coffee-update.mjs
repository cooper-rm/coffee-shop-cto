#!/usr/bin/env node
// Is there a newer Coffee Shop CTO? Asks GitHub for the version on main; nothing about you is sent, nothing is updated.
//   coffee-update   asks now, and says either way. coffee-job asks by itself every 10th job, and speaks only when behind.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isMain } from "../checks/git.mjs";

const URL_MAIN = process.env.COFFEE_UPDATE_URL || "https://raw.githubusercontent.com/cooper-rm/coffee-shop-cto/main/package.json";
const TIMEOUT_MS = 3000;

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

/** What is older than `now`, and how to get it: this plugin (unless the project's own copy is what runs) and the project's checks. Null: nothing. */
export function behind(now) {
  const own = import.meta.url.includes("/node_modules/coffee-shop-cto/");
  const plugin = !own && installed(fileURLToPath(new URL("../package.json", import.meta.url)));
  const project = installed(path.join(process.cwd(), "node_modules", "coffee-shop-cto", "package.json"));
  const old = [
    plugin && newer(now, plugin) && [`this plugin is ${plugin}`, "claude plugin marketplace update coffee-shop-cto && claude plugin update coffee-shop-cto@coffee-shop-cto (then a new session)"],
    project && newer(now, project) && [`this project's checks are ${project}`, "npm install -D github:cooper-rm/coffee-shop-cto (in a pull request)"],
  ].filter(Boolean);
  return old.length ? `Coffee Shop CTO ${now} is out: ${old.map(([what]) => what).join(", ")}. Ask the human before updating.\n${old.map(([, how]) => `  ${how}`).join("\n")}` : null;
}

if (isMain(import.meta.url)) {
  const now = await latest();
  console.log(now ? (behind(now) ?? `Coffee Shop CTO ${now} is the latest.`) : "Coffee Shop CTO: GitHub could not be reached, so whether there is a newer version is unknown.");
  process.exitCode = now ? 0 : 1;
}
