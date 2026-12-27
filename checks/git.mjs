// Small shared helpers for the check scripts.
import { execFileSync } from "node:child_process";
import { realpathSync } from "node:fs";
import { fileURLToPath } from "node:url";

export const git = (cwd, ...args) => execFileSync("git", args, { cwd, encoding: "utf8" });
export const atBase = (cwd, base, file) => { try { return git(cwd, "show", `${base}:${file}`); } catch { return null; } };
export const TEST_FILE = /\.(test|spec)\.[cm]?[jt]sx?$/;
// The real path: installed, a check is started through its link in node_modules/.bin.
export const isMain = (url) => !!process.argv[1] && fileURLToPath(url) === realpathSync(process.argv[1]);
// Prints problems and exits 1 when there are any.
export function finish(name, problems) {
  for (const p of problems) console.error(`✘ ${name}: ${p}`);
  if (problems.length === 0) console.log(`✔ ${name}`);
  process.exit(problems.length ? 1 : 0);
}
