// expect: coffee/query-needs-limit
declare const db: any;
declare const bids: any;
export const allBids = (): unknown => db.select().from(bids).where(true);
