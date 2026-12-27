// Every check is held to a planted violation: each file in fixtures/violations
// must trip exactly the rules its first line names, and each file in
// fixtures/clean must trip nothing. Weaken or disable a check and this goes red.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { ESLint } from "eslint";
import plugin from "../lint/index.js";

const root = fileURLToPath(new URL("..", import.meta.url));
const fixtures = path.join(root, "fixtures");
const rules = JSON.parse(readFileSync(path.join(root, "rules.json"), "utf8"));
const eslint = new ESLint({
  cwd: root,
  overrideConfigFile: true,
  overrideConfig: [
    ...plugin.configs.recommended,
    { languageOptions: { parserOptions: { projectService: false, project: path.join(fixtures, "tsconfig.json"), tsconfigRootDir: fixtures } } },
  ],
});

const files = readdirSync(fixtures, { recursive: true })
  .filter((f) => /\.(ts|tsx)$/.test(f))
  .map((f) => path.join(fixtures, f))
  .sort();
const expected = (file) => {
  const ids = readFileSync(file, "utf8").split("\n")[0].replace(/^\/\/ expect:\s*/, "").trim();
  return ids === "nothing" ? [] : ids.split(/,\s*/).sort();
};

for (const file of files) {
  const want = expected(file);
  test(`${path.relative(fixtures, file)} trips ${want.join(", ") || "nothing"}`, async () => {
    const [result] = await eslint.lintFiles([file]);
    const got = [...new Set(result.messages.map((m) => m.ruleId ?? `fatal: ${m.message}`))].sort();
    assert.deepEqual(got, want);
  });
}

test("meta:every-rule-checked: rules 1–10 each name a check, and every check is planted and switched on", () => {
  assert.deepEqual(Object.keys(rules).map(Number).sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
  const planted = new Set(files.flatMap(expected));
  const enabled = Object.entries(plugin.configs.recommended[0].rules).filter(([, v]) => ![v].flat()[0].toString().match(/^(off|0)$/)).map(([k]) => k);
  const scriptTests = readFileSync(path.join(root, "test", "scripts.test.mjs"), "utf8");
  const listed = new Set();
  for (const [n, r] of Object.entries(rules)) {
    assert.ok(r.checks.length > 0, `rule ${n} has no check`);
    for (const id of r.checks) {
      listed.add(id);
      if (id.startsWith("script:")) {
        const name = id.slice(7);
        assert.ok(existsSync(path.join(root, "checks", `${name}.mjs`)), `${id}: checks/${name}.mjs missing`);
        assert.ok(scriptTests.includes(`"${id} `), `${id}: no test in test/scripts.test.mjs`);
      } else if (!id.startsWith("meta:")) {
        assert.ok(planted.has(id), `${id} (rule ${n}) has no planted violation`);
        assert.ok(enabled.includes(id), `${id} (rule ${n}) is not switched on`);
      }
    }
  }
  for (const id of enabled) assert.ok(listed.has(id), `${id} is on but not listed under any rule`);
  for (const name of Object.keys(plugin.rules)) assert.ok(enabled.includes(`coffee/${name}`), `coffee/${name} exists but is off`);
});

test("a project's settings loosen only what they name: awaited access calls, and paths until reads are tagged", async () => {
  const lint = async (rule, options, file, code) => {
    const one = new ESLint({ cwd: root, overrideConfigFile: true, overrideConfig: [{ files: ["**/*.js"], plugins: { coffee: plugin }, rules: { [rule]: ["error", options] } }] });
    return (await one.lintText(code, { filePath: path.join(root, file) }))[0].messages.map((m) => m.line);
  };
  const page = "export default async function Page() {\n  await getViewer();\n  await listBids();\n}";
  assert.deepEqual(await lint("coffee/no-async-page", {}, "page.js", page), [2, 3]);
  assert.deepEqual(await lint("coffee/no-async-page", { allow: ["getViewer"] }, "page.js", page), [3]);
  const save = "revalidatePath('/bids');\nrouter.refresh();";
  assert.deepEqual(await lint("coffee/no-route-refresh", {}, "save.js", save), [1, 2]);
  assert.deepEqual(await lint("coffee/no-route-refresh", { paths: true }, "save.js", save), [2]);
});
