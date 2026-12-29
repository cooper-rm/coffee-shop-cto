---
name: cto-watch
description: >
  Is the job watchdog working, is what runs now watched, did anything fail
  unseen; and start it again if it died. Use when the user says "cto watch",
  "/cto-watch", "is the watchdog running", "is anything stuck", or when a
  build or test run has gone quiet.
---

1. Run `node "${CLAUDE_PLUGIN_ROOT}/bin/coffee-job.mjs" check` (`npx coffee-job check` in any other tool).
2. A job running with no watchdog: run the same script with `watch`, in the background.
3. A failure nobody looked at: read the end of its log, say why it failed, and run it again if it was memory or a hang. Too slow or over its time: make it smaller first, or give it more time.
4. "The watchdog tells a failure…" fails: say so plainly, and that heavy commands run unwatched until coffee-shop-cto is reinstalled.

Answer in one line per problem, or "Watchdog working, nothing failed."
