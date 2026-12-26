---
name: cto-debt
description: >
  Collect every `cto:` comment (a known corner cut, with its limit and when to
  revisit) into one ledger, so deferrals don't rot. Use when the user says "cto
  debt", "/cto-debt", "what did we defer", "list the shortcuts". One-shot,
  changes nothing.
---

`grep -rnE --exclude-dir=.git --exclude-dir=node_modules --exclude-dir=dist --exclude-dir=build --exclude-dir=.next '(#|//|/[*]|--) ?(cto|ponytail):' .`

One row per hit, grouped by file:

`<file>:<line>, <what was cut>. limit: <the limit named>. revisit: <the trigger>.`

Tag any comment with no trigger `no-trigger`: those are the ones that rot.
End with `<N> markers, <M> with no trigger.` None: `No debt. Clean ledger.`
Write it to a file only if asked.
