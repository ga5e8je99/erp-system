"use client";

import * as React from "react";
import { Link } from "@/i18n/routing";
import { useTranslations } from "next-intl";
import { ColumnDef } from "@tanstack/react-table";
import { Truck } from "lucide-react";

import { DataTable } from "@/components/shared/data-table";

export interface DeliveryNoteTableRow {
  id: string;
  noteNumber: string;
  deliveryDate: Date | string;
  customer: { id: string; code: string; name: string };
  warehouse: { id: string; code: string; name: string };
  order: { id: string; orderNumber: string; status: string } | null;
  items: Array<{ id: string; quantity: number; product: { name: string; sku: string } }>;
  totalQuantity: number;
}

interface DeliveryNotesTableProps {
  data: DeliveryNoteTableRow[];
  pageCount: number;
  totalRecords: number;
}

export function DeliveryNotesTable({
  data,
  pageCount,
  totalRecords,
}: DeliveryNotesTableProps) {
  const t = useTranslations("sales.deliveries");

  const columns = React.useMemo<ColumnDef<DeliveryNoteTableRow>[]>(
    () => [
      {
        accessorKey: "noteNumber",
        header: t("noteNumber"),
        cell: ({ row }) => (
          <span className="font-mono font-medium text-xs bg-muted px-2 py-1 rounded">
            {row.original.noteNumber}
          </span>
        ),
      },
      {
        accessorKey: "order",
        header: t("orderNumber"),
        cell: ({ row }) => {
          const order = row.original.order;
          if (!order) return <span className="text-xs text-muted-foreground">-</span>;
          return (
            <Link
              href={`/sales/orders/${order.id}`}
              className="font-mono text-xs font-medium hover:underline text-foreground block"
            >
              {order.orderNumber}
            </Link>
          );
        },
      },
      {
        accessorKey: "customer",
        header: t("customer"),
        cell: ({ row }) => (
          <div>
            <Link
              href={`/sales/customers/${row.original.customer.id}`}
              className="font-medium hover:underline text-foreground block"
            >
              {row.original.customer.name}
            </Link>
            <span className="font-mono text-xs text-muted-foreground">
              {row.original.customer.code}
            </span>
          </div>
        ),
      },
      {
        accessorKey: "warehouse",
        header: t("warehouse"),
        cell: ({ row }) => (
          <span className="text-sm font-medium">{row.original.warehouse.name}</span>
        ),
      },
      {
        accessorKey: "deliveryDate",
        header: t("deliveryDate"),
        cell: ({ row }) => (
          <span className="font-mono text-xs">
            {new Date(row.original.deliveryDate).toLocaleDateString()}
          </span>
        ),
      },
      {
        accessorKey: "totalQuantity",
        header: t("deliveredQty"),
        cell: ({ row }) => (
          <span className="font-mono text-center block">{row.original.totalQuantity}</span>
        ),
      },
    ],
    [t]
  );

  return (
    <DataTable
      columns={columns}
      data={data}
      pageCount={pageCount}
      totalCount={totalRecords}
      searchPlaceholder={t("searchPlaceholder")}
      filterSlot={
        <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Truck className="h-4 w-4" />
          <span>{t("raisedFromOrders")}</span>
        </div>
      }
    />
  );
}
