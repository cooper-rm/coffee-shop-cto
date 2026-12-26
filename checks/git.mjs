// Small shared helpers for the check scripts.
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

export const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
export const atBase = (cwd, base, file) => { try { return git(cwd, "show", `${base}:${file}`); } catch { return null; } };
export const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
export const isMain = (url) => process.argv[1] && url === pathToFileURL(process.argv[1]).href;
// Prints problems and exits 1 when there are any.
export function finish(name, problems) {
  for (const p of problems) console.error(`✘ ${name}: ${p}`);
  if (problems.length === 0) console.log(`✔ ${name}`);
  process.exit(problems.length ? 1 : 0);
}
