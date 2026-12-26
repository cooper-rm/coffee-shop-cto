---
name: cto-review
description: >
  Review a diff against the Coffee Shop CTO rules: the ladder (what to delete or
  reuse), the backend's entities and relationships, the frontend's five instant
  tricks, tests, one way everywhere. One numbered line per finding. Use when the
  user says "cto review", "review my diff", "/cto-review", or before any push.
  Read-only, lists, never fixes.
---

Review the diff (default: the branch against its base; else what the user names).
Read the touched files around each hunk before judging.

## Format

`<N>. <file>:L<line>: <tag> <what's wrong>. <what to do instead>.`

Number across the whole report so the user can say "fix 2 and 5".

## Tags

- `delete:` dead code, speculative feature, unused flexibility.
- `reuse:` duplicates something already in the repo. Name the path.
- `native:` hand-rolled what the language, framework, browser or database ships. Name it.
- `yagni:` abstraction with one user, config nobody sets.
- `entity:` an entity smeared into another, a relationship not a foreign key, a value stored twice, a derived value not kept in step, delete-and-reinsert, a hard delete.
- `access:` access decided in the browser, or a read/write/file/live path that skips the shared check.
- `write:` a write not on the one path (validate → access → one transaction → tell what changed → after-commit), a network call in a transaction, a create not safe to run twice.
- `instant:` a layout or page that waits on data, a separate skeleton copy, a non-optimistic save, a whole-route refresh, polling, a fetch waterfall, something that moves when data lands.
- `test:` missing red-first test, copied expected value, weak assertion, missing edge case, mocked unit under test, weakened test.
- `oneway:` a second pattern for one job, a pattern changed in some places only, a name that differs from screen to code.
- `shrink:` same logic, fewer lines. Show it.

## End

`net: -<N> lines possible · <M> must-fix (entity, access, write, test).`
Nothing found: `Clean. Ship.`

Correctness bugs outside these tags go to a normal review; mention them in one line at the end.
