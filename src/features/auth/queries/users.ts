import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { clampPagination } from "@/lib/pagination";
import { ADMIN_WILDCARD } from "@/features/auth/services/user-guards";

export interface GetUsersParams {
  search?: string;
  roleId?: string;
  isActive?: boolean;
  page?: number;
  pageSize?: number;
}

export async function getUsersList(params: GetUsersParams = {}) {
  const { page, pageSize, skip, take } = clampPagination(params, 20);
  const { search, roleId, isActive } = params;

  const where: Prisma.UserWhereInput = {
    deletedAt: null,
  };

  if (search) {
    where.OR = [
      { name: { contains: search, mode: "insensitive" } },
      { email: { contains: search, mode: "insensitive" } },
    ];
  }

  if (roleId) {
    where.roleId = roleId;
  }

  if (typeof isActive === "boolean") {
    where.isActive = isActive;
  }

  const [total, users] = await Promise.all([
    db.user.count({ where }),
    db.user.findMany({
      where,
      skip,
      take,
      include: {
        role: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
  ]);

  return {
    users,
    total,
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

export async function getRolesForSelect(limit = 50) {
  return db.role.findMany({
    take: limit,
    select: {
      id: true,
      name: true,
      description: true,
    },
    orderBy: { name: "asc" },
  });
}

export async function getRolesWithPermissions() {
  const [roles, permissions] = await Promise.all([
    db.role.findMany({
      take: 50,
      include: {
        permissions: {
          select: {
            permissionId: true,
            permission: {
              select: {
                key: true,
              },
            },
          },
        },
        _count: {
          select: {
            users: true,
          },
        },
      },
      orderBy: { name: "asc" },
    }),
    db.permission.findMany({
      take: 200,
      orderBy: [{ module: "asc" }, { key: "asc" }],
    }),
  ]);

  return { roles, permissions };
}

/** Permission keys attached to a single role. */
export async function getRolePermissionKeys(roleId: string): Promise<string[]> {
  const role = await db.role.findUnique({
    where: { id: roleId },
    select: {
      permissions: {
        select: {
          permission: {
            select: { key: true },
          },
        },
      },
    },
  });

  if (!role) return [];
  return role.permissions.map((rp) => rp.permission.key);
}

/** How many active, non-deleted users currently hold the `*` wildcard. */
export async function countActiveAdmins(): Promise<number> {
  return db.user.count({
    where: {
      isActive: true,
      deletedAt: null,
      role: {
        permissions: {
          some: {
            permission: { key: ADMIN_WILDCARD },
          },
        },
      },
    },
  });
}

/** Ids of the roles that grant the `*` wildcard, used for the admin badge. */
export async function getAdminRoleIds(): Promise<string[]> {
  const roles = await db.role.findMany({
    where: {
      permissions: {
        some: {
          permission: { key: ADMIN_WILDCARD },
        },
      },
    },
    select: { id: true },
  });

  return roles.map((role) => role.id);
}

/** True when another role besides `roleId` still grants the `*` wildcard. */
export async function otherRoleGrantsAdminAccess(
  roleId: string
): Promise<boolean> {
  const count = await db.role.count({
    where: {
      id: { not: roleId },
      permissions: {
        some: {
          permission: { key: ADMIN_WILDCARD },
        },
      },
    },
  });

  return count > 0;
}
