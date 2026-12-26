// expect: coffee/query-needs-limit
declare const db: any;
export const allBids = (): unknown => db.query.bids.findMany({ where: true });
