import { action, Refused } from "./action.ts";
import { revalidatePath } from "./cache.ts";
import { db, eq } from "./db.ts";
import { can } from "./roles.ts";
import { bids } from "./schema.ts";

export const renameBid = action({
  parse: (input: unknown) => {
    const { bidId, title } = input as { bidId: string; title: string };
    if (!title) throw new Refused("A title is needed");
    return { bidId, title };
  },
  allow: (viewer) => can(viewer, "edit-bids"),
  run: async ({ bidId, title }) => {
    await db.update(bids).set({ title }).where(eq(bids.id, bidId));
    revalidatePath("/bids");
    return null;
  },
  tags: () => [],
});
