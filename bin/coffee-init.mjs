#!/usr/bin/env node
// Puts the Coffee Shop 10 into the current project for every agent tool:
// its own files are written whole; shared files (AGENTS.md, GEMINI.md,
// Copilot's) get the rules between markers, the rest of the file untouched.
// Run again to update. Usage: npx coffee-init [--only cursor,windsurf,...]
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { END, HOSTS, START, body, render } from "../scripts/hosts.mjs";

export function init(dir, only) {
  const written = [];
  for (const h of HOSTS) {
    if (only && !only.some((o) => h.file.toLowerCase().includes(o) || h.tool.toLowerCase().includes(o))) continue;
    const out = path.join(dir, h.file);
    mkdirSync(path.dirname(out), { recursive: true });
    if (!h.shared) writeFileSync(out, render(h));
    else {
      const block = `${START}\n${body()}${END}\n`;
      const was = existsSync(out) ? readFileSync(out, "utf8") : "";
      const at = was.indexOf(START), to = was.indexOf(END);
      writeFileSync(out, at >= 0 && to > at ? was.slice(0, at) + block + was.slice(to + END.length + 1) : (was ? was.replace(/\n*$/, "\n\n") : "") + block);
    }
    written.push(h.file);
  }
  return written;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const i = process.argv.indexOf("--only");
  const only = i > 0 ? process.argv[i + 1].toLowerCase().split(",") : null;
  for (const f of init(process.cwd(), only)) console.log(`✔ ${f}`);
}
