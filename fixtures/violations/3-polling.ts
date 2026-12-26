// expect: coffee/no-polling
export const start = (): unknown => setInterval(() => undefined, 1000);
