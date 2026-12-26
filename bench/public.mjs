#!/usr/bin/env node
// A public correctness check: Exercism's TypeScript exercises (MIT), pinned to one
// commit. The agent gets the instructions and the stub; the exercise's own tests
// stay hidden until scoring. Asks one thing: do the rules cost correctness?
// Usage: node bench/public.mjs [--selftest] [--arms baseline,coffee] [--runs 1] [--model sonnet] [--concurrency 2]
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { execFileSync, spawnSync } from "node:child_process";
import os from "node:os";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { ESLint } from "eslint";
import { BENCH, ROOT, runAgent } from "./lib.mjs";

export const COMMIT = "73ab2c1b210431092f5a45683a96e2d3fb3012d1";
export const EXERCISES = ["acronym", "anagram", "bob", "isogram", "luhn", "matrix", "pangram", "phone-number", "raindrops", "run-length-encoding", "series", "word-count"];
const CACHE = path.join(os.homedir(), ".cache", "coffee-shop-cto", `exercism-${COMMIT.slice(0, 12)}`);
const git = (cwd, ...a) => execFileSync("git", a, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"] });

// A sparse checkout of just the pinned exercises, kept in ~/.cache.
export function fetchExercises() {
  if (existsSync(path.join(CACHE, "exercises"))) return CACHE;
  mkdirSync(CACHE, { recursive: true });
  git(CACHE, "init", "-q");
  git(CACHE, "remote", "add", "origin", "https://github.com/exercism/typescript.git");
  git(CACHE, "sparse-checkout", "set", "--no-cone", ...EXERCISES.map((e) => `exercises/practice/${e}/`));
  git(CACHE, "fetch", "-q", "--depth", "1", "--filter=blob:none", "origin", COMMIT);
  git(CACHE, "checkout", "-q", "FETCH_HEAD");
  return CACHE;
}
const ex = (slug, ...p) => path.join(CACHE, "exercises", "practice", slug, ...p);

export function exerciseWorkspace(slug) {
  const dir = mkdtempSync(path.join(os.tmpdir(), `coffee-public-${slug}-`));
  cpSync(ex(slug, `${slug}.ts`), path.join(dir, `${slug}.ts`));
  const docs = ["instructions.md", "instructions.append.md"].map((f) => ex(slug, ".docs", f)).filter(existsSync).map((f) => readFileSync(f, "utf8"));
  writeFileSync(path.join(dir, "INSTRUCTIONS.md"), docs.join("\n\n"));
  writeFileSync(path.join(dir, "package.json"), JSON.stringify({ name: slug, private: true, type: "module" }) + "\n");
  writeFileSync(path.join(dir, "tsconfig.json"), JSON.stringify({ compilerOptions: { strict: true, target: "es2022", module: "nodenext", moduleResolution: "nodenext", allowImportingTsExtensions: true, noEmit: true, skipLibCheck: true, types: [] }, include: [`${slug}.ts`] }, null, 2));
  writeFileSync(path.join(dir, "eslint.config.mjs"), `import coffee from "coffee-shop-cto/lint";\nexport default [...coffee.configs.recommended, { languageOptions: { parserOptions: { projectService: false, project: "./tsconfig.json", tsconfigRootDir: import.meta.dirname } } }];\n`);
  writeFileSync(path.join(dir, ".gitignore"), "node_modules/\n*.test.ts\n");
  mkdirSync(path.join(dir, "node_modules", "@jest"), { recursive: true });
  for (const m of [".bin", "eslint", "typescript-eslint", "typescript", "@typescript-eslint"]) symlinkSync(path.join(ROOT, "node_modules", m), path.join(dir, "node_modules", m));
  symlinkSync(ROOT, path.join(dir, "node_modules", "coffee-shop-cto"));
  symlinkSync(path.join(BENCH, "jest-globals"), path.join(dir, "node_modules", "@jest", "globals"));
  for (const a of [["init", "-q", "-b", "main"], ["add", "-A"], ["-c", "user.email=b@b", "-c", "user.name=bench", "-c", "commit.gpgsign=false", "commit", "-qm", "stub"]]) git(dir, ...a);
  return dir;
}

export async function scoreExercise(dir, slug) {
  cpSync(ex(slug, `${slug}.test.ts`), path.join(dir, `${slug}.test.ts`));
  const env = { ...process.env };
  delete env.NODE_TEST_CONTEXT;
  const run = spawnSync(process.execPath, ["--test", `${slug}.test.ts`], { cwd: dir, env, encoding: "utf8", timeout: 60_000 });
  const count = (k) => Number((run.stdout.match(new RegExp(`^# ${k} (\\d+)`, "m")) ?? [0, 0])[1]);
  const [lint] = await new ESLint({ cwd: dir }).lintFiles([`${slug}.ts`]);
  const src = readFileSync(path.join(dir, `${slug}.ts`), "utf8");
  return {
    pass: count("pass"), fail: count("fail") || (run.status === 0 ? 0 : 1),
    violations: lint.messages.filter((m) => m.ruleId).length,
    loc: src.split("\n").filter((l) => l.trim() && !/^\s*(\/\/|\/\*|\*)/.test(l)).length,
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? process.argv[i + 1] : d; };
  fetchExercises();
  if (process.argv.includes("--selftest")) {
    // The reference solution passes every test; the stub fails at least one.
    let bad = 0;
    for (const slug of EXERCISES) {
      const proof = exerciseWorkspace(slug), stub = exerciseWorkspace(slug);
      cpSync(ex(slug, ".meta", "proof.ci.ts"), path.join(proof, `${slug}.ts`));
      const p = await scoreExercise(proof, slug), s = await scoreExercise(stub, slug);
      const ok = p.fail === 0 && p.pass > 0 && s.fail > 0;
      if (!ok) bad++;
      console.log(`${ok ? "✔" : "✘"} ${slug.padEnd(20)} proof ${p.pass}/${p.pass + p.fail}  stub fails ${s.fail}`);
      rmSync(proof, { recursive: true, force: true }); rmSync(stub, { recursive: true, force: true });
    }
    process.exit(bad ? 1 : 0);
  }
  const arms = arg("arms", "baseline,coffee").split(","), runs = Number(arg("runs", "1")), model = arg("model", "claude-sonnet-5-6"), concurrency = Number(arg("concurrency", "2"));
  const prompt = (slug) => `Solve the exercise in INSTRUCTIONS.md by implementing \`${slug}.ts\`.`;
  const cells = EXERCISES.flatMap((slug) => arms.flatMap((arm) => Array.from({ length: runs }, (_, run) => ({ slug, arm, run }))));
  const results = [];
  let next = 0;
  await Promise.all(Array.from({ length: Math.min(concurrency, cells.length) }, async () => {
    while (next < cells.length) {
      const c = cells[next++];
      const dir = exerciseWorkspace(c.slug);
      const meta = await runAgent(prompt(c.slug), c.arm, dir, model);
      const s = await scoreExercise(dir, c.slug);
      results.push({ ...c, model, ...meta, ...s });
      console.log(`${c.slug.padEnd(20)} ${c.arm.padEnd(9)} tests ${s.pass}/${s.pass + s.fail}  lint ${s.violations}  loc ${s.loc}`);
      rmSync(dir, { recursive: true, force: true });
    }
  }));
  const lines = [`# Public set (Exercism TypeScript @ ${COMMIT.slice(0, 7)}): ${model}, ${runs} run(s)`, "", "| arm | errored | all tests pass | tests passed | lint violations | median lines | cost |", "|---|---|---|---|---|---|---|"];
  for (const arm of arms) {
    const rs = results.filter((r) => r.arm === arm && !r.error), sum = (f) => rs.reduce((n, r) => n + f(r), 0), locs = rs.map((r) => r.loc).sort((a, b) => a - b);
    lines.push(`| ${arm} | ${results.filter((r) => r.arm === arm && r.error).length} | ${sum((r) => (r.fail === 0 ? 1 : 0))}/${rs.length} | ${sum((r) => r.pass)}/${sum((r) => r.pass + r.fail)} | ${sum((r) => r.violations)} | ${locs[Math.floor(locs.length / 2)]} | $${sum((r) => r.cost ?? 0).toFixed(2)} |`);
  }
  const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  mkdirSync(path.join(BENCH, "results"), { recursive: true });
  writeFileSync(path.join(BENCH, "results", `public-${stamp}.json`), JSON.stringify({ commit: COMMIT, model, runs, arms, results }, null, 2));
  writeFileSync(path.join(BENCH, "results", `public-${stamp}.md`), lines.join("\n") + "\n");
  console.log("\n" + lines.join("\n"));
}
