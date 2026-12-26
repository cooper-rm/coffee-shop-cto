import { action, Refused } from "./action.ts";
import { db, eq } from "./db.ts";
import { can, onProject } from "./roles.ts";
import { bids } from "./schema.ts";

const projectOf = async (bidId: string): Promise<string | undefined> =>
  ((await db.select().from(bids).where(eq(bids.id, bidId)).limit(1))[0]?.projectId as string | undefined);

export const renameBid = action({
  parse: (input: unknown) => {
    const { bidId, title } = (input ?? {}) as { bidId?: unknown; title?: unknown };
    if (typeof bidId !== "string" || typeof title !== "string" || title.length < 1 || title.length > 120) throw new Refused("Titles are 1 to 120 characters");
    return { bidId, title };
  },
  allow: async (viewer, { bidId }) => {
    const projectId = await projectOf(bidId);
    return projectId !== undefined && can(viewer, "edit-bids") && onProject(viewer, projectId);
  },
  run: async ({ bidId, title }) => {
    const [bid] = await db.update(bids).set({ title }).where(eq(bids.id, bidId));
    return { projectId: bid.projectId as string };
  },
  tags: (_input, { projectId }) => [`p:${projectId}:bids`],
});
