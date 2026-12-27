---
name: cto-merge
description: >
  The merge gate, step by step: main branch merged in, the full check green on
  the final head, one fresh-context review with its must-fixes fixed, every
  human comment read, tests owed are in, then a squash merge. Use when the user
  says "cto merge", "/cto-merge", "merge it", "is this ready to merge".
---

Merge only when every step holds, on the same head. Any new commit restarts
from step 2.

1. **Main branch in.** `git fetch origin && git merge origin/main`; resolve
   conflicts (shared files: keep both sides, then count). Migrations that
   clash: delete this branch's generated ones and regenerate, never renumber by
   hand. Push.
2. **Full check** (the project map) green on this head. Known failures already
   quarantined on the main branch don't block; new ones do. Put the head SHA
   and the result in the PR.
3. **Tests owed.** Tests that trailed visual work are in: edges ticked or
   "n/a because…", red first shown, risky areas tested blind (`/cto-tests`),
   nothing deleted or weakened without a "Removed or weakened tests" note.
4. **Timing.** Screens the change touched are re-timed; nothing slower than
   before, clicks ≤ 100 ms, saves ≤ 50 ms, layout shift 0 (rule 9).
5. **Review.** A fresh agent given only the PR description and the diff
   reviews it against the rules and the acceptance bullets. Post it on the PR
   with the head SHA (`gh pr review <n> --comment`). Fix every must-fix, then
   back to step 2.
6. **People.** Every human comment read and answered.
7. **Merge.** `gh pr merge <n> --squash`. Never auto-merge, never push to the
   main branch, never merge someone else's PR unless the project's rules say
   you may.
