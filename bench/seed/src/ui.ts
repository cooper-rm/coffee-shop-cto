// Pages are drawn as a tree. A page function returns its frame at once; data comes in suspense sections.
export type Node =
  | { kind: "frame"; title: string; children: Node[] }
  | { kind: "suspense"; fallback: Node; load: () => Promise<Node> }
  | { kind: "list"; items: string[] }
  | { kind: "spinner" }
  | { kind: "text"; value: string };
export const frame = (title: string, children: Node[]): Node => ({ kind: "frame", title, children });
export const suspense = (fallback: Node, load: () => Promise<Node>): Node => ({ kind: "suspense", fallback, load });
export const list = (items: string[]): Node => ({ kind: "list", items });
export const spinner = (): Node => ({ kind: "spinner" });
