---
name: cto-rules
description: >
  Check a project's rules for contradictions, duplicates, stale entries and rules
  with no enforcer: AGENTS.md / CLAUDE.md, CONTRIBUTING, docs the rules point to,
  repo skills and commands, the agent's memory, and the Coffee Shop CTO core.
  Use when rules change, when the user says "cto rules", "/cto-rules", "check
  the rules", "are the rules contradicting", "are there too many rules".
  Read-only report; asks, never resolves.
---

Read every rule source in the project (the rules file and every file it points
to, CONTRIBUTING, repo skills and commands, the memory index and notes) and the
Coffee Shop CTO core injected in this session.

## Report

1. **Contradictions:** `<A file:line> says X · <B file:line> says Y` → the options. Each is a question for the human; don't pick.
2. **Duplicates:** the same rule in more than one place; name the one home it should keep.
3. **Stale:** rules naming files, commands, people or dates that no longer hold (check that each path and script exists).
4. **No enforcer:** prose rules a lint, test, type or hook could check; name the check.
5. **Memory-only team rules:** decisions only in one agent's memory that every agent needs; they belong in the repo.
6. **Size:** word count of the always-loaded rules; if the core is past a page, propose merges and cuts.

End with `<c> contradictions · <d> duplicates · <s> stale · <e> enforceable` and
the decisions the human must make, as a short numbered list.
