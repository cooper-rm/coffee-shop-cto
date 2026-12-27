---
name: cto-audit
description: >
  Whole-repo audit against the Coffee Shop 10: what to delete, what's unbounded
  or unchecked, the data model's entities and relationships, how instant each
  screen is built to be, test gaps, patterns with more than one way. Ranked, biggest first. Use when the
  user says "cto audit", "audit the repo", "/cto-audit", "what can we delete",
  "how far from instant are we". One-shot report, changes nothing.
---

cto-review, repo-wide. Same tags. Rank findings by size of the win, biggest first.

## How

1. **Code first.** If the project uses the Coffee Shop lint rules, run
   `npx eslint --max-warnings 0 --format json .` once and count failures per
   rule number (rules.json maps each lint id to its rule). That's the
   deterministic part of the report: `rule 3: 41 failures in 17 files`.
   Then the copies already there: `npx --yes jscpd@5.4.4 <source folder> --min-lines 8
   --min-tokens 70 --similarity=0.9 --ignore "**/*.test.*,**/*.spec.*"`. Report the
   total and the largest ten, each with the one home it should have.
2. **Judgment split up.** One agent can't read a whole repo. Split it by area
   (feature folders, routes, schema) and give each area to a sub-agent with
   this skill's sections, at most 2 running at once, each returning findings in
   the tag format. Merge, de-duplicate, rank.
3. **Check gaps.** List every judgment finding a check could have caught, as
   the next checks to add.

## Sections

1. **Delete and reuse (1, 2):** unused files and exports, duplicate helpers and components, dependencies the platform ships, functions over 60 lines.
1b. **Bounded and checked (3, 4):** queries without limits, polling, caches without expiry, unvalidated inputs, unhandled promises.
2. **Entities and relationships (5, 6):** list the entities as the schema has them and how they relate. Flag values stored twice, missing foreign keys or constraints, derived values that can drift, hard deletes, names that differ between screen and table.
3. **Instant, per screen (7, 8):** for each route, what it already does and which it breaks (waiting layout or page, skeleton copy, non-optimistic saves, whole-route refreshes, polling, waterfalls, layout shift). End with a count: `<n> of <m> routes instant-ready`.
4. **Timed and tested (9):** rules and risky areas with no test; weak assertions; skipped tests.
5. **One way (10):** jobs done more than one way; half-finished migrations. Include a table of the parts built more than once (tables, pickers, pop-ups, forms, date and money formatting, uploads, empty states): each version's path, how many places use it, and the one to keep.

End with the top five moves and the lines they'd remove. Read-only.
