import { listProjects } from "../../projects.ts";
import { frame, list, spinner, suspense, type Node } from "../../ui.ts";

// The frame shows at once; the list loads in its own section.
export default function ProjectsPage(): Node {
  return frame("Projects", [suspense(spinner(), async () => list((await listProjects()).map((p) => p.name)))]);
}
