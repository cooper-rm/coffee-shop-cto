// Every agent tool gets the same ten rules: the committed files match the one
// source, and coffee-init writes them into a project without clobbering it.
import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { HOSTS, ROOT, render, START, END } from "../scripts/hosts.mjs";
import { init } from "../bin/coffee-init.mjs";

const RULES = ["**1. Least code that works.**", "**2. Simple, small and scoped.**", "**3. Everything is bounded.**", "**4. Check at every edge.**",
  "**5. The data model is entities and relationships.**", "**6. Access and writes go one way, on the server.**", "**7. A click shows the next screen in ≤ 100 ms.**",
  "**8. A save shows in ≤ 50 ms and redraws only what it touched.**", "**9. Timed, tested, zero warnings, or not done.**", "**10. One way, one home.**"];

for (const h of HOSTS) {
  test(`${h.file} (${h.tool}) matches the source and carries all ten rules`, () => {
    const file = readFileSync(path.join(ROOT, h.file), "utf8");
    assert.equal(file, render(h), "out of step: run npm run build:rules");
    for (const r of RULES) assert.ok(file.includes(r), `missing ${r}`);
  });
}

test("coffee-init writes every tool's file, keeps a project's own AGENTS.md, and updates in place when run again", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "coffee-init-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  writeFileSync(path.join(dir, "AGENTS.md"), "# Our project\n\nOur own rule.\n");
  assert.deepEqual(init(dir).sort(), HOSTS.map((h) => h.file).sort());
  const once = readFileSync(path.join(dir, "AGENTS.md"), "utf8");
  assert.ok(once.startsWith("# Our project\n\nOur own rule.\n\n" + START));
  assert.ok(once.trimEnd().endsWith(END));
  init(dir);
  assert.equal(readFileSync(path.join(dir, "AGENTS.md"), "utf8"), once, "a second run changes nothing");
  assert.equal(readFileSync(path.join(dir, ".cursor/rules/coffee-shop-cto.mdc"), "utf8"), render(HOSTS.find((h) => h.file.startsWith(".cursor"))));
});

test("coffee-init --only writes just the named tools", (t) => {
  const dir = mkdtempSync(path.join(os.tmpdir(), "coffee-init-"));
  t.after(() => rmSync(dir, { recursive: true, force: true }));
  assert.deepEqual(init(dir, ["cursor", "kiro"]).sort(), [".cursor/rules/coffee-shop-cto.mdc", ".kiro/steering/coffee-shop-cto.md"]);
});

test("the session and sub-agent hook injects all ten rules", async () => {
  const { spawnSync } = await import("node:child_process");
  for (const event of ["SessionStart", "SubagentStart"]) {
    const r = spawnSync(process.execPath, [path.join(ROOT, "hooks", "inject.cjs"), event], { encoding: "utf8" });
    const out = JSON.parse(r.stdout).hookSpecificOutput;
    assert.equal(out.hookEventName, event);
    for (const rule of RULES) assert.ok(out.additionalContext.includes(rule), `${event} missing ${rule}`);
  }
});

test("Claude Code and Codex manifests carry the same version as package.json", () => {
  const v = (f) => JSON.parse(readFileSync(path.join(ROOT, f), "utf8")).version;
  assert.equal(v(".claude-plugin/plugin.json"), v("package.json"));
  assert.equal(v(".codex-plugin/plugin.json"), v("package.json"));
});

test("every command is on the help card and in the README, and the core carries the map and how we ship", async () => {
  const { readdirSync } = await import("node:fs");
  const card = readFileSync(path.join(ROOT, "skills/cto-help/SKILL.md"), "utf8");
  const readme = readFileSync(path.join(ROOT, "README.md"), "utf8");
  const commands = readdirSync(path.join(ROOT, "skills")).filter((d) => d.startsWith("cto-"));
  assert.ok(commands.length >= 10, `only ${commands.length} commands found`);
  for (const c of commands) {
    assert.ok(card.includes("`/" + c + "`"), `help card missing /${c}`);
    assert.ok(readme.includes("| `/" + c + "` |"), `README missing /${c}`);
  }
  const core = readFileSync(path.join(ROOT, "skills/coffee-shop-cto/SKILL.md"), "utf8");
  for (const s of ["**The project map.**", "**How we ship.**"]) assert.ok(core.includes(s), `core missing ${s}`);
});
