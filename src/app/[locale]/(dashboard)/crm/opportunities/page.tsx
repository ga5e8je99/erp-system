import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/rbac";
import { PageHeader } from "@/components/shared/page-header";
import { getOpportunities } from "@/features/crm/queries/opportunities";
import { getCrmOwnerOptions } from "@/features/crm/queries/leads";
import { OpportunitiesTable } from "@/features/crm/components/opportunities-table";
import { CrmOpportunityStage } from "@prisma/client";

interface OpportunitiesPageProps {
  searchParams: Promise<{
    page?: string;
    pageSize?: string;
    search?: string;
    stage?: string;
  }>;
}

export default async function OpportunitiesPage({
  searchParams,
}: OpportunitiesPageProps) {
  await requirePermission("crm.opportunity.view");
  const t = await getTranslations("crm.opportunities");

  const resolvedParams = await searchParams;
  const page = Number(resolvedParams.page) || 1;
  const pageSize = Number(resolvedParams.pageSize) || 20;
  const stage = resolvedParams.stage as CrmOpportunityStage | "all" | undefined;

  const [result, owners] = await Promise.all([
    getOpportunities({
      page,
      pageSize,
      search: resolvedParams.search,
      stage,
    }),
    getCrmOwnerOptions(),
  ]);

  return (
    <div className="space-y-6">
      <PageHeader title={t("listTitle")} description={t("listSubtitle")} />

      <OpportunitiesTable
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
