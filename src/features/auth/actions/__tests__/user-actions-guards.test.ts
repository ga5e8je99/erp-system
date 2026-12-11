import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * These tests drive the real server actions with a stubbed Prisma client, so
 * the guard rails are verified where they are actually enforced: the action,
 * not only the pure rule functions.
 */

const { dbMock, logAuditMock, requirePermissionMock } = vi.hoisted(() => ({
  dbMock: {
    user: {
      findUnique: vi.fn(),
      update: vi.fn(),
      count: vi.fn(),
    },
    role: {
      findUnique: vi.fn(),
    },
  },
  logAuditMock: vi.fn(async () => {}),
  requirePermissionMock: vi.fn(async () => ({
    user: { id: "u-actor" },
    session: {},
  })),
}));

vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("@/lib/rbac", () => ({
  requirePermission: requirePermissionMock,
  hasPermission: vi.fn(() => true),
  isReservedRoleName: vi.fn(() => false),
}));
vi.mock("@/lib/audit", () => ({ logAudit: logAuditMock }));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateUserAction, toggleUserStatusAction } from "../users";

const ADMIN_ROLE = "role-admin";
const SALES_ROLE = "role-sales";

function mockRoles(keysByRole: Record<string, string[]>) {
  dbMock.role.findUnique.mockImplementation(async ({ where }: { where: { id: string } }) => {
    if (!(where.id in keysByRole)) return null;
    return {
      id: where.id,
      permissions: keysByRole[where.id].map((key) => ({ permission: { key } })),
    };
  });
}

function mockExistingUser(overrides: Partial<{ id: string; roleId: string; isActive: boolean }> = {}) {
  const user = {
    id: "u-target",
    name: "Target User",
    email: "target@example.test",
    roleId: SALES_ROLE,
    locale: "ar",
    isActive: true,
    ...overrides,
  };

  dbMock.user.findUnique.mockImplementation(async ({ where }: { where: Record<string, string> }) => {
    if (where.id) return user.id === where.id ? user : null;
    return null;
  });

  return user;
}

const validUpdate = {
  name: "Target User",
  email: "target@example.test",
  locale: "ar" as const,
  isActive: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  mockRoles({ [ADMIN_ROLE]: ["*"], [SALES_ROLE]: ["sales.invoice.view"] });
  dbMock.user.update.mockImplementation(async ({ where }: { where: { id: string } }) => ({
    id: where.id,
    isActive: true,
  }));
  dbMock.user.count.mockResolvedValue(2);
});

describe("updateUserAction guard rails", () => {
  it("blocks demoting yourself out of an admin role", async () => {
    mockExistingUser({ id: "u-actor", roleId: ADMIN_ROLE });

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-actor",
      roleId: SALES_ROLE,
    });

    expect(result).toEqual({ ok: false, error: "CANNOT_DEMOTE_SELF" });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it("blocks demoting the last active admin", async () => {
    mockExistingUser({ id: "u-target", roleId: ADMIN_ROLE });
    dbMock.user.count.mockResolvedValue(1);

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-target",
      roleId: SALES_ROLE,
    });

    expect(result).toEqual({ ok: false, error: "LAST_ADMIN" });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it("allows demoting an admin while another active admin remains", async () => {
    mockExistingUser({ id: "u-target", roleId: ADMIN_ROLE });
    dbMock.user.count.mockResolvedValue(2);

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-target",
      roleId: SALES_ROLE,
    });

    expect(result.ok).toBe(true);
    expect(dbMock.user.update).toHaveBeenCalledTimes(1);
  });

  it("blocks deactivating yourself through the edit form", async () => {
    mockExistingUser({ id: "u-actor", roleId: ADMIN_ROLE });

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-actor",
      roleId: ADMIN_ROLE,
      isActive: false,
    });

    expect(result).toEqual({ ok: false, error: "CANNOT_DEACTIVATE_SELF" });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it("records before and after in the audit trail", async () => {
    mockExistingUser({ id: "u-target", roleId: SALES_ROLE });

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-target",
      roleId: SALES_ROLE,
      name: "Renamed User",
    });

    expect(result.ok).toBe(true);
    expect(logAuditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "USER_UPDATE",
        entity: "User",
        entityId: "u-target",
        before: expect.objectContaining({ name: "Target User" }),
        after: expect.objectContaining({ name: "Renamed User" }),
      })
    );
  });

  it("rejects an unknown role before touching the user", async () => {
    mockExistingUser({ id: "u-target", roleId: SALES_ROLE });

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-target",
      roleId: "role-ghost",
    });

    expect(result).toEqual({ ok: false, error: "ROLE_NOT_FOUND" });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it("rejects an empty role selection", async () => {
    mockExistingUser({ id: "u-target", roleId: SALES_ROLE });

    const result = await updateUserAction({
      ...validUpdate,
      id: "u-target",
      roleId: "",
    });

    expect(result.ok).toBe(false);
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });
});

describe("toggleUserStatusAction guard rails", () => {
  it("blocks deactivating your own account", async () => {
    mockExistingUser({ id: "u-actor", roleId: ADMIN_ROLE });

    const result = await toggleUserStatusAction("u-actor", false);

    expect(result).toEqual({ ok: false, error: "CANNOT_DEACTIVATE_SELF" });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it("blocks deactivating the last active admin", async () => {
    mockExistingUser({ id: "u-target", roleId: ADMIN_ROLE });
    dbMock.user.count.mockResolvedValue(1);

    const result = await toggleUserStatusAction("u-target", false);

    expect(result).toEqual({ ok: false, error: "LAST_ADMIN" });
    expect(dbMock.user.update).not.toHaveBeenCalled();
  });

  it("allows deactivating a non-admin user", async () => {
    mockExistingUser({ id: "u-target", roleId: SALES_ROLE });
    dbMock.user.count.mockResolvedValue(1);

    const result = await toggleUserStatusAction("u-target", false);

    expect(result.ok).toBe(true);
    expect(logAuditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "USER_DEACTIVATE",
        before: { isActive: true },
        after: { isActive: false },
      })
    );
  });

  it("always allows reactivation", async () => {
    mockExistingUser({ id: "u-target", roleId: SALES_ROLE, isActive: false });

    const result = await toggleUserStatusAction("u-target", true);

    expect(result.ok).toBe(true);
  });
});

describe("resetPasswordAction", () => {
  it("bumps passwordChangedAt so existing sessions become stale", async () => {
    const { resetPasswordAction } = await import("../users");
    mockExistingUser({ id: "u-target", roleId: SALES_ROLE });

    const result = await resetPasswordAction({
      userId: "u-target",
      newPassword: "a-new-password",
    });

    expect(result.ok).toBe(true);

    const updateArg = dbMock.user.update.mock.calls[0][0];
    expect(updateArg.where).toEqual({ id: "u-target" });
    expect(updateArg.data.passwordChangedAt).toBeInstanceOf(Date);
    expect(updateArg.data.passwordHash).toBeTruthy();
    expect(updateArg.data.passwordHash).not.toContain("a-new-password");

    expect(logAuditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "USER_PASSWORD_RESET",
        entityId: "u-target",
        after: { sessionsInvalidated: true },
      })
    );
  });
});
