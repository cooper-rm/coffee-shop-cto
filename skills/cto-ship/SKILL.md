---
name: cto-ship
description: >
  End a session or pause work the Coffee Shop way: run the fast check, push every
  branch the session touched, make the draft PR's description true, and update
  the handoff so the next person (or agent) starts clean. Use when the user says
  "cto ship", "/cto-ship", "wrap up", "push it", or at the end of a session.
---

Nothing stays only on this machine.

1. **Check.** The project's fast check (the project map). Fix what fails, or
   name it in the PR and the handoff; never hand off silently broken work.
2. **`/cto-review`** on the diff; fix what it finds or say why not.
3. **Push** every branch the session touched, sub-agents' included. Half-done
   is fine; unpushed is not. Never force-push; merge the main branch in.
4. **PR description** (open a draft with the project's template if none
   exists). Make every section true: goal, acceptance (tick what's met), out of
   scope, what it affects (hot files, migrations, other people's areas), how it
   was verified with commands and results, what isn't verified, and status:
   done · in flight (where it stops) · next (the first thing the next session
   does).
5. **Handoff.** Update the project's handoff file: what landed, open PRs, and
   what's next, rewritten. If someone else's open PR is editing it, put the
   handoff in your PR description and say so.
6. **Shared files** you resolved a conflict in: count headings and checkboxes
   against both sides and say so in the PR.
