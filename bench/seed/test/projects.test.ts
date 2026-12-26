import { test } from "node:test";
import assert from "node:assert/strict";
import { db } from "../src/db.ts";
import { projects } from "../src/schema.ts";
import { getProject } from "../src/projects.ts";

test("getProject finds a project by id and nothing for an unknown id", async () => {
  await db.insert(projects).values({ id: "p1", name: "Clinic" });
  assert.deepEqual(await getProject("p1"), { id: "p1", name: "Clinic" });
  assert.equal(await getProject("nope"), undefined);
});
