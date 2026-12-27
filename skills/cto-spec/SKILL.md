---
name: cto-spec
description: >
  Write the spec before the code: the entities and relationships it touches,
  acceptance bullets a person can check, the negative cases, what's out of scope,
  and whether it's a risky area that needs blind tests. Use before building a
  feature or a risky change, or when the user says "cto spec", "/cto-spec",
  "spec this", "acceptance criteria". Writes the spec, changes no code.
---

Read the request and the code it touches first: trace the real flow (rule 1).
Then write, short:

**Goal.** One or two sentences: who gets what.

**Entities and relationships** (rule 5). The things involved, one line each,
and how they relate (owns, belongs to, links). New tables or columns named with
the word on the screen. Which values are stored once and which are derived.

**Acceptance.** Numbered bullets a person can check in the app or a test can
assert, each with exact values where there are any ("a 10% markup on $1,000.01
is $100.00"). Include the negatives: who must not see or change it ("a Member
does not see bid amounts"), what is refused, what happens when it runs twice.

**Edges that apply.** From rule 9's list (empty, zero, negative, boundaries,
rounding, invalid, wrong person, twice, concurrent, order): the ones that apply,
each with its expected result; the rest marked "n/a because…".

**Instant.** Which screens it touches, their frame, which saves are optimistic,
which tags a save expires (rules 7 and 8).

**Out of scope.** What this deliberately doesn't do.

**Risky?** Access, money, auth, schema, outside sends → yes: the tests are
written from these bullets by a separate agent that hasn't seen the code
(`/cto-tests`), before the implementation.

Put the spec where the project keeps specs (the project map), or in the PR
description if it's small.
