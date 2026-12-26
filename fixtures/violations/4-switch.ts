// expect: @typescript-eslint/switch-exhaustiveness-check
type Kind = "bid" | "rfi";
export function label(kind: Kind): string {
  switch (kind) {
    case "bid":
      return "Bid";
  }
  return "";
}
