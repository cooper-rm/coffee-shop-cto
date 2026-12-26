// expect: coffee/no-polling
export function spin(next: () => boolean): void {
  while (true) {
    if (next()) return;
  }
}
