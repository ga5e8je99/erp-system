import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/rbac";
import { PageHeader } from "@/components/shared/page-header";
import { getLeads, getCrmOwnerOptions } from "@/features/crm/queries/leads";
import { LeadsTable } from "@/features/crm/components/leads-table";
import { CrmLeadStatus } from "@prisma/client";

interface LeadsPageProps {
  searchParams: Promise<{
    page?: string;
    pageSize?: string;
    search?: string;
    status?: string;
  }>;
}

export default async function LeadsPage({ searchParams }: LeadsPageProps) {
  await requirePermission("crm.lead.view");
  const t = await getTranslations("crm.leads");

  const resolvedParams = await searchParams;
  const page = Number(resolvedParams.page) || 1;
  const pageSize = Number(resolvedParams.pageSize) || 20;
  const status = resolvedParams.status as CrmLeadStatus | "all" | undefined;

  const [result, owners] = await Promise.all([
    getLeads({
      page,
      pageSize,
      search: resolvedParams.search,
      status,
    }),
    getCrmOwnerOptions(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("subtitle")} />

      <LeadsTable
        data={result.items}
        owners={owners}
        pageCount={result.pagination.totalPages}
        currentPage={result.pagination.page}
        pageSize={result.pagination.pageSize}
        totalRecords={result.pagination.total}
      />
    </div>
  );
}
