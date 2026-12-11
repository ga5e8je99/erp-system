"use server";

import { logger } from "@/lib/logger";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requirePermission } from "@/lib/rbac";
import { logAudit } from "@/lib/audit";
import { CrmActivityType, CrmOpportunityStage, Prisma } from "@prisma/client";
import { toSafeError } from "@/lib/safe-error";
import {
  crmActivitySchema,
  crmOpportunitySchema,
  moveOpportunityStageSchema,
  type CrmActivityInput,
  type CrmOpportunityInput,
  type MoveOpportunityStageValues,
} from "../schemas/crm";
import {
  CRM_AUDIT,
  clampProbability,
  crmErrorCode,
  moveOpportunityStageTransaction,
} from "../services/crm-service";
import { convertQuotationToOrderTransaction } from "@/features/sales/services/sales-service";

export type ActionResult<T = unknown> =
  | { ok: true; data: T }
  | { ok: false; error: string; fieldErrors?: Record<string, string[]> };

function revalidateOpportunities(id?: string) {
  revalidatePath("/crm");
  revalidatePath("/crm/opportunities");
  if (id) revalidatePath(`/crm/opportunities/${id}`);
}

export async function createOpportunityAction(
  input: CrmOpportunityInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = crmOpportunitySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission(
      "crm.opportunity.manage"
    );
    const data = parsed.data;

    const customer = await db.customer.findUnique({
      where: { id: data.customerId },
    });
    if (!customer) {
      return { ok: false, error: "CUSTOMER_NOT_FOUND" };
    }

    if (data.contactId) {
      const contact = await db.crmContact.findUnique({
        where: { id: data.contactId },
      });
      if (!contact || contact.customerId !== customer.id) {
        return { ok: false, error: "CONTACT_NOT_FOUND" };
      }
    }

    const opportunity = await db.crmOpportunity.create({
      data: {
        title: data.title,
        customerId: customer.id,
        contactId: data.contactId || null,
        value: new Prisma.Decimal(data.value || 0),
        probability: clampProbability(data.probability),
        expectedCloseDate: data.expectedCloseDate
          ? new Date(data.expectedCloseDate)
          : null,
        ownerId: data.ownerId || null,
      },
    });

    await logAudit({
      action: CRM_AUDIT.opportunityCreate,
      entity: "CrmOpportunity",
      entityId: opportunity.id,
      userId: currentUser.id,
      after: {
        title: opportunity.title,
        customerId: opportunity.customerId,
        value: Number(opportunity.value),
        probability: opportunity.probability,
        stage: opportunity.stage,
      },
    });

    revalidateOpportunities(opportunity.id);

    return { ok: true, data: { id: opportunity.id } };
  } catch (error) {
    logger.error({ err: error }, "createOpportunityAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}

export async function updateOpportunityAction(
  id: string,
  input: CrmOpportunityInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = crmOpportunitySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission(
      "crm.opportunity.manage"
    );
    const data = parsed.data;

    const existing = await db.crmOpportunity.findUnique({ where: { id } });
    if (!existing) {
      return { ok: false, error: "OPPORTUNITY_NOT_FOUND" };
    }

    if (data.contactId) {
      const contact = await db.crmContact.findUnique({
        where: { id: data.contactId },
      });
      if (!contact || contact.customerId !== data.customerId) {
        return { ok: false, error: "CONTACT_NOT_FOUND" };
      }
    }

    const updated = await db.crmOpportunity.update({
      where: { id },
      data: {
        title: data.title,
        customerId: data.customerId,
        contactId: data.contactId || null,
        value: new Prisma.Decimal(data.value || 0),
        probability: clampProbability(data.probability),
        expectedCloseDate: data.expectedCloseDate
          ? new Date(data.expectedCloseDate)
          : null,
        ownerId: data.ownerId || null,
      },
    });

    await logAudit({
      action: CRM_AUDIT.opportunityUpdate,
      entity: "CrmOpportunity",
      entityId: id,
      userId: currentUser.id,
      before: {
        title: existing.title,
        customerId: existing.customerId,
        value: Number(existing.value),
        probability: existing.probability,
        expectedCloseDate: existing.expectedCloseDate,
      },
      after: {
        title: updated.title,
        customerId: updated.customerId,
        value: Number(updated.value),
        probability: updated.probability,
        expectedCloseDate: updated.expectedCloseDate,
      },
    });

    revalidateOpportunities(id);

    return { ok: true, data: { id } };
  } catch (error) {
    logger.error({ err: error }, "updateOpportunityAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}

/**
 * The pipeline's drag-to-move action. The stage change and its timeline entry
 * are written together; the audit entry records the move itself.
 */
export async function moveOpportunityStageAction(
  input: MoveOpportunityStageValues
): Promise<ActionResult<{ id: string; stage: CrmOpportunityStage }>> {
  try {
    const parsed = moveOpportunityStageSchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission(
      "crm.opportunity.manage"
    );
    const data = parsed.data;

    const { opportunity, previousStage } =
      await moveOpportunityStageTransaction({
        opportunityId: data.opportunityId,
        stage: data.stage,
        probability: data.probability ?? null,
        lostReason: data.lostReason || null,
        userId: currentUser.id,
      });

    await logAudit({
      action: CRM_AUDIT.opportunityStageChange,
      entity: "CrmOpportunity",
      entityId: opportunity.id,
      userId: currentUser.id,
      before: { stage: previousStage },
      after: {
        stage: opportunity.stage,
        probability: opportunity.probability,
        lostReason: opportunity.lostReason,
      },
    });

    revalidateOpportunities(opportunity.id);

    return {
      ok: true,
      data: { id: opportunity.id, stage: opportunity.stage },
    };
  } catch (error) {
    logger.error({ err: error }, "moveOpportunityStageAction error:");
    return { ok: false, error: crmErrorCode(error) };
  }
}

export async function addActivityAction(
  input: CrmActivityInput
): Promise<ActionResult<{ id: string }>> {
  try {
    const parsed = crmActivitySchema.safeParse(input);
    if (!parsed.success) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: parsed.error.flatten().fieldErrors,
      };
    }

    const { user: currentUser } = await requirePermission(
      "crm.opportunity.manage"
    );
    const data = parsed.data;

    const opportunity = await db.crmOpportunity.findUnique({
      where: { id: data.opportunityId },
    });
    if (!opportunity) {
      return { ok: false, error: "OPPORTUNITY_NOT_FOUND" };
    }

    if (
      data.type === CrmActivityType.STAGE_CHANGE ||
      data.type === CrmActivityType.CONVERSION
    ) {
      return { ok: false, error: "RESERVED_ACTIVITY_TYPE" };
    }

    if (!data.subject?.trim() && !data.body?.trim()) {
      return {
        ok: false,
        error: "VALIDATION_ERROR",
        fieldErrors: { body: ["أدخل نص النشاط / Enter the activity text"] },
      };
    }

    const activity = await db.crmActivity.create({
      data: {
        opportunityId: opportunity.id,
        type: data.type,
        subject: data.subject?.trim() || null,
        body: data.body?.trim() || null,
        userId: currentUser.id,
      },
    });

    await logAudit({
      action: CRM_AUDIT.activityCreate,
      entity: "CrmOpportunity",
      entityId: opportunity.id,
      userId: currentUser.id,
      after: {
        activityId: activity.id,
        type: activity.type,
        subject: activity.subject,
      },
    });

    revalidateOpportunities(opportunity.id);

    return { ok: true, data: { id: activity.id } };
  } catch (error) {
    logger.error({ err: error }, "addActivityAction error:");
    return { ok: false, error: toSafeError(error, "INTERNAL_ERROR") };
  }
}

/**
 * Converts one of the opportunity's quotations into a real sales order and
 * closes the deal as WON.
 *
 * The order is created by the same service the sales screen uses, so it carries
 * the quotation's customer, lines, tax and numbering and shows up in
 * /sales/orders exactly like any other order.
 */
export async function convertOpportunityQuoteAction(input: {
  opportunityId: string;
  quotationId: string;
}): Promise<ActionResult<{ orderId: string; orderNumber: string }>> {
  try {
    const { user: currentUser } = await requirePermission(
      "crm.opportunity.manage"
    );
    // Raising a sales order is a sales-order action too; both gates apply.
    await requirePermission("sales.order.manage");

    const opportunity = await db.crmOpportunity.findUnique({
      where: { id: input.opportunityId },
    });
    if (!opportunity) {
      return { ok: false, error: "OPPORTUNITY_NOT_FOUND" };
    }

    const quotation = await db.salesQuotation.findUnique({
      where: { id: input.quotationId },
    });
    if (!quotation) {
      return { ok: false, error: "QUOTATION_NOT_FOUND" };
    }
    if (quotation.opportunityId !== opportunity.id) {
      return { ok: false, error: "QUOTATION_NOT_LINKED" };
    }

    const { order } = await convertQuotationToOrderTransaction(quotation.id);

    const updated = await db.crmOpportunity.update({
      where: { id: opportunity.id },
      data: {
        stage: CrmOpportunityStage.WON,
        probability: 100,
        closedAt: new Date(),
        lostReason: null,
      },
    });

    await db.crmActivity.create({
      data: {
        opportunityId: opportunity.id,
        type: CrmActivityType.QUOTE,
        subject: `أمر بيع ${order.orderNumber}`,
        body: `تم تحويل عرض السعر ${quotation.quotationNumber} إلى أمر بيع ${order.orderNumber}.`,
        userId: currentUser.id,
      },
    });

    await logAudit({
      action: "QUOTATION_CONVERT_TO_ORDER",
      entity: "SalesOrder",
      entityId: order.id,
      userId: currentUser.id,
      after: {
        orderNumber: order.orderNumber,
        quotationId: quotation.id,
        quotationNumber: quotation.quotationNumber,
        opportunityId: opportunity.id,
      },
    });

    await logAudit({
      action: CRM_AUDIT.opportunityStageChange,
      entity: "CrmOpportunity",
      entityId: opportunity.id,
      userId: currentUser.id,
      before: { stage: opportunity.stage },
      after: {
        stage: updated.stage,
        probability: updated.probability,
        orderId: order.id,
        orderNumber: order.orderNumber,
      },
    });

    revalidateOpportunities(opportunity.id);
    revalidatePath("/sales/quotations");
    revalidatePath(`/sales/quotations/${quotation.id}`);
    revalidatePath("/sales/orders");

    return {
      ok: true,
      data: { orderId: order.id, orderNumber: order.orderNumber },
    };
  } catch (error) {
    logger.error({ err: error }, "convertOpportunityQuoteAction error:");
    return { ok: false, error: crmErrorCode(error) };
  }
}
