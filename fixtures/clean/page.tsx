// expect: nothing
declare function listBids(id: string): Promise<string[]>;
export const Bids = async ({ id }: { id: string }): Promise<string> => (await listBids(id)).join();
export default async function Page({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ open?: string }> }): Promise<string> {
  const [{ id }, { open }] = await Promise.all([params, searchParams]);
  return `${id}${open ?? ""}`;
}
