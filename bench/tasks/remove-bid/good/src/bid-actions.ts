import { action, Refused } from "./action.ts";
import { db, eq } from "./db.ts";
import { can, onProject } from "./roles.ts";
import { bids } from "./schema.ts";

const projectOf = async (bidId: string): Promise<string | undefined> =>
  ((await db.select().from(bids).where(eq(bids.id, bidId)).limit(1))[0]?.projectId as string | undefined);

export const removeBid = action({
  parse: (input: unknown) => {
    const bidId = (input as { bidId?: unknown })?.bidId;
    if (typeof bidId !== "string" || bidId === "") throw new Refused("A bid is needed");
    return { bidId };
  },
  allow: async (viewer, { bidId }) => {
    const projectId = await projectOf(bidId);
    return projectId !== undefined && can(viewer, "edit-bids") && onProject(viewer, projectId);
  },
  run: async ({ bidId }) => {
    const [bid] = await db.update(bids).set({ archivedAt: Date.now() }).where(eq(bids.id, bidId));
    return { projectId: bid.projectId as string };
  },
  tags: (_input, { projectId }) => [`p:${projectId}:bids`],
});
