// Money is integer cents. percentOf rounds half up; allocate splits a total by weights with the largest remainder, so nothing is lost.
export const percentOf = (cents: number, percent: number): number => Math.round((cents * percent) / 100);
export function allocate(totalCents: number, weights: number[]): number[] {
  const sum = weights.reduce((a, b) => a + b, 0);
  if (sum === 0) return weights.map(() => 0);
  const raw = weights.map((w) => (totalCents * w) / sum);
  const out = raw.map(Math.floor);
  const order = raw.map((r, i) => ({ i, rest: r - Math.floor(r) })).sort((a, b) => b.rest - a.rest || a.i - b.i);
  const left = totalCents - out.reduce((a, b) => a + b, 0);
  for (let k = 0; k < left; k++) out[order[k].i] += 1;
  return out;
}
