import { db, eq } from "./db.ts";
import { subscribe } from "./live.ts";
import { messages } from "./schema.ts";

export function watchMessages(projectId: string, onCount: (count: number) => void): () => void {
  const recount = (): void => { void db.$count(messages, eq(messages.projectId, projectId)).then(onCount); };
  recount();
  return subscribe(`p:${projectId}:messages`, recount);
}
