// Live updates: publish a typed change on a topic; subscribers get it at once. Returns an unsubscribe.
// Topics are "p:<projectId>:<tool>", e.g. "p:p1:messages"; a save that creates a message publishes { topic, id, kind: "created" }.
export type Change = { topic: string; id: string; kind: "created" | "updated" | "archived" };
const subscribers = new Map<string, Set<(c: Change) => void>>();
export function subscribe(topic: string, onChange: (c: Change) => void): () => void {
  const set = subscribers.get(topic) ?? new Set();
  set.add(onChange);
  subscribers.set(topic, set);
  return () => set.delete(onChange);
}
export function publish(change: Change): void {
  for (const fn of subscribers.get(change.topic) ?? []) fn(change);
}
