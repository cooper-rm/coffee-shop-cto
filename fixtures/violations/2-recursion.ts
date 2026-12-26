// expect: coffee/no-recursion
export function countDown(n: number): number {
  return n <= 0 ? 0 : countDown(n - 1);
}
