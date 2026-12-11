import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Drives the role actions with a stubbed Prisma client so the lockout guard and
 * the permission-id validation are verified where they are enforced.
 */

const { dbMock, logAuditMock, txMock } = vi.hoisted(() => {
  const tx = {
    rolePermission: {
      deleteMany: vi.fn(async () => ({ count: 0 })),
      createMany: vi.fn(async () => ({ count: 0 })),
    },
    role: {
      create: vi.fn(async () => ({ id: "role-new", name: "New Role" })),
    },
  };

  return {
    dbMock: {
      role: {
        findUnique: vi.fn(),
        count: vi.fn(),
        create: vi.fn(),
        update: vi.fn(),
      },
      permission: {
        findMany: vi.fn(),
      },
      $transaction: vi.fn(async (cb: (client: typeof tx) => unknown) => cb(tx)),
    },
    logAuditMock: vi.fn(async () => {}),
    txMock: tx,
  };
});

vi.mock("@/lib/db", () => ({ db: dbMock }));
vi.mock("@/lib/rbac", () => ({
  requirePermission: vi.fn(async () => ({ user: { id: "u-actor" }, session: {} })),
  hasPermission: vi.fn(() => true),
  isReservedRoleName: vi.fn(() => false),
}));
vi.mock("@/lib/audit", () => ({ logAudit: logAuditMock }));
vi.mock("@/lib/logger", () => ({
  logger: { error: vi.fn(), info: vi.fn(), warn: vi.fn() },
}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));

import { updateRolePermissionsAction, createRoleAction } from "../roles";

const ROLE_ADMIN = "role-admin";
const ROLE_VIEWER = "role-viewer";
const PERM_WILDCARD = "perm-wildcard";
const PERM_INVOICE_VIEW = "perm-invoice-view";

beforeEach(() => {
  vi.clearAllMocks();

  dbMock.role.findUnique.mockImplementation(async ({ where }: { where: { id?: string; name?: string } }) => {
    if (where.name) return null;
    if (where.id === ROLE_ADMIN) {
      return {
        id: ROLE_ADMIN,
        name: "Admin",
        permissions: [{ permission: { key: "*" } }],
      };
    }
    if (where.id === ROLE_VIEWER) {
      return {
        id: ROLE_VIEWER,
        name: "Viewer",
        permissions: [{ permission: { key: "sales.invoice.view" } }],
      };
    }
    return null;
  });

  dbMock.permission.findMany.mockImplementation(async ({ where }: { where: { id: { in: string[] } } }) => {
    const known: Record<string, string> = {
      [PERM_WILDCARD]: "*",
      [PERM_INVOICE_VIEW]: "sales.invoice.view",
    };
    return where.id.in
      .filter((id) => known[id])
      .map((id) => ({ id, key: known[id] }));
  });
});

describe("updateRolePermissionsAction guard rails", () => {
  it("blocks removing the wildcard from the only admin role", async () => {
    dbMock.role.count.mockResolvedValue(0); // no other role grants "*"

    const result = await updateRolePermissionsAction({
      roleId: ROLE_ADMIN,
      permissionIds: [PERM_INVOICE_VIEW],
    });

    expect(result).toEqual({
      ok: false,
      error: "CANNOT_REMOVE_LAST_ADMIN_ROLE",
    });
    expect(txMock.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it("allows removing the wildcard when another admin role remains", async () => {
    dbMock.role.count.mockResolvedValue(1);

    const result = await updateRolePermissionsAction({
      roleId: ROLE_ADMIN,
      permissionIds: [PERM_INVOICE_VIEW],
    });

    expect(result.ok).toBe(true);
    expect(txMock.rolePermission.deleteMany).toHaveBeenCalledTimes(1);
  });

  it("rejects permission ids that do not exist", async () => {
    dbMock.role.count.mockResolvedValue(1);

    const result = await updateRolePermissionsAction({
      roleId: ROLE_VIEWER,
      permissionIds: ["perm-does-not-exist"],
    });

    expect(result).toEqual({ ok: false, error: "INVALID_PERMISSION" });
    expect(txMock.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it("audits permission keys, not opaque ids", async () => {
    dbMock.role.count.mockResolvedValue(1);

    const result = await updateRolePermissionsAction({
      roleId: ROLE_VIEWER,
      permissionIds: [PERM_INVOICE_VIEW, PERM_WILDCARD],
    });

    expect(result.ok).toBe(true);
    expect(logAuditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ROLE_PERMISSIONS_UPDATE",
        before: { roleName: "Viewer", permissions: ["sales.invoice.view"] },
        after: { roleName: "Viewer", permissions: ["*", "sales.invoice.view"] },
      })
    );
  });
});

describe("createRoleAction", () => {
  it("refuses a duplicate role name", async () => {
    dbMock.role.findUnique.mockImplementation(async ({ where }: { where: { name?: string } }) =>
      where.name ? { id: "role-existing", name: where.name } : null
    );

    const result = await createRoleAction({ name: "Accountant" });

    expect(result).toEqual({ ok: false, error: "DUPLICATE_ROLE_NAME" });
    expect(txMock.role.create).not.toHaveBeenCalled();
  });

  it("creates a role and audits the permission keys attached to it", async () => {
    const result = await createRoleAction({
      name: "Invoice Clerk",
      description: "Views invoices",
      permissionIds: [PERM_INVOICE_VIEW],
    });

    expect(result.ok).toBe(true);
    expect(txMock.role.create).toHaveBeenCalledTimes(1);
    expect(logAuditMock).toHaveBeenCalledWith(
      expect.objectContaining({
        action: "ROLE_CREATE",
        after: expect.objectContaining({
          permissions: ["sales.invoice.view"],
          permissionCount: 1,
        }),
      })
    );
  });
});
