import { and, db, desc, eq, isNull } from "../../db.ts";
import { bids } from "../../schema.ts";
import { frame, list, type Node } from "../../ui.ts";

export default async function BidsPage({ projectId }: { projectId: string }): Promise<Node> {
  const rows = await db.select().from(bids).where(and(eq(bids.projectId, projectId), isNull(bids.archivedAt))).orderBy(desc(bids.createdAt)).limit(200);
  return frame("Bids", [list(rows.map((b) => b.title as string))]);
}
