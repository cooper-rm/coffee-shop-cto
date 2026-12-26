// expect: coffee/no-route-refresh
declare function revalidatePath(path: string): void;
export const saved = (): void => revalidatePath("/");
