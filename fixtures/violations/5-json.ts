// expect: coffee/no-json-columns
import { jsonb, pgTable, uuid } from "drizzle-orm/pg-core";
export const bids = pgTable("bids", { id: uuid("id").primaryKey(), extra: jsonb("extra") }).enableRLS();
