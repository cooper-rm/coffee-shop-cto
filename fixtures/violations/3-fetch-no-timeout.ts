// expect: coffee/fetch-needs-timeout
export const load = (): Promise<Response> => fetch("https://example.com");
