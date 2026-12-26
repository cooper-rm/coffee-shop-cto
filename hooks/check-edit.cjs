#!/usr/bin/env node
// After an agent edits a file, run the project's own lint on that file and hand
// any failure straight back to the agent (exit 2 = shown to Claude), so a rule
// break is caught seconds after it's written. Only in projects that use the
// Coffee Shop lint rules (their eslint config mentions coffee-shop-cto).
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

let input = "";
process.stdin.on("data", (d) => (input += d));
process.stdin.on("end", () => {
  try {
    const edited = JSON.parse(input).tool_input?.file_path;
    if (!edited || !/\.[cm]?[jt]sx?$/.test(edited) || !fs.existsSync(edited)) return;
    // Real paths: a symlinked folder would otherwise look "outside the project" to ESLint.
    const root = fs.realpathSync(process.env.CLAUDE_PROJECT_DIR || process.cwd());
    const file = fs.realpathSync(edited);
    if (!file.startsWith(root + path.sep)) return;
    const config = ["eslint.config.mjs", "eslint.config.js", "eslint.config.cjs", "eslint.config.ts"]
      .map((f) => path.join(root, f)).find((f) => fs.existsSync(f));
    const eslint = path.join(root, "node_modules", ".bin", "eslint");
    if (!config || !fs.existsSync(eslint) || !fs.readFileSync(config, "utf8").includes("coffee-shop-cto")) return;
    const run = spawnSync(eslint, ["--max-warnings", "0", file], { cwd: root, encoding: "utf8", timeout: 80_000 });
    if (run.status === 1) {
      process.stderr.write(`Coffee Shop 10 lint failed on ${path.relative(root, file)}: fix before moving on.\n${run.stdout.trim()}\n`);
      process.exit(2);
    }
  } catch (e) {
    // A broken hook never blocks an edit.
  }
});
