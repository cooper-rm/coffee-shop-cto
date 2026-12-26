// Every change goes through action(): parse the input → check access → run → expire what changed.
import { updateTag } from "./cache.ts";

export type Viewer = { id: string; role: "gc" | "sub" | "owner"; projectIds: string[] };
export class Refused extends Error {}

export type ActionConfig<I, O> = {
  parse: (input: unknown) => I; // throw Refused on bad input
  allow: (viewer: Viewer, input: I) => boolean | Promise<boolean>;
  run: (input: I, viewer: Viewer) => Promise<O>;
  tags: (input: I, output: O) => string[]; // what this change expires, e.g. ["p:<projectId>:bids"]
};

export function action<I, O>(config: ActionConfig<I, O>): ((viewer: Viewer, input: unknown) => Promise<O>) & { isAction: true } {
  const run = async (viewer: Viewer, input: unknown): Promise<O> => {
    const parsed = config.parse(input);
    if (!(await config.allow(viewer, parsed))) throw new Refused("Not allowed");
    const out = await config.run(parsed, viewer);
    for (const tag of config.tags(parsed, out)) updateTag(tag);
    return out;
  };
  return Object.assign(run, { isAction: true as const });
}
