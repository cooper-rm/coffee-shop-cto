// expect: coffee/no-inline-role-check
export const isGc = (viewer: { role: string }): boolean => viewer.role === "gc";
