import { z } from "zod";
import {
  CrmActivityType,
  CrmLeadSource,
  CrmLeadStatus,
  CrmOpportunityStage,
} from "@prisma/client";

// ----------------------------------------------------
// LEADS
// ----------------------------------------------------

const optionalTrimmed = (max: number) =>
  z.string().trim().max(max).optional().or(z.literal(""));

export const crmLeadSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "اسم جهة الاتصال يجب ألا يقل عن حرفين / Contact name must be at least 2 characters")
    .max(160),
  company: optionalTrimmed(160),
  email: z
    .string()
    .trim()
    .email("البريد الإلكتروني غير صالح / Invalid email")
    .optional()
    .or(z.literal("")),
  phone: optionalTrimmed(40),
  source: z.nativeEnum(CrmLeadSource),
  status: z.nativeEnum(CrmLeadStatus).optional(),
  estimatedValue: z
    .number()
    .min(0, "القيمة التقديرية يجب ألا تكون سالبة / Estimated value must be >= 0")
    .max(999999999999, "القيمة التقديرية كبيرة جداً / Estimated value is too large"),
  ownerId: z.string().trim().optional().or(z.literal("")),
  notes: optionalTrimmed(4000),
});

export type CrmLeadInput = z.infer<typeof crmLeadSchema>;

/**
 * A lead is converted into a customer plus an opportunity. Everything the
 * opportunity needs can be left blank and is then taken from the lead itself.
 */
export const convertLeadSchema = z.object({
  leadId: z.string().min(1, "معرف العرض المحتمل مطلوب / Lead id is required"),
  opportunityTitle: z.string().trim().max(200).optional().or(z.literal("")),
  value: z
    .number()
    .min(0, "قيمة الفرصة يجب ألا تكون سالبة / Opportunity value must be >= 0")
    .optional(),
  expectedCloseDate: z.string().trim().optional().or(z.literal("")),
  stage: z.nativeEnum(CrmOpportunityStage).optional(),
  probability: z
    .number()
    .int("الاحتمالية يجب أن تكون رقماً صحيحاً / Probability must be a whole number")
    .min(0, "الاحتمالية يجب ألا تقل عن 0 / Probability must be >= 0")
    .max(100, "الاحتمالية يجب ألا تتجاوز 100 / Probability must be <= 100")
    .optional(),
});

export type ConvertLeadInputValues = z.infer<typeof convertLeadSchema>;

// ----------------------------------------------------
// OPPORTUNITIES
// ----------------------------------------------------

export const crmOpportunitySchema = z.object({
  title: z
    .string()
    .trim()
    .min(2, "عنوان الفرصة يجب ألا يقل عن حرفين / Opportunity title must be at least 2 characters")
    .max(200),
  customerId: z.string().min(1, "يرجى تحديد العميل / Customer is required"),
  contactId: z.string().trim().optional().or(z.literal("")),
  value: z
    .number()
    .min(0, "قيمة الفرصة يجب ألا تكون سالبة / Opportunity value must be >= 0"),
  probability: z
    .number()
    .int("الاحتمالية يجب أن تكون رقماً صحيحاً / Probability must be a whole number")
    .min(0, "الاحتمالية يجب ألا تقل عن 0 / Probability must be >= 0")
    .max(100, "الاحتمالية يجب ألا تتجاوز 100 / Probability must be <= 100"),
  expectedCloseDate: z.string().trim().optional().or(z.literal("")),
  ownerId: z.string().trim().optional().or(z.literal("")),
});

export type CrmOpportunityInput = z.infer<typeof crmOpportunitySchema>;

export const moveOpportunityStageSchema = z.object({
  opportunityId: z.string().min(1, "معرف الفرصة مطلوب / Opportunity id is required"),
  stage: z.nativeEnum(CrmOpportunityStage),
  probability: z
    .number()
    .int()
    .min(0)
    .max(100)
    .optional(),
  lostReason: z.string().trim().max(1000).optional().or(z.literal("")),
});

export type MoveOpportunityStageValues = z.infer<typeof moveOpportunityStageSchema>;

// ----------------------------------------------------
// ACTIVITY
// ----------------------------------------------------

export const crmActivitySchema = z.object({
  opportunityId: z.string().min(1, "معرف الفرصة مطلوب / Opportunity id is required"),
  type: z.nativeEnum(CrmActivityType),
  subject: z.string().trim().max(200).optional().or(z.literal("")),
  body: z.string().trim().max(4000).optional().or(z.literal("")),
});

export type CrmActivityInput = z.infer<typeof crmActivitySchema>;

// ----------------------------------------------------
// QUOTE FROM OPPORTUNITY
// ----------------------------------------------------

export const opportunityQuoteSchema = z.object({
  opportunityId: z.string().min(1, "معرف الفرصة مطلوب / Opportunity id is required"),
  quotationId: z.string().min(1, "معرف عرض السعر مطلوب / Quotation id is required"),
});

export type OpportunityQuoteInput = z.infer<typeof opportunityQuoteSchema>;
