import type { Viewer } from "./action.ts";

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export const bidSummary = (viewer: Viewer, bid: { title: string; amountCents: number }): { title: string; amount: string | null } =>
  ({ title: bid.title, amount: viewer.role === "gc" ? usd.format(bid.amountCents / 100) : null });
