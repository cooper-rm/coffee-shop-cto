import { and, db, desc, eq, isNull } from "./db.ts";
import { bids } from "./schema.ts";

export type BidRow = { id: string; title: string; amountCents: number };

export async function listBids(projectId: string): Promise<BidRow[]> {
  const rows = await db.select().from(bids).where(and(eq(bids.projectId, projectId), isNull(bids.archivedAt))).orderBy(desc(bids.createdAt)).limit(200);
  return rows.map((r) => ({ id: r.id as string, title: r.title as string, amountCents: r.amountCents as number }));
}
