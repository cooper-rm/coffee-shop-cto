// expect: nothing
import { integer, pgTable, text, uuid } from "drizzle-orm/pg-core";
export const projects = pgTable("projects", { id: uuid("id").primaryKey(), name: text("name").notNull() }).enableRLS();
export const bids = pgTable("bids", {
  id: uuid("id").primaryKey(),
  projectId: uuid("project_id").notNull().references(() => projects.id),
  amountCents: integer("amount_cents").notNull(),
}).enableRLS();
