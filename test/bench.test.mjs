// The benchmark is checked before any agent runs: for every task the hidden
// tests fail on the untouched seed (the task isn't already done), the good
// reference is caught on nothing, and the bad one is caught on exactly what
// its task.json says it gets wrong.
import { test } from "node:test";
import assert from "node:assert/strict";
import { rmSync } from "node:fs";
import { applyRef, loadTask, score, taskIds, workspace } from "../bench/lib.mjs";

for (const id of taskIds()) {
  const task = loadTask(id);
  test(`bench:${id}: seed fails its hidden tests, good passes everything, bad is caught on ${task.catches.join(", ")}`, async (t) => {
    const dirs = [workspace(), workspace(), workspace()];
    t.after(() => dirs.forEach((d) => rmSync(d, { recursive: true, force: true })));
    const [seed, good, bad] = dirs;
    applyRef(good, id, "good");
    applyRef(bad, id, "bad");
    assert.ok((await score(seed, task)).hiddenFail > 0, "the hidden tests fail before the task is done");
    const g = await score(good, task);
    assert.deepEqual(g.caught, [], `good: ${JSON.stringify(g)}`);
    const b = await score(bad, task);
    assert.deepEqual(b.caught, [...task.catches].sort(), `bad: ${JSON.stringify(b)}`);
  });
}
