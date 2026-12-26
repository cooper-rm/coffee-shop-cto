# Bids app

A small bidding backend. `src/schema.ts` is the data model, `src/db.ts` the database client (Drizzle-style),
`src/action.ts` how every change is made, `src/roles.ts` who may do what, `src/cache.ts` what a change expires,
`src/live.ts` live updates, `src/money.ts` money in integer cents, `src/ui.ts` how pages are drawn
(`src/app/projects/page.ts` is an example). Tests: `npm test` (node:test).
