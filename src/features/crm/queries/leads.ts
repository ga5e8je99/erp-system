import { db } from "@/lib/db";
import { CrmLeadSource, CrmLeadStatus, Prisma } from "@prisma/client";
import { serializeDecimals } from "@/lib/serialization";
import { clampPagination } from "@/lib/pagination";

export interface GetLeadsParams {
  page?: number;
  pageSize?: number;
  search?: string;
  status?: CrmLeadStatus | "all";
  source?: CrmLeadSource | "all";
  ownerId?: string | "all";
}

/** Deleted leads are soft-deleted and never listed. */
const liveLeadWhere = (): Prisma.CrmLeadWhereInput => ({ deletedAt: null });

export async function getLeads(params: GetLeadsParams = {}) {
  const { page, pageSize, skip, take } = clampPagination(params, 20);
  const { search, status = "all", source = "all", ownerId = "all" } = params;

  const where: Prisma.CrmLeadWhereInput = liveLeadWhere();

  if (status && status !== "all") {
    where.status = status as CrmLeadStatus;
  }
  if (source && source !== "all") {
    where.source = source as CrmLeadSource;
  }
  if (ownerId && ownerId !== "all") {
    where.ownerId = ownerId;
  }
  if (search && search.trim() !== "") {
    const term = search.trim();
    where.OR = [
      { name: { contains: term, mode: "insensitive" } },
      { company: { contains: term, mode: "insensitive" } },
      { email: { contains: term, mode: "insensitive" } },
      { phone: { contains: term, mode: "insensitive" } },
    ];
  }

  const [total, items] = await Promise.all([
    db.crmLead.count({ where }),
    db.crmLead.findMany({
      where,
      skip,
      take,
      orderBy: { createdAt: "desc" },
      include: {
        owner: { select: { id: true, name: true, email: true } },
        convertedOpportunity: { select: { id: true, title: true, stage: true } },
      },
    }),
  ]);

  return serializeDecimals({
    items: items.map((lead) => ({
      ...lead,
      estimatedValue: Number(lead.estimatedValue),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
}

export async function getLeadById(id: string) {
  const lead = await db.crmLead.findFirst({
    where: { id, ...liveLeadWhere() },
    include: {
      owner: { select: { id: true, name: true, email: true } },
      convertedCustomer: { select: { id: true, name: true, code: true } },
      convertedOpportunity: {
        select: { id: true, title: true, stage: true, value: true },
      },
    },
  });

  if (!lead) return null;

  return serializeDecimals({
    ...lead,
    estimatedValue: Number(lead.estimatedValue),
    convertedOpportunity: lead.convertedOpportunity
      ? {
          ...lead.convertedOpportunity,
          value: Number(lead.convertedOpportunity.value),
        }
      : null,
  });
}

/** Counts per lead status, for the summary strip above the leads table. */
export async function getLeadStatusCounts() {
  const grouped = await db.crmLead.groupBy({
    by: ["status"],
    where: liveLeadWhere(),
    _count: { _all: true },
    _sum: { estimatedValue: true },
  });

  const counts = new Map(
    grouped.map((row) => [
      row.status,
      {
        count: row._count._all,
        value: Number(row._sum.estimatedValue ?? 0),
      },
    ])
  );

  const statuses: CrmLeadStatus[] = [
    CrmLeadStatus.NEW,
    CrmLeadStatus.CONTACTED,
    CrmLeadStatus.QUALIFIED,
    CrmLeadStatus.CONVERTED,
    CrmLeadStatus.DISQUALIFIED,
  ];

  return statuses.map((status) => ({
    status,
    count: counts.get(status)?.count ?? 0,
    value: counts.get(status)?.value ?? 0,
  }));
}

/** Active users, for the owner picker. */
export async function getCrmOwnerOptions() {
  return db.user.findMany({
    where: { isActive: true, deletedAt: null },
    select: { id: true, name: true, email: true },
    orderBy: { name: "asc" },
  });
}
