// expect: nothing
"use server";
declare function projectAction(config: unknown): unknown;
export const save = projectAction({ tags: ["p:1:bids"] });
