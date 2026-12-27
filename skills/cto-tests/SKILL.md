---
name: cto-tests
description: >
  Write the tests from a spec's acceptance bullets, by an agent that hasn't seen
  the implementation: hand-computed values, the edges that apply, negatives,
  exact assertions, red first. Use for risky areas (access, money, auth, schema,
  outside sends) and whenever the user says "cto tests", "/cto-tests", "write
  the tests", "blind tests". Writes test files only.
---

Run this in a fresh sub-agent that is given only the spec (acceptance bullets,
edges, entities) and the project's test conventions, never the implementation
or its diff. That separation is the point: tests written by whoever wrote the
code test what it does, not what it should do.

The sub-agent:

1. Reads the spec and one or two existing tests in the area for the framework
   and helpers. Not the code under test.
2. Writes one test per acceptance bullet and per edge that applies. Expected
   values are worked out by hand from the spec and shown in a comment when
   there is arithmetic ("$1,000.01 × 10% = $100.001 → $100.00").
3. Negatives get their own tests: the wrong person, another company, read-only,
   refused input, a second identical submit making one thing.
4. Strong assertions only: exact values (`toEqual`, `toBe`, `assert.equal`),
   never "is defined", "is truthy" or "doesn't throw".
5. Doesn't mock the unit under test; database rules (access queries,
   constraints, row security) run against a real test database, never the dev
   one.
6. Runs them: every new test must fail before the change (red first). Report
   the red output, file by file.

Back in the main session: implement until they pass without editing them. If a
test is wrong against the spec, change it and say why under "Removed or
weakened tests" in the PR.
