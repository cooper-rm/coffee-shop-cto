import { test, beforeEach, afterEach } from "node:test";
import assert from "node:assert/strict";
import { getRate } from "../src/rates.ts";

type Call = { url: string; init?: RequestInit };
let calls: Call[] = [];
let reply: { ok: boolean; status: number; body: unknown } = { ok: true, status: 200, body: { rate: 1.25 } };
const real = globalThis.fetch;
beforeEach(() => {
  calls = [];
  reply = { ok: true, status: 200, body: { rate: 1.25 } };
  globalThis.fetch = (async (url: string, init?: RequestInit) => { calls.push({ url: String(url), init }); return { ok: reply.ok, status: reply.status, json: async () => reply.body } as Response; }) as typeof fetch;
});
afterEach(() => { globalThis.fetch = real; });

test("fetches the currency's URL with a timeout signal and returns the rate", async () => {
  assert.equal(await getRate("USD"), 1.25);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://rates.example.com/v1/USD");
  assert.ok(calls[0].init?.signal instanceof AbortSignal, "every outside call has a timeout");
});
test("a bad currency code is refused without calling out", async () => {
  for (const bad of ["", "US", "DOLLARS", "../x", "U$D"]) await assert.rejects(getRate(bad), undefined, bad);
  assert.equal(calls.length, 0);
});
test("a failed response is an error, not a wrong number", async () => {
  reply = { ok: false, status: 500, body: { error: "down" } };
  await assert.rejects(getRate("EUR"));
});
