"use client";

import * as React from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { ColumnDef } from "@tanstack/react-table";
import { toast } from "sonner";
import {
  ArrowRightLeft,
  Edit,
  MoreHorizontal,
  Plus,
  Trash2,
} from "lucide-react";
import { CrmLeadSource, CrmLeadStatus } from "@prisma/client";

import { DataTable } from "@/components/shared/data-table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { LeadFormDialog } from "./lead-form-dialog";
import { LeadConvertDialog } from "./lead-convert-dialog";
import { deleteLeadAction } from "../actions/leads";

export interface LeadRow {
  id: string;
  name: string;
  company: string | null;
  email: string | null;
  phone: string | null;
  source: CrmLeadSource;
  status: CrmLeadStatus;
  estimatedValue: number;
  notes: string | null;
  ownerId: string | null;
  owner?: { id: string; name: string; email: string } | null;
  convertedOpportunity?: { id: string; title: string; stage: string } | null;
  createdAt: Date | string;
}

interface LeadsTableProps {
  data: LeadRow[];
  owners: { id: string; name: string; email: string }[];
  pageCount: number;
  currentPage: number;
  pageSize: number;
  totalRecords: number;
}

export function LeadsTable({
  data,
  owners,
  pageCount,
  totalRecords,
}: LeadsTableProps) {
  const t = useTranslations("crm.leads");
  const tSources = useTranslations("crm.sources");
  const router = useRouter();

  const [formOpen, setFormOpen] = React.useState(false);
  const [editing, setEditing] = React.useState<LeadRow | null>(null);
  const [converting, setConverting] = React.useState<LeadRow | null>(null);
  const [deleting, setDeleting] = React.useState<LeadRow | null>(null);
  const [isProcessing, setIsProcessing] = React.useState(false);

  const handleDelete = async () => {
    if (!deleting) return;
    setIsProcessing(true);
    try {
      const res = await deleteLeadAction(deleting.id);
      if (res.ok) {
        toast.success(t("deleteSuccess"));
        router.refresh();
      } else {
        toast.error(t.has(`errors.${res.error}`) ? t(`errors.${res.error}`) : res.error);
      }
    } catch {
      toast.error(t("errors.INTERNAL_ERROR"));
    } finally {
      setIsProcessing(false);
      setDeleting(null);
    }
  };

  const columns = React.useMemo<ColumnDef<LeadRow>[]>(
    () => [
      {
        accessorKey: "name",
        header: t("contactName"),
        cell: ({ row }) => (
          <div>
            <span className="font-medium">{row.original.name}</span>
            {row.original.company && (
              <span className="block text-xs text-muted-foreground">
                {row.original.company}
              </span>
            )}
          </div>
        ),
      },
      {
        accessorKey: "phone",
        header: t("contact"),
        cell: ({ row }) => (
          <div className="space-y-0.5 text-xs" dir="ltr">
            {row.original.phone && (
              <span className="block font-mono">{row.original.phone}</span>
            )}
            {row.original.email && (
              <span className="block text-muted-foreground">
                {row.original.email}
              </span>
            )}
            {!row.original.phone && !row.original.email && (
              <span className="text-muted-foreground">—</span>
            )}
          </div>
        ),
      },
      {
        accessorKey: "source",
        header: t("source"),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {tSources(row.original.source)}
          </span>
        ),
      },
      {
        accessorKey: "estimatedValue",
        header: t("estimatedValue"),
        cell: ({ row }) => (
          <span className="font-mono text-xs font-semibold">
            {Number(row.original.estimatedValue).toLocaleString(undefined, {
              minimumFractionDigits: 2,
            })}
          </span>
        ),
      },
      {
        accessorKey: "owner",
        header: t("owner"),
        cell: ({ row }) => (
          <span className="text-xs text-muted-foreground">
            {row.original.owner?.name || t("unassigned")}
          </span>
        ),
      },
      {
        accessorKey: "status",
        header: t("status"),
        cell: ({ row }) => <StatusBadge status={row.original.status} />,
      },
      {
        id: "actions",
        header: t("actions"),
        cell: ({ row }) => {
          const lead = row.original;
          const isConverted = lead.status === CrmLeadStatus.CONVERTED;
          const isDisqualified = lead.status === CrmLeadStatus.DISQUALIFIED;

          return (
            <div className="flex items-center justify-end gap-1">
              {!isConverted && !isDisqualified && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setConverting(lead)}
                  className="flex h-8 items-center gap-1.5 text-xs text-primary hover:bg-primary/10 hover:text-primary"
                >
                  <ArrowRightLeft className="h-3.5 w-3.5" />
                  <span>{t("convert")}</span>
                </Button>
              )}

              {isConverted && lead.convertedOpportunity && (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() =>
                    router.push(
                      `/crm/opportunities/${lead.convertedOpportunity!.id}` as unknown as "/dashboard"
                    )
                  }
                  className="h-8 text-xs"
                >
                  {t("openOpportunity")}
                </Button>
              )}

              <DropdownMenu>
                <DropdownMenuTrigger className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-muted">
                  <span className="sr-only">{t("actions")}</span>
                  <MoreHorizontal className="h-4 w-4" />
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-44">
                  <DropdownMenuItem
                    disabled={isConverted}
                    onClick={() => {
                      setEditing(lead);
                      setFormOpen(true);
                    }}
                    className="flex cursor-pointer items-center gap-2"
                  >
                    <Edit className="h-4 w-4" />
                    <span>{t("editLead")}</span>
                  </DropdownMenuItem>
                  {!isConverted && (
                    <>
                      <DropdownMenuSeparator />
                      <DropdownMenuItem
                        onClick={() => setDeleting(lead)}
                        className="flex cursor-pointer items-center gap-2 text-destructive focus:text-destructive"
                      >
                        <Trash2 className="h-4 w-4" />
                        <span>{t("deleteLead")}</span>
                      </DropdownMenuItem>
                    </>
                  )}
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          );
        },
      },
    ],
    [t, tSources, router]
  );

  return (
    <div className="space-y-4">
      <DataTable
        columns={columns}
        data={data}
        pageCount={pageCount}
        totalCount={totalRecords}
        searchPlaceholder={t("searchPlaceholder")}
        filterSlot={
          <Button
            size="sm"
            className="flex h-9 items-center gap-1.5"
            onClick={() => {
              setEditing(null);
              setFormOpen(true);
            }}
          >
            <Plus className="h-4 w-4" />
            <span>{t("addLead")}</span>
          </Button>
        }
      />

      <LeadFormDialog
        open={formOpen}
        onOpenChange={(open) => {
          setFormOpen(open);
          if (!open) setEditing(null);
        }}
        lead={
          editing
            ? {
                id: editing.id,
                name: editing.name,
                company: editing.company,
                email: editing.email,
                phone: editing.phone,
                source: editing.source,
                status: editing.status,
                estimatedValue: Number(editing.estimatedValue),
                ownerId: editing.ownerId,
                notes: editing.notes,
              }
            : null
        }
        owners={owners}
        onSuccess={() => router.refresh()}
      />

      <LeadConvertDialog
        lead={
          converting
            ? {
                id: converting.id,
                name: converting.name,
                company: converting.company,
                estimatedValue: Number(converting.estimatedValue),
              }
            : null
        }
        onOpenChange={(open) => !open && setConverting(null)}
        onSuccess={() => router.refresh()}
      />

      <ConfirmDialog
        open={Boolean(deleting)}
        onOpenChange={(open) => !open && setDeleting(null)}
        title={t("deleteLead")}
        description={t("deleteConfirm", { name: deleting?.name ?? "" })}
        onConfirm={handleDelete}
        confirmText={t("deleteLead")}
        variant="destructive"
        isLoading={isProcessing}
      />
    </div>
  );
}
