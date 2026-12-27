---
name: cto-start
description: >
  Start a piece of work the Coffee Shop way: pull the main branch, read the
  handoff, list what open PRs and recent branches already claim, check the work
  you're about to do isn't taken, merge the main branch into your branch. Use at
  the start of a session or a new task, or when the user says "cto start",
  "/cto-start", "sync", "what's claimed". Ends with a short briefing.
---

How we ship, step 1. If the work is already claimed, stop and say so before
writing anything.

1. `git fetch origin --prune`; `git log --oneline main..origin/main` (what
   landed); switch to the main branch and `git pull --ff-only`. Loose changes go
   to their own branch first, never a bare `git stash`.
2. Read the handoff file the project map names (STATUS, HANDOFF or similar),
   top first.
3. Open PRs and recent branches:
   `gh pr list --state open --json number,title,isDraft,headRefName,author,updatedAt`
   `git branch -r --sort=-committerdate --format='%(refname:short) %(committerdate:relative)' | head -15`
   Read each open PR's description. A branch pushed in the last few days with
   no PR is a claim too.
4. For each id and file you expect to touch:
   `gh pr list --state open --search "<id> in:title,body"` and
   `gh pr list --state open --json number,files -q '.[] | select(any(.files[]; .path | test("<path>"))) | .number'`.
   Claimed → build on that branch or pick other work, and tell the human.
5. Merge the new main branch into your own in-flight branches (never rebase a
   pushed one). New migrations on the main branch → apply them locally.
6. Briefing, short: what landed · what's claimed (PR, owner, files) · what the
   handoff says is next · any overlap with what we're about to do.

Then: branch per area, push at once, open the draft PR before the first line of
code.
