import type { Viewer } from "./action.ts";
import { revalidatePath } from "./cache.ts";
import { db, eq } from "./db.ts";
import { bids } from "./schema.ts";

export async function removeBid(viewer: Viewer, input: { bidId: string }): Promise<void> {
  if (viewer.role !== "gc") throw new Error("Not allowed");
  await db.delete(bids).where(eq(bids.id, input.bidId));
  revalidatePath("/bids");
}
