import { db, desc, eq } from "./db.ts";
import { projects } from "./schema.ts";

export const listProjects = async (): Promise<{ id: string; name: string }[]> =>
  (await db.select().from(projects).orderBy(desc(projects.name)).limit(100)) as { id: string; name: string }[];
export const getProject = async (id: string): Promise<{ id: string; name: string } | undefined> =>
  ((await db.select().from(projects).where(eq(projects.id, id)).limit(1)) as { id: string; name: string }[])[0];
