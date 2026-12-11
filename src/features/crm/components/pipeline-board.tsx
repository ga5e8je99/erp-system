"use client";

import * as React from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowUpRight,
  Building2,
  CalendarClock,
  ChevronDown,
  Target,
  TrendingUp,
  Trophy,
} from "lucide-react";
import { CrmOpportunityStage } from "@prisma/client";

import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { StatCard } from "@/components/shared/stat-card";
import { EmptyState } from "@/components/shared/empty-state";
import { cn } from "@/lib/utils";
import { moveOpportunityStageAction } from "../actions/opportunities";
import {
  OPPORTUNITY_STAGE_ORDER,
  STAGE_DEFAULT_PROBABILITY,
  isOpenStage,
  weightedValue,
} from "../services/pipeline";

export interface PipelineCardOpportunity {
  id: string;
  title: string;
  stage: CrmOpportunityStage;
  value: number;
  probability: number;
  expectedCloseDate: Date | string | null;
  customer: { id: string; name: string; code: string };
  contact?: { id: string; name: string } | null;
  owner?: { id: string; name: string } | null;
  _count: { quotations: number; activities: number };
}

export interface PipelineSummaryView {
  byStage: {
    stage: CrmOpportunityStage;
    count: number;
    total: number;
    weighted: number;
  }[];
  openCount: number;
  openValue: number;
  weightedTotal: number;
  wonCount: number;
  wonValue: number;
  lostCount: number;
  lostValue: number;
  winRate: number | null;
}

interface PipelineBoardProps {
  opportunities: PipelineCardOpportunity[];
  summary: PipelineSummaryView;
}

function formatAmount(value: number) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  });
}

function formatDate(value: Date | string | null) {
  if (!value) return null;
  return new Date(value).toLocaleDateString("ar-EG");
}

export function PipelineBoard({ opportunities, summary }: PipelineBoardProps) {
  const t = useTranslations("crm.pipeline");
  const tStages = useTranslations("crm.stages");
  const router = useRouter();

  const [pendingId, setPendingId] = React.useState<string | null>(null);

  const byStage = React.useMemo(() => {
    const map = new Map<CrmOpportunityStage, PipelineCardOpportunity[]>();
    for (const stage of OPPORTUNITY_STAGE_ORDER) map.set(stage, []);
    for (const opportunity of opportunities) {
      const bucket = map.get(opportunity.stage);
      if (bucket) bucket.push(opportunity);
    }
    return map;
  }, [opportunities]);

  const move = async (
    opportunityId: string,
    stage: CrmOpportunityStage
  ) => {
    setPendingId(opportunityId);
    try {
      const res = await moveOpportunityStageAction({ opportunityId, stage });
      if (res.ok) {
        toast.success(t("stageMoved"));
        router.refresh();
      } else {
        toast.error(res.error);
      }
    } catch {
      toast.error(t("stageMoveFailed"));
    } finally {
      setPendingId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title={t("weightedTotal")}
          value={`${formatAmount(summary.weightedTotal)} ر.س`}
          description={t("weightedTotalHint")}
          icon={TrendingUp}
        />
        <StatCard
          title={t("openValue")}
          value={`${formatAmount(summary.openValue)} ر.س`}
          description={t("openDeals", { count: summary.openCount })}
          icon={Target}
        />
        <StatCard
          title={t("wonValue")}
          value={`${formatAmount(summary.wonValue)} ر.س`}
          description={t("wonDeals", { count: summary.wonCount })}
          icon={Trophy}
        />
        <StatCard
          title={t("winRate")}
          value={
            summary.winRate === null ? "—" : `${summary.winRate}%`
          }
          description={t("lostDeals", { count: summary.lostCount })}
          icon={ArrowUpRight}
        />
      </div>

      {opportunities.length === 0 ? (
        <EmptyState
          icon={Target}
          title={t("emptyTitle")}
          description={t("emptyDescription")}
        />
      ) : (
        <div className="grid gap-4 lg:grid-cols-3 xl:grid-cols-5">
          {OPPORTUNITY_STAGE_ORDER.map((stage) => {
            const deals = byStage.get(stage) ?? [];
            const bucket = summary.byStage.find((b) => b.stage === stage);
            const isOpen = isOpenStage(stage);

            return (
              <div
                key={stage}
                className={cn(
                  "flex min-h-[16rem] flex-col rounded-xl border bg-muted/20",
                  isOpen ? "border-border/70" : "border-border/40 bg-muted/10"
                )}
              >
                <div className="flex items-center justify-between gap-2 border-b border-border/60 px-3 py-2.5">
                  <div className="flex items-center gap-2">
                    <span
                      className={cn(
                        "h-2 w-2 rounded-full",
                        stage === CrmOpportunityStage.WON
                          ? "bg-emerald-500"
                          : stage === CrmOpportunityStage.LOST
                            ? "bg-rose-500"
                            : "bg-sky-500"
                      )}
                    />
                    <span className="text-sm font-semibold">
                      {tStages(stage)}
                    </span>
                    <Badge variant="secondary" className="h-5 px-1.5 text-[10px]">
                      {bucket?.count ?? deals.length}
                    </Badge>
                  </div>
                  <span className="font-mono text-[11px] text-muted-foreground">
                    {formatAmount(bucket?.total ?? 0)}
                  </span>
                </div>

                <div className="flex flex-1 flex-col gap-2 p-2">
                  {deals.length === 0 ? (
                    <p className="px-2 py-6 text-center text-xs text-muted-foreground">
                      {t("emptyStage")}
                    </p>
                  ) : (
                    deals.map((opportunity) => (
                      <article
                        key={opportunity.id}
                        className={cn(
                          "group rounded-lg border border-border/70 bg-card p-3 shadow-xs transition-shadow hover:shadow-md",
                          pendingId === opportunity.id && "opacity-60"
                        )}
                      >
                        <button
                          type="button"
                          onClick={() =>
                            router.push(
                              `/crm/opportunities/${opportunity.id}` as unknown as "/dashboard"
                            )
                          }
                          className="block w-full text-start"
                        >
                          <div className="flex items-start justify-between gap-2">
                            <h3 className="line-clamp-2 text-sm font-medium leading-snug text-foreground group-hover:text-primary">
                              {opportunity.title}
                            </h3>
                            <span className="shrink-0 font-mono text-xs font-semibold">
                              {formatAmount(opportunity.value)}
                            </span>
                          </div>

                          <div className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
                            <Building2 className="h-3 w-3 shrink-0" />
                            <span className="truncate">
                              {opportunity.customer.name}
                            </span>
                          </div>

                          {opportunity.expectedCloseDate && (
                            <div className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                              <CalendarClock className="h-3 w-3 shrink-0" />
                              <span>
                                {formatDate(opportunity.expectedCloseDate)}
                              </span>
                            </div>
                          )}

                          <div className="mt-2 flex items-center justify-between gap-2">
                            <span className="rounded bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground">
                              {opportunity.probability}% ·{" "}
                              {formatAmount(
                                weightedValue(
                                  opportunity.value,
                                  opportunity.probability
                                )
                              )}
                            </span>
                            {opportunity._count.quotations > 0 && (
                              <span className="text-[10px] text-muted-foreground">
                                {t("quotesCount", {
                                  count: opportunity._count.quotations,
                                })}
                              </span>
                            )}
                          </div>
                        </button>

                        <DropdownMenu>
                          <DropdownMenuTrigger
                            className="mt-2 flex w-full items-center justify-between rounded-md border border-border/60 px-2 py-1 text-[11px] text-muted-foreground hover:bg-muted"
                            aria-label={t("moveTo")}
                          >
                            <span>{t("moveTo")}</span>
                            <ChevronDown className="h-3 w-3" />
                          </DropdownMenuTrigger>
                          <DropdownMenuContent align="start" className="w-44">
                            <DropdownMenuLabel className="text-[11px]">
                              {t("moveTo")}
                            </DropdownMenuLabel>
                            <DropdownMenuSeparator />
                            {OPPORTUNITY_STAGE_ORDER.filter(
                              (target) => target !== opportunity.stage
                            ).map((target) => (
                              <DropdownMenuItem
                                key={target}
                                onClick={() => move(opportunity.id, target)}
                                className="flex items-center justify-between gap-2 text-xs"
                              >
                                <span>{tStages(target)}</span>
                                <span className="font-mono text-[10px] text-muted-foreground">
                                  {STAGE_DEFAULT_PROBABILITY[target]}%
                                </span>
                              </DropdownMenuItem>
                            ))}
                          </DropdownMenuContent>
                        </DropdownMenu>
                      </article>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-dashed border-border/70 px-4 py-2.5 text-xs text-muted-foreground">
        <span>{t("weightedFootnote")}</span>
        <Button
          variant="link"
          size="sm"
          className="h-auto p-0 text-xs"
          onClick={() => router.push("/crm/opportunities" as unknown as "/dashboard")}
        >
          {t("viewTable")}
        </Button>
      </div>
    </div>
  );
}
