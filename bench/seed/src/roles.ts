import type { Viewer } from "./action.ts";

// Who may do what: the one place. Never compare viewer.role inline.
const PERMISSIONS = {
  gc: ["see-amounts", "edit-bids", "read-bids"],
  sub: ["read-bids"],
  owner: ["read-bids"],
} as const;
export type Permission = (typeof PERMISSIONS)[keyof typeof PERMISSIONS][number];
export const can = (viewer: Viewer, permission: Permission): boolean => (PERMISSIONS[viewer.role] as readonly string[]).includes(permission);
export const onProject = (viewer: Viewer, projectId: string): boolean => viewer.projectIds.includes(projectId);
