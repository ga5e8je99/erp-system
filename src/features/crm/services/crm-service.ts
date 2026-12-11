import {
  CrmActivityType,
  CrmLeadStatus,
  CrmOpportunityStage,
  Prisma,
} from "@prisma/client";
import { db } from "@/lib/db";
import { toSafeError } from "@/lib/safe-error";
import {
  clampProbability,
  customerIdentityFromLead,
  defaultProbabilityForStage,
  isTerminalStage,
} from "./pipeline";

export {
  OPPORTUNITY_STAGE_ORDER,
  OPEN_STAGES,
  TERMINAL_STAGES,
  STAGE_DEFAULT_PROBABILITY,
  LEAD_SOURCE_ORDER,
  isOpenStage,
  isTerminalStage,
  clampProbability,
  defaultProbabilityForStage,
  weightedValue,
  computePipelineSummary,
  customerIdentityFromLead,
} from "./pipeline";
export type {
  PipelineOpportunityInput,
  PipelineStageBucket,
  PipelineSummary,
} from "./pipeline";
import {
  generateCustomerCode,
  type DbClient,
} from "@/features/sales/services/sales-service";

/**
 * CRM is the front of the sales chain: a lead becomes a customer plus an
 * opportunity, the opportunity produces a quotation, and the quotation converts
 * into a sales order through the existing sales-order path.
 *
 * Nothing here keeps its own customer or its own pricing. The customer is the
 * `Customer` row sales already uses, and the quotation is a `SalesQuotation`,
 * so the documents downstream of a deal are the same documents sales sees.
 */

export interface ConvertLeadInput {
  leadId: string;
  opportunityTitle?: string | null;
  value?: number | null;
  expectedCloseDate?: Date | null;
  stage?: CrmOpportunityStage;
  probability?: number | null;
  userId: string;
}

export interface ConvertLeadResult {
  leadId: string;
  customerId: string;
  customerCode: string;
  contactId: string;
  opportunityId: string;
}

/**
 * Converts a qualified lead into the three records the rest of the chain needs:
 * a `Customer`, a `CrmContact` for the person, and a `CrmOpportunity` for the
 * deal. All three are written in one transaction, so a failure leaves the lead
 * untouched rather than half converted.
 *
 * The customer code comes from the same atomic document sequence sales uses, so
 * a converted lead is indistinguishable from a hand-entered customer.
 */
export async function convertLeadTransaction(
  input: ConvertLeadInput,
  client?: DbClient
): Promise<ConvertLeadResult> {
  const runner = async (tx: Prisma.TransactionClient) => {
    const lead = await tx.crmLead.findUnique({
      where: { id: input.leadId },
    });

    if (!lead) {
      throw new Error("LEAD_NOT_FOUND: العرض المحتمل غير موجود");
    }

    if (lead.status === CrmLeadStatus.CONVERTED) {
      throw new Error("LEAD_ALREADY_CONVERTED: تم تحويل هذا العرض المحتمل بالفعل");
    }

    if (lead.status === CrmLeadStatus.DISQUALIFIED) {
      throw new Error("LEAD_DISQUALIFIED: لا يمكن تحويل عرض محتمل مستبعد");
    }

    const identity = customerIdentityFromLead(lead);
    const customerCode = await generateCustomerCode(tx);

    const customer = await tx.customer.create({
      data: {
        code: customerCode,
        name: identity.name,
        email: identity.email,
        phone: identity.phone,
        balance: new Prisma.Decimal(0),
      },
    });

    const contact = await tx.crmContact.create({
      data: {
        customerId: customer.id,
        name: lead.name.trim(),
        email: identity.email,
        phone: identity.phone,
        isPrimary: true,
      },
    });

    const stage = input.stage ?? CrmOpportunityStage.QUALIFICATION;
    const value =
      input.value === null || input.value === undefined
        ? Number(lead.estimatedValue)
        : input.value;
    const probability =
      input.probability === null || input.probability === undefined
        ? defaultProbabilityForStage(stage)
        : clampProbability(input.probability);

    const title = input.opportunityTitle?.trim() || identity.name;

    const opportunity = await tx.crmOpportunity.create({
      data: {
        title,
        customerId: customer.id,
        contactId: contact.id,
        leadId: lead.id,
        stage,
        value: new Prisma.Decimal(value),
        probability,
        expectedCloseDate: input.expectedCloseDate ?? null,
        ownerId: lead.ownerId,
      },
    });

    await tx.crmActivity.create({
      data: {
        opportunityId: opportunity.id,
        type: CrmActivityType.CONVERSION,
        subject: `تحويل العرض المحتمل ${lead.name}`,
        body: `تم إنشاء العميل ${customer.name} (${customer.code}) وفرصة البيع من العرض المحتمل.`,
        userId: input.userId,
      },
    });

    await tx.crmLead.update({
      where: { id: lead.id },
      data: {
        status: CrmLeadStatus.CONVERTED,
        convertedAt: new Date(),
        convertedCustomerId: customer.id,
      },
    });

    return {
      leadId: lead.id,
      customerId: customer.id,
      customerCode: customer.code,
      contactId: contact.id,
      opportunityId: opportunity.id,
    };
  };

  if (client && "crmLead" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

export interface MoveStageInput {
  opportunityId: string;
  stage: CrmOpportunityStage;
  probability?: number | null;
  lostReason?: string | null;
  userId: string;
}

/**
 * Moves an opportunity to another stage and writes the timeline entry that goes
 * with it. Closing a deal stamps `closedAt`; reopening one clears it, so a deal
 * that comes back to life is not reported as closed.
 */
export async function moveOpportunityStageTransaction(
  input: MoveStageInput,
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    const opportunity = await tx.crmOpportunity.findUnique({
      where: { id: input.opportunityId },
    });

    if (!opportunity) {
      throw new Error("OPPORTUNITY_NOT_FOUND: الفرصة غير موجودة");
    }

    if (opportunity.stage === input.stage) {
      throw new Error("STAGE_UNCHANGED: الفرصة في هذه المرحلة بالفعل");
    }

    const probability =
      input.probability === null || input.probability === undefined
        ? defaultProbabilityForStage(input.stage)
        : clampProbability(input.probability);

    const closedAt = isTerminalStage(input.stage) ? new Date() : null;

    const updated = await tx.crmOpportunity.update({
      where: { id: opportunity.id },
      data: {
        stage: input.stage,
        probability,
        closedAt,
        lostReason:
          input.stage === CrmOpportunityStage.LOST
            ? input.lostReason?.trim() || opportunity.lostReason
            : null,
      },
    });

    await tx.crmActivity.create({
      data: {
        opportunityId: opportunity.id,
        type: CrmActivityType.STAGE_CHANGE,
        subject: `${opportunity.stage} → ${input.stage}`,
        body: input.lostReason?.trim() || null,
        userId: input.userId,
      },
    });

    return { opportunity: updated, previousStage: opportunity.stage };
  };

  if (client && "crmOpportunity" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

/** Audit codes this feature writes, so the trail reads the same everywhere. */
export const CRM_AUDIT = {
  leadCreate: "CRM_LEAD_CREATE",
  leadUpdate: "CRM_LEAD_UPDATE",
  leadStatusChange: "CRM_LEAD_STATUS_CHANGE",
  leadConvert: "CRM_LEAD_CONVERT",
  opportunityCreate: "CRM_OPPORTUNITY_CREATE",
  opportunityUpdate: "CRM_OPPORTUNITY_UPDATE",
  opportunityStageChange: "CRM_OPPORTUNITY_STAGE_CHANGE",
  activityCreate: "CRM_ACTIVITY_CREATE",
  quoteCreate: "CRM_QUOTE_CREATE",
} as const;

/** Error codes this feature raises, so an action can surface them by name. */
export const CRM_ERROR_CODES = new Set([
  "LEAD_NOT_FOUND",
  "LEAD_ALREADY_CONVERTED",
  "LEAD_DISQUALIFIED",
  "OPPORTUNITY_NOT_FOUND",
  "STAGE_UNCHANGED",
  "QUOTATION_NOT_FOUND",
  "QUOTATION_ALREADY_CONVERTED",
  "QUOTATION_NOT_LINKED",
  "INVALID_STATUS",
]);

/**
 * Service errors are thrown as `CODE: detail`. The UI needs the code, not the
 * detail, and never the raw message.
 */
export function crmErrorCode(error: unknown, fallback = "INTERNAL_ERROR"): string {
  if (error instanceof Error) {
    const [rawCode] = error.message.split(":");
    const code = rawCode.trim();
    if (CRM_ERROR_CODES.has(code)) return code;
  }
  return toSafeError(error, fallback);
}
