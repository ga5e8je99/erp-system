"use server";

import { logger } from "@/lib/logger";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { CrmLeadStatus, Prisma } from "@prisma/client";
import { toSafeError } from "@/lib/safe-error";
import {
  crmLeadSchema,
  convertLeadSchema,
  type CrmLeadInput,
  type ConvertLeadInputValues,
} from "../schemas/crm";
import {
  CRM_AUDIT,
  convertLeadTransaction,
  crmErrorCode,
} from "../services/crm-service";

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

function revalidateLeads() {
  revalidatePath("/crm");
  revalidatePath("/crm/leads");
  revalidatePath("/crm/opportunities");
}

export async function createLeadAction(
  input: CrmLeadInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = crmLeadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("crm.lead.manage");
    const data = parsed.data;

    if (data.ownerId) {
      const owner = await db.user.findUnique({ where: { id: data.ownerId } });
      if (!owner) {
        return { ok: false, error: "OWNER_NOT_FOUND" };
      }
    }

    const lead = await db.crmLead.create({
      data: {
        name: data.name,
        company: data.company?.trim() || null,
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        source: data.source,
        status: data.status ?? CrmLeadStatus.NEW,
        estimatedValue: new Prisma.Decimal(data.estimatedValue || 0),
        notes: data.notes?.trim() || null,
        ownerId: data.ownerId || null,
      },
    });

    await logAudit({
      action: CRM_AUDIT.leadCreate,
      entity: "CrmLead",
      entityId: lead.id,
      userId: currentUser.id,
      after: {
        name: lead.name,
        company: lead.company,
        source: lead.source,
        status: lead.status,
        estimatedValue: Number(lead.estimatedValue),
      },
    });

    revalidateLeads();

    return { ok: true, data: { id: lead.id } };
  } catch (error) {
    logger.error({ err: error }, "createLeadAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}

export async function updateLeadAction(
  id: string,
  input: CrmLeadInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = crmLeadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("crm.lead.manage");
    const data = parsed.data;

    const existing = await db.crmLead.findUnique({ where: { id } });
    if (!existing) {
      return { ok: false, error: "LEAD_NOT_FOUND" };
    }

    if (existing.status === CrmLeadStatus.CONVERTED) {
      return { ok: false, error: "LEAD_ALREADY_CONVERTED" };
    }

    if (data.ownerId) {
      const owner = await db.user.findUnique({ where: { id: data.ownerId } });
      if (!owner) {
        return { ok: false, error: "OWNER_NOT_FOUND" };
      }
    }

    const updated = await db.crmLead.update({
      where: { id },
      data: {
        name: data.name,
        company: data.company?.trim() || null,
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        source: data.source,
        status: data.status ?? existing.status,
        estimatedValue: new Prisma.Decimal(data.estimatedValue || 0),
        notes: data.notes?.trim() || null,
        ownerId: data.ownerId || null,
      },
    });

    await logAudit({
      action: CRM_AUDIT.leadUpdate,
      entity: "CrmLead",
      entityId: id,
      userId: currentUser.id,
      before: {
        name: existing.name,
        company: existing.company,
        source: existing.source,
        status: existing.status,
        estimatedValue: Number(existing.estimatedValue),
      },
      after: {
        name: updated.name,
        company: updated.company,
        source: updated.source,
        status: updated.status,
        estimatedValue: Number(updated.estimatedValue),
      },
    });

    revalidateLeads();

    return { ok: true, data: { id } };
  } catch (error) {
    logger.error({ err: error }, "updateLeadAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}

/**
 * Marks a lead as contacted, qualified or disqualified without converting it.
 * The change is a status move, so it is written to the audit trail like every
 * other stage change in the system.
 */
export async function changeLeadStatusAction(
  id: string,
  status: CrmLeadStatus
): Promise<ActionResult<{ id: string; status: CrmLeadStatus }>> {
  try {
    const { user: currentUser } = await requirePermission("crm.lead.manage");

    const existing = await db.crmLead.findUnique({ where: { id } });
    if (!existing) {
      return { ok: false, error: "LEAD_NOT_FOUND" };
    }

    if (existing.status === CrmLeadStatus.CONVERTED) {
      return { ok: false, error: "LEAD_ALREADY_CONVERTED" };
    }

    if (status === CrmLeadStatus.CONVERTED) {
      return { ok: false, error: "USE_CONVERT_ACTION" };
    }

    const updated = await db.crmLead.update({
      where: { id },
      data: { status },
    });

    await logAudit({
      action: CRM_AUDIT.leadStatusChange,
      entity: "CrmLead",
      entityId: id,
      userId: currentUser.id,
      before: { status: existing.status },
      after: { status: updated.status },
    });

    revalidateLeads();

    return { ok: true, data: { id, status: updated.status } };
  } catch (error) {
    logger.error({ err: error }, "changeLeadStatusAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}

/**
 * Converts a lead into the customer, contact and opportunity that carry it down
 * the sales chain. The three records are created in one transaction.
 */
export async function convertLeadAction(
  input: ConvertLeadInputValues
): Promise<ActionResult<{ opportunityId: string; customerId: string }>> {
  try {
    const parsed = convertLeadSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission("crm.lead.manage");
    const data = parsed.data;

    const lead = await db.crmLead.findUnique({ where: { id: data.leadId } });
    if (!lead) {
      return { ok: false, error: "LEAD_NOT_FOUND" };
    }

    const result = await convertLeadTransaction({
      leadId: data.leadId,
      opportunityTitle: data.opportunityTitle || null,
      value: data.value ?? null,
      expectedCloseDate: data.expectedCloseDate
        ? new Date(data.expectedCloseDate)
        : null,
      stage: data.stage,
      probability: data.probability ?? null,
      userId: currentUser.id,
    });

    // Three records now exist, so the trail records all three: the customer is
    // the same event sales writes when someone types one in by hand.
    await logAudit({
      action: "CUSTOMER_CREATE",
      entity: "Customer",
      entityId: result.customerId,
      userId: currentUser.id,
      after: {
        code: result.customerCode,
        name: lead.company?.trim() || lead.name,
        source: "CRM_LEAD_CONVERSION",
        leadId: lead.id,
      },
    });

    await logAudit({
      action: CRM_AUDIT.leadConvert,
      entity: "CrmLead",
      entityId: lead.id,
      userId: currentUser.id,
      before: { status: lead.status },
      after: {
        status: CrmLeadStatus.CONVERTED,
        customerId: result.customerId,
        opportunityId: result.opportunityId,
      },
    });

    await logAudit({
      action: CRM_AUDIT.opportunityCreate,
      entity: "CrmOpportunity",
      entityId: result.opportunityId,
      userId: currentUser.id,
      after: { fromLeadId: lead.id, customerId: result.customerId },
    });

    revalidateLeads();
    revalidatePath(`/crm/opportunities/${result.opportunityId}`);
    revalidatePath("/sales/customers");

    return {
      ok: true,
      data: {
        opportunityId: result.opportunityId,
        customerId: result.customerId,
      },
    };
  } catch (error) {
    logger.error({ err: error }, "convertLeadAction error:");
    return { ok: false, error: crmErrorCode(error) };
  }
}

/** Soft-deletes a lead that was entered by mistake. */
export async function deleteLeadAction(
  id: string
): Promise<ActionResult<{ id: string }>> {
  try {
    const { user: currentUser } = await requirePermission("crm.lead.manage");

    const existing = await db.crmLead.findUnique({ where: { id } });
    if (!existing) {
      return { ok: false, error: "LEAD_NOT_FOUND" };
    }

    if (existing.status === CrmLeadStatus.CONVERTED) {
      return { ok: false, error: "LEAD_ALREADY_CONVERTED" };
    }

    await db.crmLead.update({
      where: { id },
      data: { deletedAt: new Date() },
    });

    await logAudit({
      action: "CRM_LEAD_DELETE",
      entity: "CrmLead",
      entityId: id,
      userId: currentUser.id,
      before: { name: existing.name, company: existing.company },
    });

    revalidateLeads();

    return { ok: true, data: { id } };
  } catch (error) {
    logger.error({ err: error }, "deleteLeadAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}
