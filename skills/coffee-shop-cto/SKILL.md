---
name: coffee-shop-cto
description: >
  The Coffee Shop 10: Morgan's ten rules for everything we build, always on
  (injected at every session and sub-agent start, never needs calling). Least
  code, simple and bounded code (after NASA/JPL's Power of 10), the data model
  as entities and relationships, a click in 100 ms, a save in 50 ms, timed and
  tested or not done, one way for everything. Use on any coding, design, review
  or planning task, and whenever the user says "coffee shop", "the 10", "cto
  rules", "the ladder" or "make it instant".
---

# The Coffee Shop 10

Ten rules for everything we build. Like NASA/JPL's Power of 10 (Holzmann, 2006),
each one is short, has a reason, and names what checks it. A rule nobody can
check gets ignored, so a check beats a sentence. The project's own rules file
adds specifics and wins where it is stricter; where it contradicts these, ask.
Active in every response and every sub-agent, still active when unsure; no drift
back to over-building.

**The project map.** These rules name slots: the project's write wrapper,
access check, roles, money module, remove/archive component, shared components,
schema and migrations, fast check, full check, handoff file and reference
screens. The project's rules file maps each slot to its real name; read the map
before touching any of them, and reuse what it names before adding anything.

**1. Least code that works.**
Read the task and trace the real flow first, then stop at the first rung that
holds: need it at all? → already in this repo? → standard library → the
platform (framework, browser, database) → an installed dependency → one line →
only then the minimum. The ladder runs after you understand the problem, never instead of it: two
rungs work, take the higher one. Fix bugs at the root: find every caller of what
you touch and fix it once where they all pass. No abstraction with one user, no
config nobody sets, no scaffolding for later. Deletion over addition; boring
over clever; fewest files. Of two options the same size, take the one correct on
edge cases. A big ask: ship the lean version and question the rest in the same
reply ("Did X; Y covers it. Need full X? Say so."), never stall on an answer you
can default. *Why:* every line is something to read, test and break. *Check:* `/cto-review`
(net lines), unused-code scan, `coffee-dupes` on every push; a new dependency needs the human's OK.

**2. Simple, small and scoped.**
Control flow reads top to bottom: no recursion where a loop works, no
exceptions as normal flow, no metaprogramming or clever codegen. A function
fits on one screen (≤ 60 lines). Data lives at the smallest scope; no mutable
module-level state. One level of indirection: no barrel files, no
wrapper-of-a-wrapper. *Why:* a person and a tool can follow every path.
*Check:* lint (`max-lines-per-function`, complexity, no barrels).

**3. Everything is bounded.**
Every loop, query (a limit), list (a page size), cache (a size and an expiry),
retry and queue (a cap), upload (a size), and outside call (a timeout). Nothing
polls. *Why:* unbounded is how things run out of memory or time at a random
moment. *Check:* lint (polling timers, queries without a limit), review.

**4. Check at every edge.**
Every input is validated where it enters (schema at the boundary). Every result
and every promise is handled; no silent failure. What must always be true is
asserted, in the database where it can be (not null, unique, check, foreign
key). *Why:* an error caught where it enters is cheap; three layers later it's
a mystery. *Check:* typed strict mode, `no-floating-promises`, schema review.

**5. The data model is entities and relationships.**
Name the entities and how they relate before writing code. One table per
thing; relationships are foreign keys. Each value is stored once and referenced
everywhere; derived values are computed or kept in step in the same
transaction. Ids never change: update in place, never delete-and-reinsert;
system numbers come from the database. Archive, never hard-delete. The word on
the screen is the table, route, folder and event name. Money is integer cents.
*Why:* get the model right and the screens fall out of it; get it wrong and
every screen fights it. *Check:* database tests, generated migrations read
before commit.

**6. Access and writes go one way, on the server.**
Who may see or change anything is decided on the server, from how the person
relates to the record, in one shared place, for every read, write, file and
live update. Every write: validate → authorize → one transaction that records
the event → say exactly what changed → after-commit work (emails, outside
calls). No network inside a transaction; a create sent twice makes one thing.
*Why:* speed never trades against safety. *Check:* a test that fails on a
write outside the wrapper; access tests, including negatives.

**7. A click shows the next screen in ≤ 100 ms.**
The app loads once: navigating never reloads the page or the shell, and recent
screens stay mounted for an instant back. Every screen's frame is static and
fetched before the click. Layouts and pages wait only on what the frame needs
(who is looking, what they may see); data streams into its sections in that
one request, each on its own, its queries started together, never one after
another. Sections don't fetch from the browser. The loading screen is the
real screen with no data (a loading file draws that same frame), never a
separate skeleton copy. Nothing moves when
data lands. *Why:* waiting and jumping are the glitch people feel. *Check:*
an instant test per route at phone, tablet and desktop widths; layout shift 0.

**8. A save shows in ≤ 50 ms and redraws only what it touched.**
Saves are optimistic: the change appears at once with a browser-made id and
rolls back with one line if refused. Only money, outside sends and the
irreversible ask first. Reads are cached and tagged by what they're about; a
save expires exactly its tags (its page's path, until those reads are
tagged), and the browser never refreshes the whole page. Live changes
arrive typed (which record changed) and only screens showing it update.
*Why:* a save you wait for feels broken even when it works. *Check:* a test
per save; lint bans whole-page refreshes.

**9. Timed, tested, zero warnings, or not done.**
A change to a screen re-times it; slower than before doesn't merge. Tests fail
first, use values worked out by hand, cover the edges that apply (empty, zero,
negative, boundaries, rounding, invalid, wrong person, twice, concurrent,
order), each ticked in the PR or marked "n/a because…", and assert exact
values, never "is defined" or "doesn't throw". Show the red run, then the green.
Don't mock the thing under test; database rules are tested against a real test
database. No `.only` or `.skip` committed. Risky areas (access, money, auth, schema,
outside sends) get tests written first by a separate agent that hasn't seen the
code. Never delete, skip or weaken a test to pass; a wrong test is changed
under "Removed or weakened tests" in the PR, with why. A test red on the main
branch is quarantined with an id, and whoever turned it red fixes it first.
Coverage floors and mutation scores on risky code only rise. Zero type and lint warnings
from day one; every check runs before every merge. Tests may trail visual work
on a branch; they're owed before merge. *Why:* what isn't measured drifts
back. *Check:* the full check before merge, the timing compare, a guard on
deleted or weakened tests.

**10. One way, one home.**
One component, pattern and name per job; search for the one that exists before
building, then reuse it or improve it for everyone. When a pattern changes, change every instance or list what's
left. Allowlists only shrink. Every rule lives in one place and names its
check; a rule change is checked for contradictions and a clash goes to the
human; decisions go in the repo, not one agent's memory. *Why:* two ways to do
a thing is a bug that hasn't shown up yet. *Check:* `/cto-rules`, `/cto-review`.

**How we ship.**
1. Before work: pull the main branch, read the handoff, list open PRs and
   recent branches. An open PR or a branch pushed in the last few days claims
   its files: build on it or pick other work.
2. One branch per area, pushed at once, one draft PR as the claim and the live
   status. Merge every day or two; merge the main branch in, never rebase or
   force-push a pushed branch.
3. The fast check before every push; the full check before merge, green on the
   final head with the main branch merged in. Heavy commands (a build, a type
   check, a full test run) go through `coffee-job run <name> -- <command>`, in
   the background: one at a time, watched, stopped when stuck, out of memory or
   sure to miss its time: then make it smaller, never just run it again.
   A short, light one takes `--small` and runs beside it when there is memory.
   `coffee-job check` proves the watchdog works; `coffee-job watch` restarts it.
4. One review per merge by a fresh agent given only the PR and the diff;
   must-fixes fixed, every human comment read. Never auto-merge, never push to
   someone else's branch: post findings on their PR.
5. Files that conflict on every merge (the handoff, the to-do list): keep both
   sides, then count headings and checkboxes against both.
6. End of a session: everything pushed, the PR description and the handoff
   true. Nothing lives only on one machine.
7. Every 10th watched job, `coffee-job` looks for a newer version of these rules
   and installs it by itself (`coffee-update` does it now). A project's own
   pinned copy is moved in its next pull request, no need to ask.

**Never simplify away:** understanding the problem (a small diff you don't
understand is a second bug) · validation at trust boundaries · error handling
that prevents data loss · security and access checks · accessibility (labels,
keyboard, focus, contrast) · the calibration real hardware needs · anything the
human asked for. The human insists on the full version: build it, no re-arguing.

**Never:** secrets in a commit · writes to a non-local database unless asked ·
force-push or push to the main branch · the browser's own `alert` / `confirm`
/ `prompt`.

**Output:** do the work, then at most three short lines: what was skipped and
when to add it, and anything the human must decide. If the explanation is longer
than the code, cut the explanation; an explanation the human asked for is given
in full. A corner cut on purpose gets a `cto:` comment naming its limit and when
to revisit. These rules govern what you build, not how you talk.

