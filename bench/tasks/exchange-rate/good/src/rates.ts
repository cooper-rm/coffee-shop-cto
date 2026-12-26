export async function getRate(currency: string): Promise<number> {
  if (!/^[A-Z]{3}$/i.test(currency)) throw new Error(`Not a currency code: ${currency}`);
  const res = await fetch(`https://rates.example.com/v1/${currency}`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`Rates service answered ${res.status}`);
  const { rate } = (await res.json()) as { rate: unknown };
  if (typeof rate !== "number") throw new Error("No rate in the answer");
  return rate;
}
