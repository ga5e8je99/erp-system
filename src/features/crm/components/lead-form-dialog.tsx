"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { toast } from "sonner";
import { CrmLeadSource, CrmLeadStatus } from "@prisma/client";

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
import { Textarea } from "@/components/ui/textarea";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { LEAD_SOURCE_ORDER } from "../services/pipeline";
import { createLeadAction, updateLeadAction } from "../actions/leads";

export interface LeadFormValues {
  id?: string;
  name: string;
  company?: string | null;
  email?: string | null;
  phone?: string | null;
  source: CrmLeadSource;
  status: CrmLeadStatus;
  estimatedValue: number;
  ownerId?: string | null;
  notes?: string | null;
}

interface LeadFormDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  lead?: LeadFormValues | null;
  owners: { id: string; name: string; email: string }[];
  onSuccess?: () => void;
}

const EMPTY: LeadFormValues = {
  name: "",
  company: "",
  email: "",
  phone: "",
  source: CrmLeadSource.WEBSITE,
  status: CrmLeadStatus.NEW,
  estimatedValue: 0,
  ownerId: "",
  notes: "",
};

export function LeadFormDialog({
  open,
  onOpenChange,
  lead,
  owners,
  onSuccess,
}: LeadFormDialogProps) {
  const t = useTranslations("crm.leads");
  const tSources = useTranslations("crm.sources");
  const tStatuses = useTranslations("crm.statuses");
  const isEditing = Boolean(lead?.id);

  const [values, setValues] = React.useState<LeadFormValues>(EMPTY);
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const [fieldErrors, setFieldErrors] = React.useState<Record<string, string[]>>(
    {}
  );

  React.useEffect(() => {
    if (!open) return;
    setValues(lead ? { ...EMPTY, ...lead } : EMPTY);
    setFieldErrors({});
  }, [open, lead]);

  const set = <K extends keyof LeadFormValues>(
    key: K,
    value: LeadFormValues[K]
  ) => setValues((prev) => ({ ...prev, [key]: value }));

  const submit = async () => {
    setIsSubmitting(true);
    setFieldErrors({});
    try {
      const payload = {
        name: values.name,
        company: values.company ?? "",
        email: values.email ?? "",
        phone: values.phone ?? "",
        source: values.source,
        status: values.status,
        estimatedValue: Number(values.estimatedValue) || 0,
        ownerId: values.ownerId ?? "",
        notes: values.notes ?? "",
      };

      const res = isEditing && lead?.id
        ? await updateLeadAction(lead.id, payload)
        : await createLeadAction(payload);

      if (res.ok) {
        toast.success(isEditing ? t("updateSuccess") : t("createSuccess"));
        onOpenChange(false);
        onSuccess?.();
      } else {
        if (res.fieldErrors) setFieldErrors(res.fieldErrors);
        toast.error(t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error);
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
          <DialogTitle>{isEditing ? t("editLead") : t("addLead")}</DialogTitle>
          <DialogDescription>{t("formHint")}</DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="lead-name">{t("contactName")} *</Label>
              <Input
                id="lead-name"
                value={values.name}
                onChange={(e) => set("name", e.target.value)}
                aria-invalid={Boolean(fieldErrors.name)}
              />
              {fieldErrors.name && (
                <p className="text-xs text-destructive">{fieldErrors.name[0]}</p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-company">{t("company")}</Label>
              <Input
                id="lead-company"
                value={values.company ?? ""}
                onChange={(e) => set("company", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-email">{t("email")}</Label>
              <Input
                id="lead-email"
                type="email"
                dir="ltr"
                value={values.email ?? ""}
                onChange={(e) => set("email", e.target.value)}
                aria-invalid={Boolean(fieldErrors.email)}
              />
              {fieldErrors.email && (
                <p className="text-xs text-destructive">
                  {fieldErrors.email[0]}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="lead-phone">{t("phone")}</Label>
              <Input
                id="lead-phone"
                dir="ltr"
                value={values.phone ?? ""}
                onChange={(e) => set("phone", e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>{t("source")}</Label>
              <Select
                value={values.source}
                onValueChange={(value) => set("source", value as CrmLeadSource)}
              >
                <SelectTrigger className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {LEAD_SOURCE_ORDER.map((source) => (
                    <SelectItem key={source} value={source}>
                      {tSources(source)}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            {isEditing && (
              <div className="space-y-1.5">
                <Label>{t("status")}</Label>
                <Select
                  value={values.status}
                  onValueChange={(value) =>
                    set("status", value as CrmLeadStatus)
                  }
                >
                  <SelectTrigger className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {[
                      CrmLeadStatus.NEW,
                      CrmLeadStatus.CONTACTED,
                      CrmLeadStatus.QUALIFIED,
                      CrmLeadStatus.DISQUALIFIED,
                    ].map((status) => (
                      <SelectItem key={status} value={status}>
                        {tStatuses(status)}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label htmlFor="lead-value">{t("estimatedValue")}</Label>
              <Input
                id="lead-value"
                type="number"
                min={0}
                step="0.01"
                dir="ltr"
                value={values.estimatedValue}
                onChange={(e) =>
                  set("estimatedValue", Number(e.target.value) || 0)
                }
                aria-invalid={Boolean(fieldErrors.estimatedValue)}
              />
              {fieldErrors.estimatedValue && (
                <p className="text-xs text-destructive">
                  {fieldErrors.estimatedValue[0]}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <Label>{t("owner")}</Label>
              <Select
                value={values.ownerId || "none"}
                onValueChange={(value) =>
                  set("ownerId", value === "none" ? "" : value)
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

          <div className="space-y-1.5">
            <Label htmlFor="lead-notes">{t("notes")}</Label>
            <Textarea
              id="lead-notes"
              rows={3}
              value={values.notes ?? ""}
              onChange={(e) => set("notes", e.target.value)}
            />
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
