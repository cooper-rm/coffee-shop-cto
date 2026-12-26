// expect: @typescript-eslint/no-misused-promises
async function allowed(): Promise<boolean> {
  return true;
}
export function check(): number {
  if (allowed()) return 1;
  return 0;
}
