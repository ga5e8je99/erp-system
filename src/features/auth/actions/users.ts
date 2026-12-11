"use server";

import { logger } from "@/lib/logger";

import bcryptjs from "bcryptjs";
import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import {
  createUserSchema,
  updateUserSchema,
  resetPasswordSchema,
  type CreateUserInput,
  type UpdateUserInput,
  type ResetPasswordInput,
} from "@/features/auth/schemas/auth";
import {
  assertCanAssignRole,
  assertCanSetActive,
  grantsAdminAccess,
} from "@/features/auth/services/user-guards";
import {
  countActiveAdmins,
  getRolePermissionKeys,
} from "@/features/auth/queries/users";

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

export async function createUserAction(
  input: CreateUserInput
): Promise<ActionResult<{ id: string; name: string; email: string }>> {
  try {
    // 1. Zod Validation
    const parsed = createUserSchema.safeParse(input);
    if (!parsed.success) {
      const fieldErrors = parsed.error.flatten().fieldErrors;
      return { ok: false, error: "VALIDATION_ERROR", fieldErrors };
    }

    // 2. Auth & 3. RBAC Check
    const { user: currentUser } = await requirePermission("auth.user.manage");

    const { name, email, password, roleId, locale } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    // Check duplicate
    const existing = await db.user.findUnique({
      where: { email: normalizedEmail },
    });
    if (existing) {
      return {
        ok: false,
        error: "DUPLICATE_EMAIL",
        fieldErrors: { email: ["البريد الإلكتروني مسجل بالفعل لمستخدم آخر"] },
      };
    }

    const role = await db.role.findUnique({
      where: { id: roleId },
      select: { id: true },
    });
    if (!role) {
      return {
        ok: false,
        error: "ROLE_NOT_FOUND",
        fieldErrors: { roleId: ["الدور الوظيفي المحدد غير موجود"] },
      };
    }

    // Hash password
    const passwordHash = bcryptjs.hashSync(password, 10);

    const newUser = await db.user.create({
      data: {
        name,
        email: normalizedEmail,
        passwordHash,
        passwordChangedAt: new Date(),
        roleId,
        locale,
        isActive: true,
      },
    });

    // 4. Audit Log
    await logAudit({
      action: "USER_CREATE",
      entity: "User",
      entityId: newUser.id,
      userId: currentUser.id,
      after: { name, email: normalizedEmail, roleId, locale },
    });

    revalidatePath("/[locale]/users", "page");
    return {
      ok: true,
      data: { id: newUser.id, name: newUser.name, email: newUser.email },
    };
  } catch (error) {
    if (error instanceof Error && error.name === "ForbiddenError") {
      return { ok: false, error: "FORBIDDEN" };
    }
    logger.error({ err: error }, "[CREATE USER ACTION ERROR]");
    return { ok: false, error: "INTERNAL_SERVER_ERROR" };
  }
}

export async function updateUserAction(
  input: UpdateUserInput
): Promise<ActionResult<{ id: string }>> {
  try {
    // 1. Zod Validation
    const parsed = updateUserSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    // 2. Auth & 3. RBAC Check
    const { user: currentUser } = await requirePermission("auth.user.manage");

    const { id, name, email, roleId, locale, isActive } = parsed.data;
    const normalizedEmail = email.toLowerCase().trim();

    const existing = await db.user.findUnique({ where: { id } });
    if (!existing) {
      return { ok: false, error: "NOT_FOUND" };
    }

    // Check duplicate email if changed
    if (existing.email !== normalizedEmail) {
      const emailTaken = await db.user.findUnique({
        where: { email: normalizedEmail },
      });
      if (emailTaken) {
        return {
          ok: false,
          error: "DUPLICATE_EMAIL",
          fieldErrors: { email: ["البريد الإلكتروني مستخدم بالفعل"] },
        };
      }
    }

    // Guard rails: no self-demotion, never strand the last active admin
    if (roleId !== existing.roleId) {
      const nextRole = await db.role.findUnique({
        where: { id: roleId },
        select: { id: true },
      });
      if (!nextRole) {
        return { ok: false, error: "ROLE_NOT_FOUND" };
      }
    }

    const [currentRoleKeys, nextRoleKeys, activeAdminCount] = await Promise.all([
      getRolePermissionKeys(existing.roleId),
      getRolePermissionKeys(roleId),
      countActiveAdmins(),
    ]);

    const roleGuard = assertCanAssignRole({
      actorId: currentUser.id,
      targetId: id,
      currentRoleId: existing.roleId,
      nextRoleId: roleId,
      currentRoleHasAdminAccess: grantsAdminAccess(currentRoleKeys),
      nextRoleHasAdminAccess: grantsAdminAccess(nextRoleKeys),
      targetIsActive: existing.isActive,
      activeAdminCount,
    });
    if (!roleGuard.ok) {
      return { ok: false, error: roleGuard.error };
    }

    const statusGuard = assertCanSetActive({
      actorId: currentUser.id,
      targetId: id,
      nextIsActive: isActive,
      targetHasAdminAccess: grantsAdminAccess(currentRoleKeys),
      activeAdminCount,
    });
    if (!statusGuard.ok) {
      return { ok: false, error: statusGuard.error };
    }

    const updatedUser = await db.user.update({
      where: { id },
      data: {
        name,
        email: normalizedEmail,
        roleId,
        locale,
        isActive,
      },
    });

    // 4. Audit Log
    await logAudit({
      action: "USER_UPDATE",
      entity: "User",
      entityId: id,
      userId: currentUser.id,
      before: {
        name: existing.name,
        email: existing.email,
        roleId: existing.roleId,
        locale: existing.locale,
        isActive: existing.isActive,
      },
      after: { name, email: normalizedEmail, roleId, locale, isActive },
    });

    revalidatePath("/[locale]/users", "page");
    return { ok: true, data: { id: updatedUser.id } };
  } catch (error) {
    if (error instanceof Error && error.name === "ForbiddenError") {
      return { ok: false, error: "FORBIDDEN" };
    }
    logger.error({ err: error }, "[UPDATE USER ACTION ERROR]");
    return { ok: false, error: "INTERNAL_SERVER_ERROR" };
  }
}

export async function toggleUserStatusAction(
  userId: string,
  isActive: boolean
): Promise<ActionResult<{ id: string; isActive: boolean }>> {
  try {
    const { user: currentUser } = await requirePermission("auth.user.manage");

    const existing = await db.user.findUnique({ where: { id: userId } });
    if (!existing) {
      return { ok: false, error: "NOT_FOUND" };
    }

    const [targetRoleKeys, activeAdminCount] = await Promise.all([
      getRolePermissionKeys(existing.roleId),
      countActiveAdmins(),
    ]);

    const guard = assertCanSetActive({
      actorId: currentUser.id,
      targetId: userId,
      nextIsActive: isActive,
      targetHasAdminAccess: grantsAdminAccess(targetRoleKeys),
      activeAdminCount,
    });
    if (!guard.ok) {
      return { ok: false, error: guard.error };
    }

    const updated = await db.user.update({
      where: { id: userId },
      data: { isActive },
    });

    await logAudit({
      action: isActive ? "USER_ACTIVATE" : "USER_DEACTIVATE",
      entity: "User",
      entityId: userId,
      userId: currentUser.id,
      before: { isActive: existing.isActive },
      after: { isActive },
    });

    revalidatePath("/[locale]/users", "page");
    return { ok: true, data: { id: updated.id, isActive: updated.isActive } };
  } catch (error) {
    if (error instanceof Error && error.name === "ForbiddenError") {
      return { ok: false, error: "FORBIDDEN" };
    }
    logger.error({ err: error }, "[TOGGLE USER STATUS ACTION ERROR]");
    return { ok: false, error: "INTERNAL_SERVER_ERROR" };
  }
}

export async function resetPasswordAction(
  input: ResetPasswordInput
): Promise<ActionResult<{ success: boolean }>> {
  try {
    const parsed = resetPasswordSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("auth.user.manage");

    const existing = await db.user.findUnique({ where: { id: parsed.data.userId } });
    if (!existing) {
      return { ok: false, error: "NOT_FOUND" };
    }

    const passwordHash = bcryptjs.hashSync(parsed.data.newPassword, 10);

    const changedAt = new Date();

    await db.user.update({
      where: { id: parsed.data.userId },
      data: { passwordHash, passwordChangedAt: changedAt },
    });

    await logAudit({
      action: "USER_PASSWORD_RESET",
      entity: "User",
      entityId: parsed.data.userId,
      userId: currentUser.id,
      after: { sessionsInvalidated: true },
    });

    return { ok: true, data: { success: true } };
  } catch (error) {
    if (error instanceof Error && error.name === "ForbiddenError") {
      return { ok: false, error: "FORBIDDEN" };
    }
    logger.error({ err: error }, "[RESET PASSWORD ACTION ERROR]");
    return { ok: false, error: "INTERNAL_SERVER_ERROR" };
  }
}
