"use client";

import * as React from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import {
  ArrowRight,
  ArrowRightLeft,
  Building2,
  CalendarClock,
  Edit,
  FileText,
  Mail,
  Phone,
  Plus,
  Target,
  UserRound,
} from "lucide-react";
import { CrmOpportunityStage, SalesQuotationStatus } from "@prisma/client";

import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { StatusBadge } from "@/components/shared/status-badge";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { EmptyState } from "@/components/shared/empty-state";
import { QuotationFormDialog } from "@/features/sales/components/quotation-form-dialog";
import { ActivityPanel } from "@/features/crm/components/activity-panel";
import { OpportunityFormDialog } from "@/features/crm/components/opportunity-form-dialog";
import {
  convertOpportunityQuoteAction,
  moveOpportunityStageAction,
} from "@/features/crm/actions/opportunities";
import {
  OPPORTUNITY_STAGE_ORDER,
  isOpenStage,
  isTerminalStage,
  weightedValue,
} from "@/features/crm/services/pipeline";

export interface OpportunityDetail {
  id: string;
  title: string;
  stage: CrmOpportunityStage;
  value: number;
  probability: number;
  expectedCloseDate: Date | string | null;
  lostReason: string | null;
  closedAt: Date | string | null;
  customer: {
    id: string;
    name: string;
    code: string;
    email: string | null;
    phone: string | null;
    balance: number;
    creditLimit: number;
  };
  contact: {
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    jobTitle: string | null;
  } | null;
  owner: { id: string; name: string; email: string } | null;
  lead: {
    id: string;
    name: string;
    company: string | null;
    source: string;
    status: string;
    createdAt: Date | string;
  } | null;
  activities: {
    id: string;
    type: import("@prisma/client").CrmActivityType;
    subject: string | null;
    body: string | null;
    createdAt: Date | string;
    user?: { id: string; name: string; email: string } | null;
  }[];
  quotations: {
    id: string;
    quotationNumber: string;
    status: SalesQuotationStatus;
    issueDate: Date | string;
    expiryDate: Date | string | null;
    total: number;
    subtotal: number;
    tax: number;
    orders: { id: string; orderNumber: string; status: string }[];
    _count: { items: number };
  }[];
}

interface OpportunityDetailClientProps {
  opportunity: OpportunityDetail;
  owners: { id: string; name: string; email: string }[];
  canManage: boolean;
  canManageQuotes: boolean;
  canConvertToOrder: boolean;
}

function money(value: number) {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function OpportunityDetailClient({
  opportunity,
  owners,
  canManage,
  canManageQuotes,
  canConvertToOrder,
}: OpportunityDetailClientProps) {
  const t = useTranslations("crm.opportunities");
  const tStages = useTranslations("crm.stages");
  const tQuote = useTranslations("sales.quotations");
  const router = useRouter();

  const [editOpen, setEditOpen] = React.useState(false);
  const [quoteOpen, setQuoteOpen] = React.useState(false);
  const [convertTarget, setConvertTarget] = React.useState<
    OpportunityDetail["quotations"][number] | null
  >(null);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const open = isOpenStage(opportunity.stage);
  const convertedQuote = opportunity.quotations.find(
    (quotation) => quotation.orders.length > 0
  );

  const moveStage = async (stage: CrmOpportunityStage) => {
    setIsProcessing(true);
    try {
      const res = await moveOpportunityStageAction({
        opportunityId: opportunity.id,
        stage,
      });
      if (res.ok) {
        toast.success(t("stageMoved"));
        router.refresh();
      } else {
        toast.error(t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error);
      }
    } catch {
      toast.error(t("errors.INTERNAL_ERROR"));
    } finally {
      setIsProcessing(false);
    }
  };

  const convert = async () => {
    if (!convertTarget) return;
    setIsProcessing(true);
    try {
      const res = await convertOpportunityQuoteAction({
        opportunityId: opportunity.id,
        quotationId: convertTarget.id,
      });
      if (res.ok) {
        toast.success(t("orderCreated", { number: res.data.orderNumber }));
        setConvertTarget(null);
        router.refresh();
        router.push(
          `/sales/orders/${res.data.orderId}` as unknown as "/dashboard"
        );
      } else {
        toast.error(t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error);
      }
    } catch {
      toast.error(t("errors.INTERNAL_ERROR"));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col items-start justify-between gap-4 sm:flex-row sm:items-center">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => router.push("/crm" as unknown as "/dashboard")}
          className="flex items-center gap-1.5"
        >
          <ArrowRight className="h-4 w-4" />
          <span>{t("backToPipeline")}</span>
        </Button>

        <div className="flex flex-wrap items-center gap-2">
          {canManage && (
            <Select
              value={opportunity.stage}
              onValueChange={(next) => moveStage(next as CrmOpportunityStage)}
              disabled={isProcessing}
            >
              <SelectTrigger className="w-48">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {OPPORTUNITY_STAGE_ORDER.map((stage) => (
                  <SelectItem key={stage} value={stage}>
                    {tStages(stage)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {canManage && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setEditOpen(true)}
              className="flex items-center gap-1.5"
            >
              <Edit className="h-4 w-4" />
              <span>{t("edit")}</span>
            </Button>
          )}

          {canManageQuotes && open && (
            <Button
              size="sm"
              onClick={() => setQuoteOpen(true)}
              className="flex items-center gap-1.5"
            >
              <Plus className="h-4 w-4" />
              <span>{t("createQuote")}</span>
            </Button>
          )}
        </div>
      </div>

      <div className="rounded-xl border bg-card p-6 shadow-sm">
        <div className="flex flex-col items-start justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-2xl font-bold text-primary">
                {opportunity.title}
              </h1>
              <StatusBadge status={opportunity.stage} />
            </div>
            <p className="text-sm text-muted-foreground">
              {t("linkedCustomer")}:{" "}
              <button
                type="button"
                className="font-medium text-foreground hover:underline"
                onClick={() =>
                  router.push(
                    `/sales/customers/${opportunity.customer.id}` as unknown as "/dashboard"
                  )
                }
              >
                {opportunity.customer.name}
              </button>{" "}
              <span className="font-mono text-xs">
                ({opportunity.customer.code})
              </span>
            </p>
          </div>

          <div className="text-end">
            <p className="font-mono text-2xl font-bold">
              {money(opportunity.value)}{" "}
              <span className="text-sm font-normal text-muted-foreground">
                ر.س
              </span>
            </p>
            <p className="text-xs text-muted-foreground">
              {t("weighted")}:{" "}
              <span className="font-mono">
                {money(weightedValue(opportunity.value, opportunity.probability))}
              </span>{" "}
              · {opportunity.probability}%
            </p>
          </div>
        </div>

        <div className="grid gap-4 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Building2 className="h-3.5 w-3.5" />
              {t("customer")}
            </p>
            <p className="text-sm font-medium">{opportunity.customer.name}</p>
            {opportunity.customer.phone && (
              <p className="flex items-center gap-1 text-xs" dir="ltr">
                <Phone className="h-3 w-3" />
                {opportunity.customer.phone}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <UserRound className="h-3.5 w-3.5" />
              {t("contact")}
            </p>
            <p className="text-sm font-medium">
              {opportunity.contact?.name || t("noContact")}
            </p>
            {opportunity.contact?.phone && (
              <p className="flex items-center gap-1 text-xs" dir="ltr">
                <Phone className="h-3 w-3" />
                {opportunity.contact.phone}
              </p>
            )}
            {opportunity.contact?.email && (
              <p className="flex items-center gap-1 text-xs" dir="ltr">
                <Mail className="h-3 w-3" />
                {opportunity.contact.email}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <CalendarClock className="h-3.5 w-3.5" />
              {t("expectedClose")}
            </p>
            <p className="text-sm font-medium">
              {opportunity.expectedCloseDate
                ? new Date(opportunity.expectedCloseDate).toLocaleDateString(
                    "ar-EG"
                  )
                : "—"}
            </p>
            {isTerminalStage(opportunity.stage) && opportunity.closedAt && (
              <p className="text-xs text-muted-foreground">
                {t("closedAt")}:{" "}
                {new Date(opportunity.closedAt).toLocaleDateString("ar-EG")}
              </p>
            )}
          </div>

          <div className="space-y-1">
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <Target className="h-3.5 w-3.5" />
              {t("owner")}
            </p>
            <p className="text-sm font-medium">
              {opportunity.owner?.name || t("unassigned")}
            </p>
            {opportunity.lead && (
              <p className="text-xs text-muted-foreground">
                {t("fromLead")}: {opportunity.lead.name}
              </p>
            )}
          </div>
        </div>

        {opportunity.stage === CrmOpportunityStage.LOST &&
          opportunity.lostReason && (
            <p className="mt-4 rounded-md bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:bg-rose-950/40 dark:text-rose-300">
              {t("lostReason")}: {opportunity.lostReason}
            </p>
          )}
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-3">
            <CardTitle className="text-base">{t("quotations")}</CardTitle>
            {convertedQuote && (
              <Badge variant="secondary" className="text-[10px]">
                {t("convertedBadge", {
                  number: convertedQuote.orders[0]?.orderNumber ?? "",
                })}
              </Badge>
            )}
          </CardHeader>
          <CardContent>
            {opportunity.quotations.length === 0 ? (
              <EmptyState
                compact
                icon={FileText}
                title={t("noQuotes")}
                description={t("noQuotesHint")}
              />
            ) : (
              <ul className="space-y-2">
                {opportunity.quotations.map((quotation) => {
                  const alreadyConverted = quotation.orders.length > 0;
                  const convertible =
                    !alreadyConverted &&
                    (quotation.status === SalesQuotationStatus.DRAFT ||
                      quotation.status === SalesQuotationStatus.SENT);

                  return (
                    <li
                      key={quotation.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/70 p-3"
                    >
                      <div className="space-y-1">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            className="font-mono text-sm font-semibold text-primary hover:underline"
                            onClick={() =>
                              router.push(
                                `/sales/quotations/${quotation.id}` as unknown as "/dashboard"
                              )
                            }
                          >
                            {quotation.quotationNumber}
                          </button>
                          <StatusBadge status={quotation.status} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {new Date(quotation.issueDate).toLocaleDateString(
                            "ar-EG"
                          )}
                          {quotation.expiryDate && (
                            <>
                              {" "}
                              · {t("validUntil")}{" "}
                              {new Date(
                                quotation.expiryDate
                              ).toLocaleDateString("ar-EG")}
                            </>
                          )}
                          {" · "}
                          {t("lineItems", { count: quotation._count.items })}
                        </p>
                      </div>

                      <div className="flex items-center gap-2">
                        <span className="font-mono text-sm font-bold">
                          {money(quotation.total)}
                        </span>
                        {alreadyConverted ? (
                          <Button
                            variant="ghost"
                            size="sm"
                            className="h-8 text-xs"
                            onClick={() =>
                              router.push(
                                `/sales/orders/${quotation.orders[0].id}` as unknown as "/dashboard"
                              )
                            }
                          >
                            {quotation.orders[0].orderNumber}
                          </Button>
                        ) : (
                          canConvertToOrder &&
                          convertible && (
                            <Button
                              variant="outline"
                              size="sm"
                              className="flex h-8 items-center gap-1.5 text-xs text-primary"
                              onClick={() => setConvertTarget(quotation)}
                            >
                              <ArrowRightLeft className="h-3.5 w-3.5" />
                              <span>{tQuote("convertToOrder")}</span>
                            </Button>
                          )
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        <ActivityPanel
          opportunityId={opportunity.id}
          activities={opportunity.activities}
          canManage={canManage}
        />
      </div>

      <OpportunityFormDialog
        open={editOpen}
        onOpenChange={setEditOpen}
        owners={owners}
        opportunity={{
          id: opportunity.id,
          title: opportunity.title,
          customerId: opportunity.customer.id,
          customerName: opportunity.customer.name,
          contactId: opportunity.contact?.id ?? null,
          value: opportunity.value,
          probability: opportunity.probability,
          expectedCloseDate: opportunity.expectedCloseDate
            ? new Date(opportunity.expectedCloseDate).toISOString().split("T")[0]
            : null,
          ownerId: opportunity.owner?.id ?? null,
          stage: opportunity.stage,
        }}
        onSuccess={() => router.refresh()}
      />

      <QuotationFormDialog
        open={quoteOpen}
        onOpenChange={setQuoteOpen}
        opportunityId={opportunity.id}
        lockedCustomer={{
          id: opportunity.customer.id,
          name: opportunity.customer.name,
          code: opportunity.customer.code,
        }}
        onSuccess={() => router.refresh()}
      />

      <ConfirmDialog
        open={Boolean(convertTarget)}
        onOpenChange={(next) => !next && setConvertTarget(null)}
        title={t("convertTitle")}
        description={t("convertConfirm", {
          number: convertTarget?.quotationNumber ?? "",
        })}
        onConfirm={convert}
        confirmText={t("convertConfirmAction")}
        variant="default"
        isLoading={isProcessing}
      />
    </div>
  );
}
