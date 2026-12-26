// expect: nothing
import { can } from "./roles";
declare const db: any;
declare const bids: any;
declare function updateTag(tag: string): void;
type Kind = "bid" | "rfi";

export const firstBids = (): unknown => db.select().from(bids).where(true).limit(50);
export const someBids = (): unknown => db.query.bids.findMany({ limit: 50 });
export const load = (): Promise<Response> => fetch("https://example.com", { signal: AbortSignal.timeout(5000) });
export const saved = (): void => updateTag("p:1:bids");
export const allowed = (viewer: { role: string }): boolean => can(viewer, "bids");

export function label(kind: Kind): string {
  switch (kind) {
    case "bid":
      return "Bid";
    case "rfi":
      return "RFI";
  }
}

export async function saveAll(items: number[]): Promise<number> {
  let total = 0;
  for (const item of items) total += item;
  await Promise.resolve();
  return total;
}
