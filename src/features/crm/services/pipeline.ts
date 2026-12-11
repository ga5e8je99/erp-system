import { CrmLeadSource, CrmOpportunityStage } from "@prisma/client";
import { fromMinorUnits, toMinorUnits } from "@/lib/money";

/**
 * Pipeline maths, kept free of database imports so the board can use it in the
 * browser without dragging the Prisma client into the client bundle.
 */

/** Pipeline order, left to right on the board. */
export const OPPORTUNITY_STAGE_ORDER = [
  CrmOpportunityStage.QUALIFICATION,
  CrmOpportunityStage.PROPOSAL,
  CrmOpportunityStage.NEGOTIATION,
  CrmOpportunityStage.WON,
  CrmOpportunityStage.LOST,
] as const;

/** Stages where the deal is still being worked and counts toward the forecast. */
export const OPEN_STAGES: readonly CrmOpportunityStage[] = [
  CrmOpportunityStage.QUALIFICATION,
  CrmOpportunityStage.PROPOSAL,
  CrmOpportunityStage.NEGOTIATION,
];

/** Stages that close a deal; no further stage movement is expected. */
export const TERMINAL_STAGES: readonly CrmOpportunityStage[] = [
  CrmOpportunityStage.WON,
  CrmOpportunityStage.LOST,
];

/**
 * Starting probability per stage, in percent. A salesperson can override it on
 * the opportunity; this is only the default the stage suggests.
 */
export const STAGE_DEFAULT_PROBABILITY: Record<CrmOpportunityStage, number> = {
  QUALIFICATION: 10,
  PROPOSAL: 30,
  NEGOTIATION: 60,
  WON: 100,
  LOST: 0,
};

export function isOpenStage(stage: CrmOpportunityStage): boolean {
  return OPEN_STAGES.includes(stage);
}

export function isTerminalStage(stage: CrmOpportunityStage): boolean {
  return TERMINAL_STAGES.includes(stage);
}

/** Coerces any input into a whole percentage between 0 and 100. */
export function clampProbability(value: number | null | undefined): number {
  if (value === null || value === undefined || !Number.isFinite(value)) {
    return 0;
  }
  return Math.min(100, Math.max(0, Math.round(value)));
}

export function defaultProbabilityForStage(stage: CrmOpportunityStage): number {
  return STAGE_DEFAULT_PROBABILITY[stage] ?? 0;
}

/**
 * Value at risk for one deal, rounded in minor units so a pipeline total does
 * not drift by fractions of a riyal.
 */
export function weightedValue(value: number, probability: number): number {
  const pct = clampProbability(probability);
  return fromMinorUnits(Math.round((toMinorUnits(value) * pct) / 100));
}

export interface PipelineOpportunityInput {
  stage: CrmOpportunityStage;
  value: number;
  probability: number;
}

export interface PipelineStageBucket {
  stage: CrmOpportunityStage;
  count: number;
  total: number;
  weighted: number;
}

export interface PipelineSummary {
  /** One bucket per stage, in board order, including empty stages. */
  byStage: PipelineStageBucket[];
  openCount: number;
  /** Unweighted value of every open deal. */
  openValue: number;
  /** The headline number: open value weighted by each deal's probability. */
  weightedTotal: number;
  wonCount: number;
  wonValue: number;
  lostCount: number;
  lostValue: number;
  /** Won / (won + lost) as a whole percentage; null when nothing has closed. */
  winRate: number | null;
}

/**
 * The pipeline summary behind the board header. Open deals feed the weighted
 * total; won and lost deals are reported separately so a closed deal never
 * inflates the forecast.
 */
export function computePipelineSummary(
  opportunities: readonly PipelineOpportunityInput[]
): PipelineSummary {
  const buckets = new Map<CrmOpportunityStage, PipelineStageBucket>();
  for (const stage of OPPORTUNITY_STAGE_ORDER) {
    buckets.set(stage, { stage, count: 0, total: 0, weighted: 0 });
  }

  let openCount = 0;
  let openValueMinor = 0;
  let weightedMinor = 0;
  let wonCount = 0;
  let wonValueMinor = 0;
  let lostCount = 0;
  let lostValueMinor = 0;

  for (const opportunity of opportunities) {
    const bucket = buckets.get(opportunity.stage);
    const valueMinor = toMinorUnits(opportunity.value);
    const weighted = weightedValue(opportunity.value, opportunity.probability);

    if (bucket) {
      bucket.count += 1;
      bucket.total = fromMinorUnits(toMinorUnits(bucket.total) + valueMinor);
      bucket.weighted = fromMinorUnits(
        toMinorUnits(bucket.weighted) + toMinorUnits(weighted)
      );
    }

    if (isOpenStage(opportunity.stage)) {
      openCount += 1;
      openValueMinor += valueMinor;
      weightedMinor += toMinorUnits(weighted);
    } else if (opportunity.stage === CrmOpportunityStage.WON) {
      wonCount += 1;
      wonValueMinor += valueMinor;
    } else if (opportunity.stage === CrmOpportunityStage.LOST) {
      lostCount += 1;
      lostValueMinor += valueMinor;
    }
  }

  const closedCount = wonCount + lostCount;

  return {
    byStage: [...buckets.values()],
    openCount,
    openValue: fromMinorUnits(openValueMinor),
    weightedTotal: fromMinorUnits(weightedMinor),
    wonCount,
    wonValue: fromMinorUnits(wonValueMinor),
    lostCount,
    lostValue: fromMinorUnits(lostValueMinor),
    winRate:
      closedCount === 0 ? null : Math.round((wonCount / closedCount) * 100),
  };
}

/**
 * What a lead needs to become a customer. The customer name prefers the company
 * the lead belongs to; a person's name is only the customer name when there is
 * no company.
 */
export function customerIdentityFromLead(lead: {
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
}): { name: string; email: string | null; phone: string | null } {
  const company = lead.company?.trim();
  const person = lead.name.trim();

  return {
    name: company && company.length > 0 ? company : person,
    email: lead.email?.trim() || null,
    phone: lead.phone?.trim() || null,
  };
}

/** Lead sources offered in the UI, in the order they are shown. */
export const LEAD_SOURCE_ORDER: readonly CrmLeadSource[] = [
  CrmLeadSource.WEBSITE,
  CrmLeadSource.REFERRAL,
  CrmLeadSource.COLD_CALL,
  CrmLeadSource.EXHIBITION,
  CrmLeadSource.SOCIAL,
  CrmLeadSource.PARTNER,
  CrmLeadSource.OTHER,
];
