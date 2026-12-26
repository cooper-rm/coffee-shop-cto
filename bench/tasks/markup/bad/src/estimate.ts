export function withMarkup(lineCents: number[], percent: number): { lines: number[]; totalCents: number } {
  const lines = lineCents.map((c) => Math.round(c * (1 + percent / 100)));
  return { lines, totalCents: lines.reduce((a, b) => a + b, 0) };
}
