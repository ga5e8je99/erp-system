"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CrmOpportunityStage } from "@prisma/client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { ComboboxAsync, ComboboxOption } from "@/components/shared/combobox-async";
import {
  createOpportunityAction,
  updateOpportunityAction,
} from "../actions/opportunities";
import {
  OPPORTUNITY_STAGE_ORDER,
  STAGE_DEFAULT_PROBABILITY,
  weightedValue,
} from "../services/pipeline";

export interface OpportunityFormValues {
  id?: string;
  title: string;
  customerId: string;
  customerName?: string;
  contactId?: string | null;
  value: number;
  probability: number;
  expectedCloseDate?: string | null;
  ownerId?: string | null;
  stage?: CrmOpportunityStage;
}

interface OpportunityFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  opportunity?: OpportunityFormValues | null;
  owners: { id: string; name: string; email: string }[];
  /** Locks the customer, for the case where the deal already belongs to one. */
  lockedCustomer?: { id: string; name: string };
  onSuccess?: (id: string) => void;
}

function todayPlus(days: number) {
  return new Date(Date.now() + days * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];
}

export function OpportunityFormDialog({
  open,
  onOpenChange,
  opportunity,
  owners,
  lockedCustomer,
  onSuccess,
}: OpportunityFormDialogProps) {
  const t = useTranslations("crm.opportunities");
  const tStages = useTranslations("crm.stages");
  const isEditing = Boolean(opportunity?.id);

  const [title, setTitle] = React.useState("");
  const [customerId, setCustomerId] = React.useState("");
  const [customerOption, setCustomerOption] = React.useState<
    ComboboxOption | undefined
  >(undefined);
  const [value, setValue] = React.useState(0);
  const [stage, setStage] = React.useState<CrmOpportunityStage>(
    CrmOpportunityStage.QUALIFICATION
  );
  const [probability, setProbability] = React.useState(
    STAGE_DEFAULT_PROBABILITY[CrmOpportunityStage.QUALIFICATION]
  );
  const [expectedCloseDate, setExpectedCloseDate] = React.useState(
    todayPlus(30)
  );
  const [ownerId, setOwnerId] = React.useState("");
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>(
    {}
  );

  React.useEffect(() => {
    if (!open) return;
    setTitle(opportunity?.title ?? "");
    setCustomerId(opportunity?.customerId ?? lockedCustomer?.id ?? "");
    setCustomerOption(
      opportunity?.customerId
        ? {
            value: opportunity.customerId,
            label: opportunity.customerName ?? "",
          }
        : lockedCustomer
          ? { value: lockedCustomer.id, label: lockedCustomer.name }
          : undefined
    );
    setValue(Number(opportunity?.value) || 0);
    setStage(opportunity?.stage ?? CrmOpportunityStage.QUALIFICATION);
    setProbability(
      opportunity?.probability ??
        STAGE_DEFAULT_PROBABILITY[CrmOpportunityStage.QUALIFICATION]
    );
    setExpectedCloseDate(opportunity?.expectedCloseDate || todayPlus(30));
    setOwnerId(opportunity?.ownerId ?? "");
    setFieldErrors({});
  }, [open, opportunity, lockedCustomer]);

  const loadCustomers = React.useCallback(async (query: string) => {
    try {
      const res = await fetch(
        `/api/sales/customers/search?q=${encodeURIComponent(query)}`
      );
      if (!res.ok) return [];
      const data = await res.json();
      return (data.items ?? []).map(
        (item: { id: string; name: string; code: string }) => ({
          value: item.id,
          label: `${item.name} (${item.code})`,
        })
      );
    } catch {
      return [];
    }
  }, []);

  const submit = async () => {
    setIsSubmitting(true);
    setFieldErrors({});
    try {
      const payload = {
        title,
        customerId,
        contactId: opportunity?.contactId ?? "",
        value,
        probability,
        expectedCloseDate,
        ownerId,
      };

      const res =
        isEditing && opportunity?.id
          ? await updateOpportunityAction(opportunity.id, payload)
          : await createOpportunityAction(payload);

      if (res.ok) {
        toast.success(isEditing ? t("updateSuccess") : t("createSuccess"));
        onOpenChange(false);
        onSuccess?.(res.data.id);
      } else {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(
          t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error
        );
      }
    } catch {
      toast.error(t("errors.INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>
            {isEditing ? t("editOpportunity") : t("addOpportunity")}
          </DialogTitle>
          <DialogDescription>{t("formHint")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="opp-title">{t("title")} *</Label>
            <Input
              id="opp-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              aria-invalid={Boolean(fieldErrors.title)}
            />
            {fieldErrors.title && (
              <p className="text-xs text-destructive">{fieldErrors.title[0]}</p>
            )}
          </div>

          {!lockedCustomer && (
            <div className="space-y-1.5">
              <Label>{t("customer")} *</Label>
              <ComboboxAsync
                value={customerId}
                onChange={(id, option) => {
                  setCustomerId(id);
                  setCustomerOption(option);
                }}
                loadOptions={loadCustomers}
                placeholder={t("selectCustomer")}
                searchPlaceholder={t("searchCustomer")}
              />
              {fieldErrors.customerId && (
                <p className="text-xs text-destructive">
                  {fieldErrors.customerId[0]}
                </p>
              )}
            </div>
          )}

          {lockedCustomer && (
            <div className="rounded-lg border border-border/70 bg-muted/30 px-3 py-2 text-xs">
              <span className="text-muted-foreground">{t("customer")}: </span>
              <span className="font-medium">{customerOption?.label}</span>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="opp-value">{t("value")}</Label>
              <Input
                id="opp-value"
                type="number"
                min={0}
                step="0.01"
                dir="ltr"
                value={value}
                onChange={(e) => setValue(Number(e.target.value) || 0)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="opp-close">{t("expectedClose")}</Label>
              <Input
                id="opp-close"
                type="date"
                dir="ltr"
                value={expectedCloseDate}
                onChange={(e) => setExpectedCloseDate(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("stage")}</Label>
              <Select
                value={stage}
                onValueChange={(next) => {
                  const parsed = next as CrmOpportunityStage;
                  setStage(parsed);
                  setProbability(STAGE_DEFAULT_PROBABILITY[parsed]);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {OPPORTUNITY_STAGE_ORDER.map((item) => (
                    <SelectItem key={item} value={item}>
                      {tStages(item)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="opp-probability">{t("probability")}</Label>
              <Input
                id="opp-probability"
                type="number"
                min={0}
                max={100}
                step="1"
                dir="ltr"
                value={probability}
                onChange={(e) =>
                  setProbability(
                    Math.min(100, Math.max(0, Number(e.target.value) || 0))
                  )
                }
              />
              <p className="text-[11px] text-muted-foreground">
                {t("weightedHint", {
                  amount: weightedValue(value, probability).toLocaleString(
                    undefined,
                    { maximumFractionDigits: 2 }
                  ),
                })}
              </p>
            </div>

            <div className="space-y-1.5 sm:col-span-2">
              <Label>{t("owner")}</Label>
              <Select
                value={ownerId || "none"}
                onValueChange={(next) =>
                  setOwnerId(!next || next === "none" ? "" : next)
                }
              >
                <SelectTrigger className="w-full">
                  <SelectValue placeholder={t("unassigned")} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">{t("unassigned")}</SelectItem>
                  {owners.map((owner) => (
                    <SelectItem key={owner.id} value={owner.id}>
                      {owner.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={submit} disabled={isSubmitting}>
            {isSubmitting ? t("saving") : t("save")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
