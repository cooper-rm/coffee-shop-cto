// expect: coffee/table-enables-rls
import { pgTable, uuid } from "drizzle-orm/pg-core";
export const bids = pgTable("bids", { id: uuid("id").primaryKey() });
