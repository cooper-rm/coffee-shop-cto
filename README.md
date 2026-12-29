# Coffee Shop CTO

A Claude Code plugin that puts **the Coffee Shop 10** into every session and
every sub-agent, without being asked. Ten rules in the spirit of NASA/JPL's
Power of 10: each short, with its reason and what checks it.

1. Least code that works (the ladder).
2. Simple, small and scoped.
3. Everything is bounded.
4. Check at every edge.
5. The data model is entities and relationships.
6. Access and writes go one way, on the server.
7. A click shows the next screen in ≤ 100 ms.
8. A save shows in ≤ 50 ms and redraws only what it touched.
9. Timed, tested, zero warnings, or not done.
10. One way, one home.

The rules: [skills/coffee-shop-cto/SKILL.md](skills/coffee-shop-cto/SKILL.md).

## How each rule is checked

Every rule names its checks in [rules.json](rules.json): lint rules in
[lint/index.js](lint/index.js) and scripts in [checks/](checks/). The checks are
tested too, so none can quietly stop working:

- **Planted violations:** each file in [fixtures/violations](fixtures/violations) breaks exactly one rule and must trip exactly that check; each file in [fixtures/clean](fixtures/clean) must trip nothing.
- **Scripts** are tested in throwaway git repos: each fails on its violation and passes on the clean case.
- **The map itself is tested:** rules 1–10 each name a check, every check has a planted violation and is switched on, and nothing is on without being listed.
- Weaken, switch off or break any check and `npm test` goes red.

They run at three points: **every edit** (a hook lints the file an agent just
edited and hands failures straight back, in projects that use the lint rules),
**before push** (fast checks), and **before merge** (everything, including
timing, red-first and the tests guard). What code can't judge (the `judgment`
field per rule) is left to `/cto-review`, which names any missing check it finds.

### Use the checks in a project

```js
// eslint.config.mjs
import coffee from "coffee-shop-cto/lint";
export default [...coffee.configs.recommended /* then the project's own config */];
```

Two rules take a project's own settings: `"coffee/no-async-page": ["error", { allow: ["getViewer"] }]`
names the access calls a page may wait on (the address is always allowed), and
`"coffee/no-route-refresh": ["error", { paths: true }]` allows `revalidatePath` until the reads are tagged.

```
npx coffee-new-deps origin/main
npx coffee-dupes origin/main src   # new copy-paste, before every push
npx coffee-tests-guard origin/main
npx coffee-red-first origin/main "npx vitest run {file}"
npx coffee-allowlist-shrinks origin/main path/to/allowlist
npx coffee-timing-budget timing.json
```

### Heavy jobs, watched

```
npx coffee-job run types --minutes 20 -- npx tsc --noEmit
npx coffee-job run lint --small -- npx eslint src    # beside a big one, when there is memory
npx coffee-job check    # is it working, is what runs now watched, what failed unseen
npx coffee-job watch    # watch the running job again when its watchdog died
```

A build, a type check or a full test run goes through `coffee-job`: one at a time on the machine, each with its own log.
It is stopped when it runs over its minutes, says nothing and does nothing for 5 minutes (or says nothing for 15), when
memory stays under 10% free, or with under 3 GB of disk. It is also stopped early when its own log keeps saying, for 15
minutes, that it needs over a quarter more time than it has left (`remaining: ~7h 13m`, `ETA: 40m`), unless the machine
slept meanwhile. A crash for lack of memory is named as one. There is no
background service to forget: the runner is the watchdog. It is plain Node on macOS and Linux, so any agent or person can use it.

A short, light job needn't wait hours behind a long one: `--small` starts beside it when 3 GB and 15% of the machine's
memory are free, one small job at a time. It gets 10 minutes and 3 GB at most, and is the first to stop when memory runs low.

In Claude Code hooks keep it on, in a project whose `package.json` lists its heavy commands:

```json
"coffeeShop": { "heavy": ["tsc", "next build", "npm run verify"] }
```

One of those run bare is refused, with the line to run instead. A failure nobody looked at is told at the start of a
session and before the agent stops.

**A cap on agents, off unless you set it.** `"coffeeShop": { "maxAgents": 2 }` lets a Claude Code session have two agents
working at once; a third is refused until one ends. Leave it out, or 0, for no limit. It counts the agents of one session,
the ones agents start included; those a workflow starts are counted but not refused, and the built-in page reader
(`web-fetch`) isn't counted. One that died without a word gives its place back when the turn ends, or after 15 quiet minutes.

## Other tools

Every agent tool gets the same ten rules, generated from the one source (`npm run build:rules`, kept in step by a test):
AGENTS.md (Codex, OpenCode, Jules, Amp…), GEMINI.md (Gemini CLI), `.github/copilot-instructions.md` (Copilot),
`.cursor/rules/`, `.windsurf/rules/`, `.clinerules/`, `.kiro/steering/`. Codex loads the plugin itself (`.codex-plugin/`).
In any project: `npx coffee-init` writes them all (a project's own AGENTS.md keeps its content; the rules go between markers).

## Benchmarks

Does the plugin change what agents write? Each task is a real headless Claude Code session in a fresh copy of a
seeded app, run with and without the plugin (and with a one-sentence prompt, as a control), and scored by code:
rule violations (the plugin's own checks), the task's hidden tests, type errors, and lines of source added.

- **Our set** (`bench/tasks`, `npm run bench`): 10 tickets that each tempt a rule break the way a real ticket does
  (list without a limit, hard delete, async page, outside call without a timeout, polling, float money, inline role
  check, over-built helper…). The benchmark is checked before any agent runs (`npm test`): on the untouched seed every
  task's hidden tests fail, every good reference is clean, every bad reference is caught on exactly what it gets wrong.
- **Public set** (`npm run bench:public`): 12 Exercism TypeScript exercises (MIT, pinned commit), tests hidden until
  scoring, to show the rules don't cost correctness. `npm run bench:public:selftest` proves each reference solution
  passes and each stub fails.

Runs spend model usage, so they run on purpose, never in `npm test`. Results go to `bench/results/`.

## Commands

| | |
|---|---|
| `/cto-start` | pull, read the handoff, see what open PRs and branches claim, briefing |
| `/cto-spec` | entities, acceptance bullets with negatives and edges, before any code |
| `/cto-tests` | tests from the spec by a fresh agent that hasn't seen the code, red first |
| `/cto-ship` | fast check, push everything, make the PR description and handoff true |
| `/cto-merge` | the merge gate step by step, then a squash merge |
| `/cto-review` | the diff against the rules, one line per finding |
| `/cto-audit` | the whole repo, ranked; how many routes are instant-ready |
| `/cto-debt` | every `cto:` corner-cut comment in one ledger |
| `/cto-help` | the ten rules and commands on one card |
| `/cto-rules` | the project's rules checked for contradictions, duplicates, stale and unenforced rules |
| `/cto-watch` | is the job watchdog working, did anything fail unseen; restart it |

### Kept up to date

```
npx coffee-update    # install a newer version now, if there is one
```

It keeps itself up to date: every 10th job run through `coffee-job` asks GitHub for the version on this repo's main
and, when it is newer, updates the Claude Code plugin on that machine; new sessions use it. It sends nothing about you,
and no answer in 3 seconds changes nothing. The copy pinned in a project's `package.json` is everyone's on that project,
so it isn't changed by itself: the agent is told to move it in its next pull request. A project that runs no jobs
through `coffee-job` runs the command.

## Install

```
/plugin marketplace add cooper-rm/coffee-shop-cto
/plugin install coffee-shop-cto@coffee-shop-cto
```

Or for a whole repo, in its `.claude/settings.json`:

```json
{
  "extraKnownMarketplaces": {
    "coffee-shop-cto": { "source": { "source": "github", "repo": "cooper-rm/coffee-shop-cto" } }
  },
  "enabledPlugins": { "coffee-shop-cto@coffee-shop-cto": true }
}
```

## Built on Ponytail

Coffee Shop CTO builds upon [Ponytail](https://github.com/DietrichGebert/ponytail) by Dietrich Gebert (MIT): its
always-on plugin structure, its review / audit / debt commands, its per-tool rule files and its benchmark method, and
its ladder of least code, which is rule 1 here in our own words. The other nine rules, the lint checks, the planted
violations and the benchmark tasks are ours. Ponytail's license is reproduced in
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md).
