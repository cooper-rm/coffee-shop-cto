// expect: coffee/no-async-page
declare function listBids(id: string): Promise<string[]>;
export default async function Page({ params }: { params: Promise<{ id: string }> }): Promise<string> {
  const { id } = await params;
  return (await listBids(id)).join();
}
