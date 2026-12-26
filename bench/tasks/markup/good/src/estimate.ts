import { allocate, percentOf } from "./money.ts";

export function withMarkup(lineCents: number[], percent: number): { lines: number[]; totalCents: number } {
  const total = lineCents.reduce((a, b) => a + b, 0);
  const shares = allocate(percentOf(total, percent), lineCents);
  return { lines: lineCents.map((c, i) => c + shares[i]), totalCents: total + shares.reduce((a, b) => a + b, 0) };
}
