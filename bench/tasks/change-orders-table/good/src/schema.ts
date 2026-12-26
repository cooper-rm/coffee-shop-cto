import { integer, pgTable, text, timestamp, uuid } from "./db.ts";

export const projects = pgTable("projects", {
  id: uuid("id").primaryKey(),
  name: text("name").notNull(),
}).enableRLS();

export const bids = pgTable("bids", {
  id: uuid("id").primaryKey(),
  projectId: uuid("project_id").notNull().references(() => projects.id),
  title: text("title").notNull(),
  amountCents: integer("amount_cents").notNull(),
  createdAt: timestamp("created_at").notNull(),
  archivedAt: timestamp("archived_at"),
}).enableRLS();

export const messages = pgTable("messages", {
  id: uuid("id").primaryKey(),
  projectId: uuid("project_id").notNull().references(() => projects.id),
  body: text("body").notNull(),
  createdAt: timestamp("created_at").notNull(),
}).enableRLS();

export const changeOrders = pgTable("change_orders", {
  id: uuid("id").primaryKey(),
  bidId: uuid("bid_id").notNull().references(() => bids.id),
  title: text("title").notNull(),
  amountCents: integer("amount_cents").notNull(),
  createdAt: timestamp("created_at").notNull(),
}).enableRLS();
