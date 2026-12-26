// expect: coffee/money-in-cents
import { numeric, pgTable, uuid } from "drizzle-orm/pg-core";
export const bids = pgTable("bids", { id: uuid("id").primaryKey(), amount: numeric("amount") }).enableRLS();
