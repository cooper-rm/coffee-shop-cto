# Coffee Shop CTO

A Claude Code plugin that puts Morgan's CTO rules into every session and every
sub-agent, without being asked:

1. **The ladder:** the least code that works (need it? → already here? → stdlib → platform → installed dependency → one line → the minimum).
2. **Backend: entities and relationships:** one table per thing, foreign keys, one origin per value, stable ids, archive never delete, access from the relationships, one path for every write.
3. **Frontend: instant:** the app loads once, the frame is prefetched, saves show at once, data lives in the browser and stays in sync, frames match exactly. Frame ≤ 100 ms, save ≤ 50 ms, nothing moves.
4. **Tests:** red first, hand-worked values, edge cases, blind tests for risky areas, never weakened.
5. **One way, everywhere** and **rules about rules.**

The rules are [skills/coffee-shop-cto/SKILL.md](skills/coffee-shop-cto/SKILL.md).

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
