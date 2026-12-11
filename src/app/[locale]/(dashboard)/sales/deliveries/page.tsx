import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/rbac";
import { PageHeader } from "@/components/shared/page-header";
import { getDeliveryNotes } from "@/features/sales/queries/deliveries";
import { DeliveryNotesTable } from "@/features/sales/components/delivery-notes-table";

interface DeliveriesPageProps {
  searchParams: Promise<{
    page?: string;
    pageSize?: string;
    search?: string;
    orderId?: string;
    customerId?: string;
  }>;
}

export default async function DeliveriesPage({ searchParams }: DeliveriesPageProps) {
  await requirePermission("sales.order.view");
  const t = await getTranslations("sales.deliveries");

  const resolvedParams = await searchParams;
  const page = Number(resolvedParams.page) || 1;
  const pageSize = Number(resolvedParams.pageSize) || 20;

  const result = await getDeliveryNotes({
    page,
    pageSize,
    search: resolvedParams.search,
    orderId: resolvedParams.orderId,
    customerId: resolvedParams.customerId,
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("subtitle")} />

      <DeliveryNotesTable
        data={result.items}
        pageCount={result.pagination.totalPages}
        totalRecords={result.pagination.total}
      />
    </div>
  );
}
