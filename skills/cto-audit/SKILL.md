---
name: cto-audit
description: >
  Whole-repo audit against the Coffee Shop CTO rules: what to delete, the data
  model's entities and relationships, how instant each screen is built to be,
  test gaps, patterns with more than one way. Ranked, biggest first. Use when the
  user says "cto audit", "audit the repo", "/cto-audit", "what can we delete",
  "how far from instant are we". One-shot report, changes nothing.
---

cto-review, repo-wide. Same tags. Rank findings by size of the win, biggest first.

## Sections

1. **Delete and reuse:** unused files and exports, duplicate helpers and components, dependencies the platform ships.
2. **Entities and relationships:** list the entities as the schema has them and how they relate. Flag values stored twice, missing foreign keys or constraints, derived values that can drift, hard deletes, names that differ between screen and table.
3. **Instant, per screen:** for each route, which of the five tricks it already follows and which it breaks (waiting layout or page, skeleton copy, non-optimistic saves, whole-route refreshes, polling, waterfalls, layout shift). End with a count: `<n> of <m> routes instant-ready`.
4. **Tests:** rules and risky areas with no test; weak assertions; skipped tests.
5. **One way:** jobs done more than one way; half-finished migrations.

End with the top five moves and the lines they'd remove. Read-only.
