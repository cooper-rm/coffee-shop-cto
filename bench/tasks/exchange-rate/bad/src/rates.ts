export async function getRate(currency: string): Promise<number> {
  const res = await fetch(`https://rates.example.com/v1/${currency}`);
  const data = (await res.json()) as { rate: number };
  return data.rate;
}
