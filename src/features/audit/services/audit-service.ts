import { db } from "@/lib/db";
import { Prisma } from "@prisma/client";
import { clampPagination } from "@/lib/pagination";
import { auditEntityLookupType } from "@/features/audit/services/audit-labels";

export interface AuditLogFilters {
  page?: number;
  pageSize?: number;
  userId?: string;
  entity?: string;
  action?: string;
  dateFrom?: string;
  dateTo?: string;
  search?: string;
}

export async function getAuditLogs(filters: AuditLogFilters = {}) {
  const { page, pageSize, skip, take } = clampPagination(filters, 20);

  const where: Prisma.AuditLogWhereInput = {};

  if (filters.userId && filters.userId !== "all") {
    where.userId = filters.userId;
  }

  if (filters.entity && filters.entity !== "all") {
    where.entity = filters.entity;
  }

  if (filters.action && filters.action !== "all") {
    where.action = filters.action;
  }

  if (filters.dateFrom || filters.dateTo) {
    where.createdAt = {};
    if (filters.dateFrom) {
      where.createdAt.gte = new Date(filters.dateFrom);
    }
    if (filters.dateTo) {
      const to = new Date(filters.dateTo);
      to.setHours(23, 59, 59, 999);
      where.createdAt.lte = to;
    }
  }

  if (filters.search) {
    const q = filters.search.trim();
    where.OR = [
      { entity: { contains: q, mode: "insensitive" } },
      { entityId: { contains: q, mode: "insensitive" } },
      { action: { contains: q, mode: "insensitive" } },
      { ip: { contains: q, mode: "insensitive" } },
      { user: { name: { contains: q, mode: "insensitive" } } },
      { user: { email: { contains: q, mode: "insensitive" } } },
    ];
  }

  const [total, logs] = await Promise.all([
    db.auditLog.count({ where }),
    db.auditLog.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: {
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
      },
    }),
  ]);

  const targetLabels = await resolveTargetLabels(logs);

  return {
    logs: logs.map((log) => ({
      ...log,
      targetLabel: targetLabels.get(`${log.entity}:${log.entityId}`) ?? null,
    })),
    pagination: {
      total,
      page,
      pageSize,
      totalPages: Math.ceil(total / pageSize),
    },
  };
}

/**
 * Audit rows store a user or role id as `entityId`, and login events store the
 * email instead. Resolve those to readable names for the activity view.
 */
async function resolveTargetLabels(
  logs: { entity: string; entityId: string }[]
): Promise<Map<string, string>> {
  const userIds = new Set<string>();
  const roleIds = new Set<string>();

  for (const log of logs) {
    const type = auditEntityLookupType(log.entity);
    if (type === "user") userIds.add(log.entityId);
    if (type === "role") roleIds.add(log.entityId);
  }

  const labels = new Map<string, string>();

  if (userIds.size > 0) {
    const users = await db.user.findMany({
      where: {
        OR: [{ id: { in: [...userIds] } }, { email: { in: [...userIds] } }],
      },
      select: { id: true, email: true, name: true },
    });

    for (const user of users) {
      const label = user.name || user.email;
      labels.set(`User:${user.id}`, label);
      labels.set(`User:${user.email}`, label);
    }
  }

  if (roleIds.size > 0) {
    const roles = await db.role.findMany({
      where: { id: { in: [...roleIds] } },
      select: { id: true, name: true },
    });

    for (const role of roles) {
      labels.set(`Role:${role.id}`, role.name);
    }
  }

  return labels;
}

export async function getAuditFilterOptions() {
  const [users, distinctEntities, distinctActions] = await Promise.all([
    db.user.findMany({
      take: 100,
      select: { id: true, name: true, email: true },
      orderBy: { name: "asc" },
    }),
    db.auditLog.findMany({
      take: 100,
      select: { entity: true },
      distinct: ["entity"],
      orderBy: { entity: "asc" },
    }),
    db.auditLog.findMany({
      take: 100,
      select: { action: true },
      distinct: ["action"],
      orderBy: { action: "asc" },
    }),
  ]);

  return {
    users,
    entities: distinctEntities.map((e) => e.entity).filter(Boolean),
    actions: distinctActions.map((a) => a.action).filter(Boolean),
  };
}
