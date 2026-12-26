// One source (skills/coffee-shop-cto/SKILL.md), one file per agent tool. Each
// entry is the path that tool reads in a project and the header it needs.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const ROOT = fileURLToPath(new URL("..", import.meta.url));
const NOTE = "<!-- Generated from skills/coffee-shop-cto/SKILL.md by `npm run build:rules`: edit that file, not this one. -->";
const description = "The Coffee Shop 10: least code, simple and bounded, checked edges, entities and relationships, server-side access and writes, 100 ms clicks, 50 ms saves, timed and tested, one way.";

export const body = () =>
  readFileSync(path.join(ROOT, "skills", "coffee-shop-cto", "SKILL.md"), "utf8").replace(/^---[\s\S]*?---\s*/, "").trim() + "\n";

// `shared` files are often a project's own (AGENTS.md, Copilot's): coffee-init
// writes the rules between markers there instead of replacing the file.
export const HOSTS = [
  { tool: "Codex, OpenCode, Jules, Amp and other AGENTS.md readers", file: "AGENTS.md", shared: true, head: "" },
  { tool: "Gemini CLI", file: "GEMINI.md", shared: true, head: "" },
  { tool: "GitHub Copilot", file: ".github/copilot-instructions.md", shared: true, head: "" },
  { tool: "Cursor", file: ".cursor/rules/coffee-shop-cto.mdc", head: `---\ndescription: ${description}\nglobs:\nalwaysApply: true\n---\n\n` },
  { tool: "Windsurf", file: ".windsurf/rules/coffee-shop-cto.md", head: "---\ntrigger: always_on\n---\n\n" },
  { tool: "Cline", file: ".clinerules/coffee-shop-cto.md", head: "" },
  { tool: "Kiro", file: ".kiro/steering/coffee-shop-cto.md", head: "---\ntitle: The Coffee Shop 10\ninclusion: always\n---\n\n" },
];

export const render = (host) => `${host.head}${NOTE}\n\n${body()}`;
export const START = "<!-- coffee-shop-cto:start -->";
export const END = "<!-- coffee-shop-cto:end -->";
