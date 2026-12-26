#!/usr/bin/env node
// Writes every agent tool's rule file in this repo from the one source.
// test/hosts.test.mjs fails when any of them is out of step.
import { mkdirSync, writeFileSync } from "node:fs";
import path from "node:path";
import { HOSTS, ROOT, render } from "./hosts.mjs";

for (const h of HOSTS) {
  const out = path.join(ROOT, h.file);
  mkdirSync(path.dirname(out), { recursive: true });
  writeFileSync(out, render(h));
  console.log(`wrote ${h.file} (${h.tool})`);
}
