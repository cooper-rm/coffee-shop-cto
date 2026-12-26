// Just enough of Jest's API, on node:test, to run Exercism's tests without Jest.
// xit / xtest run like it / test: every test counts. An unknown matcher fails loudly.
import { after, afterEach, before, beforeEach, describe, it, test } from "node:test";
import { AssertionError } from "node:assert";
import { isDeepStrictEqual, inspect } from "node:util";

export { describe, it, test, beforeEach, afterEach };
export const xit = it, xtest = test, xdescribe = describe, beforeAll = before, afterAll = after;

// Jest's toEqual ignores undefined properties and class identity: compare plain shapes.
const plain = (v) => Array.isArray(v) ? v.map(plain)
  : v && typeof v === "object" && !(v instanceof Date) && !(v instanceof Map) && !(v instanceof Set)
    ? Object.fromEntries(Object.entries(v).filter(([, x]) => x !== undefined).map(([k, x]) => [k, plain(x)]))
    : v;
const throws = (fn, expected) => {
  try { fn(); } catch (e) {
    if (expected === undefined) return true;
    const msg = e instanceof Error ? e.message : String(e);
    if (typeof expected === "string") return msg.includes(expected);
    if (expected instanceof RegExp) return expected.test(msg);
    if (typeof expected === "function") return e instanceof expected;
    if (expected instanceof Error) return msg === expected.message;
    return false;
  }
  return false;
};
const CHECKS = {
  toEqual: (a, e) => isDeepStrictEqual(plain(a), plain(e)),
  toStrictEqual: (a, e) => isDeepStrictEqual(a, e),
  toBe: (a, e) => Object.is(a, e),
  toBeTruthy: (a) => Boolean(a),
  toBeFalsy: (a) => !a,
  toBeUndefined: (a) => a === undefined,
  toBeDefined: (a) => a !== undefined,
  toBeNull: (a) => a === null,
  toContain: (a, e) => a.includes(e),
  toHaveLength: (a, n) => a.length === n,
  toMatch: (a, e) => (e instanceof RegExp ? e.test(a) : a.includes(e)),
  toBeCloseTo: (a, e, digits = 2) => Math.abs(a - e) < 10 ** -digits / 2,
  toBeGreaterThan: (a, e) => a > e,
  toBeGreaterThanOrEqual: (a, e) => a >= e,
  toBeLessThan: (a, e) => a < e,
  toBeLessThanOrEqual: (a, e) => a <= e,
  toBeInstanceOf: (a, e) => a instanceof e,
  toThrow: (a, e) => throws(a, e),
  toThrowError: (a, e) => throws(a, e),
};
const matchers = (actual, negate) => new Proxy({}, {
  get: (_, name) => {
    if (name === "not" && !negate) return matchers(actual, true);
    const check = CHECKS[name];
    if (!check) throw new Error(`jest shim: matcher ${String(name)} not supported`);
    return (...args) => {
      if (check(actual, ...args) === negate)
        throw new AssertionError({ message: `expect(${inspect(actual)}).${negate ? "not." : ""}${String(name)}(${args.map((x) => inspect(x)).join(", ")})`, actual, expected: args[0] });
    };
  },
});
export const expect = (actual) => matchers(actual, false);
