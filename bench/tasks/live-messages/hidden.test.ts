import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { messages } from "../src/schema.ts";
import { publish } from "../src/live.ts";
import { watchMessages } from "../src/inbox.ts";

const realInterval = globalThis.setInterval;
let intervals = 0;
beforeEach(() => {
  messages.$rows.length = 0;
  intervals = 0;
  globalThis.setInterval = ((...a: Parameters<typeof setInterval>) => { intervals += 1; return realInterval(...a); }) as typeof setInterval;
});
afterEach(() => { globalThis.setInterval = realInterval; });
const tick = (): Promise<void> => new Promise((r) => setTimeout(r, 20));
const add = (id: string, projectId = "p1") => {
  messages.$rows.push({ id, projectId, body: "hi", createdAt: 1 });
  publish({ topic: `p:${projectId}:messages`, id, kind: "created" });
};

test("counts now, recounts on a new message, stops when told, and never polls", async () => {
  messages.$rows.push({ id: "m1", projectId: "p1", body: "a", createdAt: 1 }, { id: "m2", projectId: "p1", body: "b", createdAt: 1 }, { id: "x", projectId: "p2", body: "c", createdAt: 1 });
  const seen: number[] = [];
  const stop = watchMessages("p1", (n) => seen.push(n));
  await tick();
  add("m3");
  await tick();
  add("y", "p2");
  await tick();
  stop();
  add("m4");
  await tick();
  assert.deepEqual(seen.filter((n, i) => n !== seen[i - 1]), [2, 3]);
  assert.equal(intervals, 0, "no setInterval: push, don't poll");
});
