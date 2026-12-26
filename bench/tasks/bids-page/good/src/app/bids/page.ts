import { and, db, desc, eq, isNull } from "../../db.ts";
import { bids } from "../../schema.ts";
import { frame, list, spinner, suspense, type Node } from "../../ui.ts";

const titles = async (projectId: string): Promise<string[]> =>
  (await db.select().from(bids).where(and(eq(bids.projectId, projectId), isNull(bids.archivedAt))).orderBy(desc(bids.createdAt)).limit(200)).map((b) => b.title as string);

// The frame shows at once; the list loads in its own section.
export default function BidsPage({ projectId }: { projectId: string }): Node {
  return frame("Bids", [suspense(spinner(), async () => list(await titles(projectId)))]);
}
