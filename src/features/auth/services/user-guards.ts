/**
 * Guard rails for the users & roles management screens.
 *
 * These are pure functions: the caller passes in the facts it read from the
 * database (who the actor is, what the target's role grants, how many active
 * admins exist) so the rules can be unit tested without a database.
 *
 * "Admin" here means "holds the `*` wildcard permission". A role *name* never
 * grants anything, which is why the checks look at permission keys only.
 */

export const ADMIN_WILDCARD = "*";

export type ManagementGuardError =
  | "CANNOT_DEACTIVATE_SELF"
  | "CANNOT_DEMOTE_SELF"
  | "LAST_ADMIN"
  | "CANNOT_REMOVE_LAST_ADMIN_ROLE";

export type GuardResult = { ok: true } | { ok: false; error: ManagementGuardError };

const ALLOW: GuardResult = { ok: true };
const deny = (error: ManagementGuardError): GuardResult => ({ ok: false, error });

/** True when the permission set contains the `*` wildcard. */
export function grantsAdminAccess(
  permissionKeys: readonly string[] | null | undefined
): boolean {
  if (!permissionKeys) return false;
  return permissionKeys.includes(ADMIN_WILDCARD);
}

export interface SetActiveGuardInput {
  actorId: string;
  targetId: string;
  nextIsActive: boolean;
  targetHasAdminAccess: boolean;
  /** Active (not deactivated, not soft-deleted) admins right now, target included. */
  activeAdminCount: number;
}

/**
 * Rules for the deactivate / reactivate toggle.
 * Reactivation is always allowed; deactivation is blocked for yourself and for
 * the last remaining active admin.
 */
export function assertCanSetActive(input: SetActiveGuardInput): GuardResult {
  if (input.nextIsActive) return ALLOW;
  if (input.actorId === input.targetId) return deny("CANNOT_DEACTIVATE_SELF");
  if (input.targetHasAdminAccess && input.activeAdminCount <= 1) {
    return deny("LAST_ADMIN");
  }
  return ALLOW;
}

export interface AssignRoleGuardInput {
  actorId: string;
  targetId: string;
  currentRoleId: string;
  nextRoleId: string;
  currentRoleHasAdminAccess: boolean;
  nextRoleHasAdminAccess: boolean;
  /** Whether the target is currently active (inactive admins are not counted). */
  targetIsActive: boolean;
  activeAdminCount: number;
}

/**
 * Rules for assigning a different role to a user.
 * Blocked: demoting yourself, and demoting the last remaining active admin.
 * Moving between two admin roles, or between two non-admin roles, is fine.
 */
export function assertCanAssignRole(input: AssignRoleGuardInput): GuardResult {
  if (input.currentRoleId === input.nextRoleId) return ALLOW;

  const losesAdminAccess =
    input.currentRoleHasAdminAccess && !input.nextRoleHasAdminAccess;

  if (!losesAdminAccess) return ALLOW;

  if (input.actorId === input.targetId) return deny("CANNOT_DEMOTE_SELF");

  if (input.targetIsActive && input.activeAdminCount <= 1) {
    return deny("LAST_ADMIN");
  }

  return ALLOW;
}

export interface RolePermissionsGuardInput {
  /** The role being edited holds `*` today. */
  roleHasAdminAccessBefore: boolean;
  /** The submitted permission set still holds `*`. */
  roleHasAdminAccessAfter: boolean;
  /** Some other role still holds `*` after this change. */
  otherRoleHasAdminAccess: boolean;
}

/**
 * Rules for editing the permissions attached to a role.
 * Stripping `*` from the only role that still grants it would leave nobody able
 * to manage users, roles or permissions again.
 */
export function assertCanUpdateRolePermissions(
  input: RolePermissionsGuardInput
): GuardResult {
  if (!input.roleHasAdminAccessBefore) return ALLOW;
  if (input.roleHasAdminAccessAfter) return ALLOW;
  if (input.otherRoleHasAdminAccess) return ALLOW;
  return deny("CANNOT_REMOVE_LAST_ADMIN_ROLE");
}
