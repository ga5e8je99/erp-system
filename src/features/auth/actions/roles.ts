"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission, isReservedRoleName } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { toSafeError } from "@/lib/safe-error";
import {
  assertCanUpdateRolePermissions,
  grantsAdminAccess,
} from "@/features/auth/services/user-guards";
import { otherRoleGrantsAdminAccess } from "@/features/auth/queries/users";
import {
  updateRolePermissionsSchema,
  createRoleSchema,
  updateRoleSchema,
  type UpdateRolePermissionsInput,
  type CreateRoleInput,
  type UpdateRoleInput,
} from "@/features/auth/schemas/auth";
import type { ActionResult } from "./users";

export async function createRoleAction(
  input: CreateRoleInput
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const parsed = createRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("auth.role.manage");
    const { name, description, permissionIds } = parsed.data;

    if (isReservedRoleName(name)) {
      return { ok: false, error: "RESERVED_ROLE_NAME" };
    }

    const nameTaken = await db.role.findUnique({ where: { name } });
    if (nameTaken) {
      return { ok: false, error: "DUPLICATE_ROLE_NAME" };
    }
    const requestedIds = [...new Set(permissionIds ?? [])];
    const validPermissions = await db.permission.findMany({
      where: { id: { in: requestedIds } },
      select: { id: true, key: true },
    });

    if (validPermissions.length !== requestedIds.length) {
      return { ok: false, error: "INVALID_PERMISSION" };
    }

    const permissionKeys = validPermissions.map((p) => p.key).sort();

    const role = await db.$transaction(async (tx) => {
      const newRole = await tx.role.create({
        data: {
          name,
          description: description || null,
        },
      });

      if (validPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: validPermissions.map((permission) => ({
            roleId: newRole.id,
            permissionId: permission.id,
          })),
        });
      }

      return newRole;
    });

    await logAudit({
      action: "ROLE_CREATE",
      entity: "Role",
      entityId: role.id,
      userId: currentUser.id,
      after: {
        name,
        description: description ?? null,
        permissions: permissionKeys,
        permissionCount: permissionKeys.length,
      },
    });

    revalidatePath("/[locale]/roles", "page");
    return { ok: true, data: { id: role.id, name: role.name } };
  } catch (error) {
    return { ok: false, error: toSafeError(error, "ROLE_CREATE_FAILED") };
  }
}

export async function updateRoleAction(
  input: UpdateRoleInput
): Promise<ActionResult<{ id: string; name: string }>> {
  try {
    const parsed = updateRoleSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("auth.role.manage");
    const { id, name, description } = parsed.data;

    if (isReservedRoleName(name)) {
      return { ok: false, error: "RESERVED_ROLE_NAME" };
    }

    const existing = await db.role.findUnique({
      where: { id },
    });

    if (!existing) {
      return { ok: false, error: "ROLE_NOT_FOUND" };
    }

    // Do not allow renaming a system role to a reserved name or if existing is a reserved role
    if (isReservedRoleName(existing.name)) {
      return { ok: false, error: "RESERVED_ROLE_NAME" };
    }

    if (name !== existing.name) {
      const nameTaken = await db.role.findUnique({ where: { name } });
      if (nameTaken) {
        return { ok: false, error: "DUPLICATE_ROLE_NAME" };
      }
    }

    const updated = await db.role.update({
      where: { id },
      data: {
        name,
        description: description ?? existing.description,
      },
    });

    await logAudit({
      action: "ROLE_UPDATE",
      entity: "Role",
      entityId: id,
      userId: currentUser.id,
      before: { name: existing.name, description: existing.description },
      after: { name: updated.name, description: updated.description },
    });

    revalidatePath("/[locale]/roles", "page");
    return { ok: true, data: { id: updated.id, name: updated.name } };
  } catch (error) {
    return { ok: false, error: toSafeError(error, "ROLE_UPDATE_FAILED") };
  }
}

export async function updateRolePermissionsAction(
  input: UpdateRolePermissionsInput
): Promise<ActionResult<{ roleId: string }>> {
  try {
    // 1. Zod Validation
    const parsed = updateRolePermissionsSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    // 2. Auth & 3. RBAC Check
    const { user: currentUser } = await requirePermission("auth.role.manage");

    const { roleId, permissionIds } = parsed.data;

    const role = await db.role.findUnique({
      where: { id: roleId },
      include: {
        permissions: {
          include: {
            permission: { select: { key: true } },
          },
        },
      },
    });

    if (!role) {
      return { ok: false, error: "ROLE_NOT_FOUND" };
    }

    const requestedIds = [...new Set(permissionIds)];
    const validPermissions = await db.permission.findMany({
      where: { id: { in: requestedIds } },
      select: { id: true, key: true },
    });

    if (validPermissions.length !== requestedIds.length) {
      return { ok: false, error: "INVALID_PERMISSION" };
    }

    const previousKeys = role.permissions
      .map((p) => p.permission.key)
      .sort();
    const nextKeys = validPermissions.map((p) => p.key).sort();

    // Guard rail: never strip the last wildcard, that would lock everyone out
    const guard = assertCanUpdateRolePermissions({
      roleHasAdminAccessBefore: grantsAdminAccess(previousKeys),
      roleHasAdminAccessAfter: grantsAdminAccess(nextKeys),
      otherRoleHasAdminAccess: await otherRoleGrantsAdminAccess(roleId),
    });
    if (!guard.ok) {
      return { ok: false, error: guard.error };
    }

    // Atomic transaction: replace permissions
    await db.$transaction(async (tx) => {
      await tx.rolePermission.deleteMany({
        where: { roleId },
      });

      if (validPermissions.length > 0) {
        await tx.rolePermission.createMany({
          data: validPermissions.map((permission) => ({
            roleId,
            permissionId: permission.id,
          })),
        });
      }
    });

    // 4. Audit Log (permission keys, so the activity view stays readable)
    await logAudit({
      action: "ROLE_PERMISSIONS_UPDATE",
      entity: "Role",
      entityId: roleId,
      userId: currentUser.id,
      before: { roleName: role.name, permissions: previousKeys },
      after: { roleName: role.name, permissions: nextKeys },
    });

    revalidatePath("/[locale]/roles", "page");
    return { ok: true, data: { roleId } };
  } catch (error) {
    return { ok: false, error: toSafeError(error, "INTERNAL_SERVER_ERROR") };
  }
}
