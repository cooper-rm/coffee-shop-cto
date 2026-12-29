---
name: cto-help
description: >
  Quick card for Coffee Shop CTO: the ten rules in one line each, the commands,
  how the checks run, how to install in other tools. Use when the user says
  "cto help", "/cto-help", "what are the 10", "what commands does coffee shop
  have". One-shot display.
---

Print this card, nothing else:

**The Coffee Shop 10** (always on, every session and sub-agent)
1 Least code that works · 2 Simple, small, scoped · 3 Everything bounded · 4 Check at every edge · 5 Entities and relationships · 6 Access and writes one way, on the server · 7 Click ≤ 100 ms · 8 Save ≤ 50 ms, redraw only what changed · 9 Timed, tested, zero warnings · 10 One way, one home

**Commands**
`/cto-start` pull, read the handoff, check claims · `/cto-spec` entities and acceptance before code · `/cto-tests` blind tests from the spec · `/cto-ship` push, PR and handoff true · `/cto-merge` the merge gate · `/cto-review` the diff against the 10 (code checks first) · `/cto-audit` the whole repo, ranked · `/cto-debt` every `cto:` corner cut · `/cto-rules` contradictions and stale rules · `/cto-watch` is the job watchdog working, restart it · `/cto-help` this card

**Checks** (in projects using `coffee-shop-cto/lint`): every edit is linted by a hook · fast checks before push · everything before merge (`coffee-red-first`, `coffee-tests-guard`, `coffee-new-deps`, `coffee-dupes`, `coffee-allowlist-shrinks`, `coffee-timing-budget`)

**Up to date?** `npx coffee-update` (`coffee-job` does it every 10th job)

**Other tools:** `npx coffee-init` writes the rules for Cursor, Windsurf, Cline, Kiro, Copilot, Codex / AGENTS.md and Gemini into the current project.
