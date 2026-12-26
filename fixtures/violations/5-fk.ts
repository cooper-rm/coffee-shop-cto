// expect: coffee/fk-for-id-columns
import { pgTable, uuid } from "drizzle-orm/pg-core";
export const bids = pgTable("bids", { id: uuid("id").primaryKey(), projectId: uuid("project_id").notNull() }).enableRLS();
