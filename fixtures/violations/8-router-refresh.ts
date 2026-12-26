// expect: coffee/no-route-refresh
declare const router: { refresh(): void };
export const saved = (): void => router.refresh();
