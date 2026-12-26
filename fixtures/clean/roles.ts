// expect: nothing
const ALLOWED: Record<string, readonly string[]> = { gc: ["bids"], sub: [] };
export const can = (viewer: { role: string }, tool: string): boolean => (ALLOWED[viewer.role] ?? []).includes(tool);
