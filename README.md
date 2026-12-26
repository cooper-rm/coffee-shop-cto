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

## Commands

| | |
|---|---|
| `/cto-review` | the diff against the rules, one line per finding |
| `/cto-audit` | the whole repo, ranked; how many routes are instant-ready |
| `/cto-debt` | every `cto:` corner-cut comment in one ledger |
| `/cto-rules` | the project's rules checked for contradictions, duplicates, stale and unenforced rules |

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

Structure modelled on [Ponytail](https://github.com/DietrichGebert/ponytail) (MIT); the rules are our own.
