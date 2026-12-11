"use client";

import * as React from "react";
import { useRouter } from "@/i18n/routing";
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
import { convertLeadAction } from "../actions/leads";
import {
  OPPORTUNITY_STAGE_ORDER,
  STAGE_DEFAULT_PROBABILITY,
} from "../services/pipeline";

export interface ConvertibleLead {
  id: string;
  name: string;
  company?: string | null;
  estimatedValue: number;
}

interface LeadConvertDialogProps {
  lead: ConvertibleLead | null;
  onOpenChange: (open: boolean) => void;
  onSuccess?: () => void;
}

function defaultCloseDate() {
  return new Date(Date.now() + 30 * 24 * 60 * 60 * 1000)
    .toISOString()
    .split("T")[0];
}

export function LeadConvertDialog({
  lead,
  onOpenChange,
  onSuccess,
}: LeadConvertDialogProps) {
  const t = useTranslations("crm.leads");
  const tStages = useTranslations("crm.stages");
  const router = useRouter();

  const [title, setTitle] = React.useState("");
  const [value, setValue] = React.useState(0);
  const [stage, setStage] = React.useState<CrmOpportunityStage>(
    CrmOpportunityStage.QUALIFICATION
  );
  const [probability, setProbability] = React.useState(
    STAGE_DEFAULT_PROBABILITY[CrmOpportunityStage.QUALIFICATION]
  );
  const [expectedCloseDate, setExpectedCloseDate] = React.useState(
    defaultCloseDate()
  );
  const [isSubmitting, setIsSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!lead) return;
    setTitle(lead.company?.trim() || lead.name);
    setValue(Number(lead.estimatedValue) || 0);
    setStage(CrmOpportunityStage.QUALIFICATION);
    setProbability(
      STAGE_DEFAULT_PROBABILITY[CrmOpportunityStage.QUALIFICATION]
    );
    setExpectedCloseDate(defaultCloseDate());
  }, [lead]);

  const submit = async () => {
    if (!lead) return;
    setIsSubmitting(true);
    try {
      const res = await convertLeadAction({
        leadId: lead.id,
        opportunityTitle: title,
        value,
        stage,
        probability,
        expectedCloseDate,
      });

      if (res.ok) {
        toast.success(t("convertSuccess"));
        onOpenChange(false);
        onSuccess?.();
        router.push(
          `/crm/opportunities/${res.data.opportunityId}` as unknown as "/dashboard"
        );
      } else {
        toast.error(t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error);
      }
    } catch {
      toast.error(t("errors.INTERNAL_ERROR"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Dialog open={Boolean(lead)} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{t("convertTitle")}</DialogTitle>
          <DialogDescription>
            {t("convertDescription", { name: lead?.company || lead?.name || "" })}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-dashed border-border/70 bg-muted/20 p-3 text-xs text-muted-foreground">
            {t("convertCreatesHint")}
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="convert-title">{t("opportunityTitle")}</Label>
            <Input
              id="convert-title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="convert-value">{t("opportunityValue")}</Label>
              <Input
                id="convert-value"
                type="number"
                min={0}
                step="0.01"
                dir="ltr"
                value={value}
                onChange={(e) => setValue(Number(e.target.value) || 0)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="convert-close">{t("expectedClose")}</Label>
              <Input
                id="convert-close"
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
                  {OPPORTUNITY_STAGE_ORDER.filter(
                    (item) => item !== CrmOpportunityStage.WON && item !== CrmOpportunityStage.LOST
                  ).map((item) => (
                    <SelectItem key={item} value={item}>
                      {tStages(item)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="convert-probability">{t("probability")}</Label>
              <Input
                id="convert-probability"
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
            </div>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)}>
            {t("cancel")}
          </Button>
          <Button onClick={submit} disabled={isSubmitting}>
            {isSubmitting ? t("converting") : t("convert")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
