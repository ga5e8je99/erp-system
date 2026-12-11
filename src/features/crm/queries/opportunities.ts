import { db } from "@/lib/db";
import { CrmOpportunityStage, Prisma } from "@prisma/client";
import { serializeDecimals } from "@/lib/serialization";
import { clampPagination } from "@/lib/pagination";
import { computePipelineSummary } from "../services/pipeline";

export interface GetOpportunitiesParams {
  page?: number;
  pageSize?: number;
  search?: string;
  stage?: CrmOpportunityStage | "all";
  ownerId?: string | "all";
  customerId?: string | "all";
}

export async function getOpportunities(params: GetOpportunitiesParams = {}) {
  const { page, pageSize, skip, take } = clampPagination(params, 20);
  const { search, stage = "all", ownerId = "all", customerId = "all" } = params;

  const where: Prisma.CrmOpportunityWhereInput = {};

  if (stage && stage !== "all") where.stage = stage as CrmOpportunityStage;
  if (ownerId && ownerId !== "all") where.ownerId = ownerId;
  if (customerId && customerId !== "all") where.customerId = customerId;
  if (search && search.trim() !== "") {
    const term = search.trim();
    where.OR = [
      { title: { contains: term, mode: "insensitive" } },
      { customer: { name: { contains: term, mode: "insensitive" } } },
      { customer: { code: { contains: term, mode: "insensitive" } } },
    ];
  }

  const [total, items] = await Promise.all([
    db.crmOpportunity.count({ where }),
    db.crmOpportunity.findMany({
      where,
      skip,
      take,
      orderBy: [{ expectedCloseDate: "asc" }, { createdAt: "desc" }],
      include: {
        customer: { select: { id: true, name: true, code: true } },
        contact: { select: { id: true, name: true, email: true, phone: true } },
        owner: { select: { id: true, name: true, email: true } },
        _count: { select: { quotations: true, activities: true } },
      },
    }),
  ]);

  return serializeDecimals({
    items: items.map((opportunity) => ({
      ...opportunity,
      value: Number(opportunity.value),
    })),
    pagination: {
      page,
      pageSize,
      total,
      totalPages: Math.ceil(total / pageSize),
    },
  });
}

/**
 * Everything the pipeline board needs: every deal grouped by stage, plus the
 * weighted total. The board is the screen that sells the feature, so it is one
 * query and one summary rather than a per-column round trip.
 */
export async function getPipelineBoard(params: {
  ownerId?: string | "all";
  search?: string;
} = {}) {
  const where: Prisma.CrmOpportunityWhereInput = {};

  if (params.ownerId && params.ownerId !== "all") {
    where.ownerId = params.ownerId;
  }
  if (params.search && params.search.trim() !== "") {
    const term = params.search.trim();
    where.OR = [
      { title: { contains: term, mode: "insensitive" } },
      { customer: { name: { contains: term, mode: "insensitive" } } },
    ];
  }

  const opportunities = await db.crmOpportunity.findMany({
    where,
    orderBy: [{ expectedCloseDate: "asc" }, { createdAt: "desc" }],
    include: {
      customer: { select: { id: true, name: true, code: true } },
      contact: { select: { id: true, name: true } },
      owner: { select: { id: true, name: true } },
      _count: { select: { quotations: true, activities: true } },
    },
  });

  const rows = opportunities.map((opportunity) => ({
    ...opportunity,
    value: Number(opportunity.value),
  }));

  return serializeDecimals({
    opportunities: rows,
    summary: computePipelineSummary(
      rows.map((row) => ({
        stage: row.stage,
        value: row.value,
        probability: row.probability,
      }))
    ),
  });
}

export async function getOpportunityById(id: string) {
  const opportunity = await db.crmOpportunity.findUnique({
    where: { id },
    include: {
      customer: {
        select: {
          id: true,
          name: true,
          code: true,
          email: true,
          phone: true,
          balance: true,
          creditLimit: true,
        },
      },
      contact: true,
      owner: { select: { id: true, name: true, email: true } },
      lead: {
        select: {
          id: true,
          name: true,
          company: true,
          source: true,
          status: true,
          createdAt: true,
        },
      },
      activities: {
        orderBy: { createdAt: "desc" },
        take: 100,
        include: { user: { select: { id: true, name: true, email: true } } },
      },
      quotations: {
        orderBy: { issueDate: "desc" },
        include: {
          orders: { select: { id: true, orderNumber: true, status: true } },
          _count: { select: { items: true } },
        },
      },
    },
  });

  if (!opportunity) return null;

  return serializeDecimals({
    ...opportunity,
    value: Number(opportunity.value),
    customer: {
      ...opportunity.customer,
      balance: Number(opportunity.customer.balance),
      creditLimit: Number(opportunity.customer.creditLimit),
    },
    quotations: opportunity.quotations.map((quotation) => ({
      ...quotation,
      subtotal: Number(quotation.subtotal),
      tax: Number(quotation.tax),
      total: Number(quotation.total),
    })),
  });
}

/** Customers that already carry a CRM contact, for the opportunity form. */
export async function getCustomerContactOptions(customerId: string) {
  return db.crmContact.findMany({
    where: { customerId },
    select: { id: true, name: true, email: true, phone: true, isPrimary: true },
    orderBy: [{ isPrimary: "desc" }, { name: "asc" }],
  });
}
