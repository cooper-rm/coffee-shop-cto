// expect: @typescript-eslint/no-floating-promises
async function save(): Promise<void> {}
export function go(): void {
  save();
}
