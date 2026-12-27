---
name: cto-review
description: >
  Review a diff against the Coffee Shop 10 (least code, simple and bounded,
  checked edges, entities and relationships, server-side access and writes,
  100 ms clicks, 50 ms saves, timed and tested, one way). One numbered line per finding. Use when the
  user says "cto review", "review my diff", "/cto-review", or before any push.
  Read-only, lists, never fixes.
---

Review the diff (default: the branch against its base; else what the user names).

## First, the code checks (same answer every time)

If the project uses the Coffee Shop lint rules (its eslint config mentions
`coffee-shop-cto`), run these and report every failure as a finding under its
rule number before reading anything yourself:

- `npx eslint --max-warnings 0 <changed js/ts files>` (rules 2, 3, 4, 5, 6, 7, 8)
- `npx coffee-dupes <base> <source folder>` (1, 10): copied code and rebuilt functions, new ones only
- `npx coffee-new-deps <base>` (1) · `npx coffee-tests-guard <base>` (9)
- `npx coffee-red-first <base> "<the project's test command for {file}>"` when test files changed (9)
- `npx coffee-allowlist-shrinks <base> <each allowlist file>` (10)

Not set up? Say so in one line, and judge those rules by reading instead.

## Then, look for what's built twice (rules 1, 10)

A copy check misses the same job written differently. For each component, hook,
helper, query or store the diff adds: say its job in a few words, then search
the repo for something that already does it: by the job's words and their
synonyms, by the platform or library call it wraps, and in the shared folders
the project map names. Report each match as `10 oneway:` with both paths and
which one to keep, and end this part with `searched <n> new, <m> already existed`,
so a skipped search shows.

## Then, judgment (only what code can't check)

Read the touched files around each hunk. The `judgment` field of each rule in
the plugin's `rules.json` says what's left to judge: mostly rules 1, 5, 6 and 10.
Anything you catch here that a check could have caught: say which check is
missing (`check-gap:`), so it gets one.

## Format

`<N>. <file>:L<line>: <tag> <what's wrong>. <what to do instead>.`

Number across the whole report so the user can say "fix 2 and 5".

## Tags

The rule it breaks, by number and short name, then the specifics:

- `1 least:` dead code, speculative feature, duplicate of something in the repo (name the path), hand-rolled what the stdlib or platform ships (name it), abstraction with one user. Show the shorter form where there is one.
- `2 simple:` recursion or exceptions as flow, metaprogramming, a function over 60 lines, mutable module state, a barrel or a wrapper-of-a-wrapper.
- `3 bounded:` a query, list, cache, retry, queue, upload or call with no limit; polling.
- `4 edges:` unvalidated input, an unhandled result or promise, an invariant only in app code.
- `5 model:` an entity smeared into another, a relationship not a foreign key, a value stored twice, a derived value that can drift, delete-and-reinsert, a hard delete, a name that differs from screen to table, money not in cents.
- `6 server:` access decided in the browser or skipped on a path, a write off the one path, a network call in a transaction, a create not safe to send twice.
- `7 click:` a layout or page that waits on data, a separate skeleton copy, a reload or shell rebuild, a fetch from the browser, something that moves when data lands.
- `8 save:` a save that waits, a whole-page refresh, untagged reads, untyped live updates.
- `9 proven:` a missing red-first test, a copied expected value, a weak assertion, a missing edge case, a weakened test, a new warning, a screen change not re-timed.
- `10 oneway:` a second pattern for one job, a pattern changed in some places only, a grown allowlist, a rule in two homes.

## End

`net: -<N> lines possible · <M> must-fix (rules 4, 5, 6, 9).`
Nothing found: `Clean. Ship.`

Correctness bugs outside these tags go to a normal review; mention them in one line at the end.
