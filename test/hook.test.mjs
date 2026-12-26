// The per-edit hook hands a rule break straight back to the agent (exit 2 with
// the lint output) and stays silent on a clean file or a project that hasn't
// opted in.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const hook = path.join(root, "hooks", "check-edit.cjs");

function project(t, { optedIn }) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "coffee-hook-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  mkdirSync(path.join(dir, "node_modules"));
  for (const m of [".bin", "eslint", "typescript-eslint", "typescript", "@typescript-eslint"]) symlinkSync(path.join(root, "node_modules", m), path.join(dir, "node_modules", m));
  symlinkSync(root, path.join(dir, "node_modules", "coffee-shop-cto"));
  writeFileSync(path.join(dir, "eslint.config.mjs"), optedIn
    ? `import coffee from "coffee-shop-cto/lint";\nexport default [...coffee.configs.recommended, { languageOptions: { parserOptions: { projectService: { allowDefaultProject: ["*.ts"] } } } }];\n`
    : `export default [];\n`);
  writeFileSync(path.join(dir, "bad.ts"), "export const start = (): unknown => setInterval(() => undefined, 1000);\n");
  writeFileSync(path.join(dir, "good.ts"), "export const ok = (): number => 1;\n");
  return dir;
}
const edit = (dir, file) => spawnSync(process.execPath, [hook], {
  input: JSON.stringify({ tool_input: { file_path: path.join(dir, file) } }),
  env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: "utf8",
});

test("hook:check-edit blocks an edit that breaks a rule, naming the rule", (t) => {
  const r = edit(project(t, { optedIn: true }), "bad.ts");
  assert.equal(r.status, 2);
  assert.match(r.stderr, /coffee\/no-polling/);
});
test("hook:check-edit lets a clean edit through, and does nothing in a project that hasn't opted in", (t) => {
  assert.equal(edit(project(t, { optedIn: true }), "good.ts").status, 0);
  assert.equal(edit(project(t, { optedIn: false }), "bad.ts").status, 0);
});
