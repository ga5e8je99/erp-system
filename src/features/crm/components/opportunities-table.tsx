"use client";

import * as React from "react";
import { useRouter } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { ColumnDef } from "@tanstack/react-table";
import { Eye, MoreHorizontal, Plus } from "lucide-react";
import { CrmOpportunityStage } from "@prisma/client";

import { DataTable } from "@/components/shared/data-table";
import { Button } from "@/components/ui/button";
import { StatusBadge } from "@/components/shared/status-badge";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { OpportunityFormDialog } from "./opportunity-form-dialog";
import { weightedValue } from "../services/pipeline";

export interface OpportunityRow {
  id: string;
  title: string;
  stage: CrmOpportunityStage;
  value: number;
  probability: number;
  expectedCloseDate: Date | string | null;
  customerId: string;
  customer: { id: string; name: string; code: string };
  contact?: { id: string; name: string } | null;
  owner?: { id: string; name: string } | null;
  _count: { quotations: number; activities: number };
}

interface OpportunitiesTableProps {
  data: OpportunityRow[];
  owners: { id: string; name: string; email: string }[];
  pageCount: number;
  currentPage: number;
  pageSize: number;
  totalRecords: number;
}

export function OpportunitiesTable({
  data,
  owners,
  pageCount,
  totalRecords,
}: OpportunitiesTableProps) {
  const t = useTranslations("crm.opportunities");
  const router = useRouter();
  const [formOpen, setFormOpen] = React.useState(false);

  const columns = React.useMemo<ColumnDef<OpportunityRow>[]>(
    () => [
      {
        accessorKey: "title",
        header: t("title"),
        cell: ({ row }) => (
          <div>
            <span
              className="cursor-pointer font-medium hover:underline"
              onClick={() =>
                router.push(
                  `/crm/opportunities/${row.original.id}` as unknown as "/dashboard"
                )
              }
            >
              {row.original.title}
            </span>
            <span className="block text-xs text-muted-foreground">
              {row.original.customer.name}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "stage",
        header: t("stage"),
        cell: ({ row }) => <StatusBadge status={row.original.stage} />,
      },
      {
        accessorKey: "value",
        header: t("value"),
        cell: ({ row }) => (
          <div className="text-end">
            <span className="block font-mono text-xs font-semibold">
              {Number(row.original.value).toLocaleString(undefined, {
                minimumFractionDigits: 2,
              })}
            </span>
            <span className="block font-mono text-[10px] text-muted-foreground">
              {weightedValue(
                row.original.value,
                row.original.probability
              ).toLocaleString(undefined, { maximumFractionDigits: 2 })}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "probability",
        header: t("probability"),
        cell: ({ row }) => (
          <span className="font-mono text-xs">{row.original.probability}%</span>
        ),
      },
      {
        accessorKey: "expectedCloseDate",
        header: t("expectedClose"),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground">
            {row.original.expectedCloseDate
              ? new Date(row.original.expectedCloseDate).toLocaleDateString(
                  "ar-EG"
                )
              : "—"}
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
        id: "actions",
        header: t("actions"),
        cell: ({ row }) => (
          <div className="flex items-center justify-end gap-1">
            <DropdownMenu>
              <DropdownMenuTrigger className="inline-flex h-8 w-8 items-center justify-center rounded-md text-sm font-medium transition-colors hover:bg-muted">
                <span className="sr-only">{t("actions")}</span>
                <MoreHorizontal className="h-4 w-4" />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="w-44">
                <DropdownMenuItem
                  onClick={() =>
                    router.push(
                      `/crm/opportunities/${row.original.id}` as unknown as "/dashboard"
                    )
                  }
                  className="flex cursor-pointer items-center gap-2"
                >
                  <Eye className="h-4 w-4" />
                  <span>{t("details")}</span>
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        ),
      },
    ],
    [t, router]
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
            onClick={() => setFormOpen(true)}
          >
            <Plus className="h-4 w-4" />
            <span>{t("addOpportunity")}</span>
          </Button>
        }
      />

      <OpportunityFormDialog
        open={formOpen}
        onOpenChange={setFormOpen}
        owners={owners}
        onSuccess={(id) => {
          router.refresh();
          router.push(`/crm/opportunities/${id}` as unknown as "/dashboard");
        }}
      />
    </div>
  );
}
