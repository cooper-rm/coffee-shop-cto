// expect: coffee/no-hard-delete
declare const db: any;
declare const bids: any;
export const drop = (): unknown => db.delete(bids);
