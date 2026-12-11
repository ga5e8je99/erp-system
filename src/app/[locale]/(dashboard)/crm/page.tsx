import { getTranslations } from "next-intl/server";
import { requirePermission } from "@/lib/rbac";
import { PageHeader } from "@/components/shared/page-header";
import { getPipelineBoard } from "@/features/crm/queries/opportunities";
import { PipelineBoard } from "@/features/crm/components/pipeline-board";

interface CrmPipelinePageProps {
  searchParams: Promise<{ search?: string; ownerId?: string }>;
}

/**
 * The pipeline is the front door of CRM: every open deal by stage, with the
 * weighted total the forecast is read from.
 */
export default async function CrmPipelinePage({
  searchParams,
}: CrmPipelinePageProps) {
  await requirePermission("crm.opportunity.view");
  const t = await getTranslations("crm.pipeline");

  const resolvedParams = await searchParams;
  const board = await getPipelineBoard({
    search: resolvedParams.search,
    ownerId: resolvedParams.ownerId,
  });

  return (
    <div className="space-y-6">
      <PageHeader title={t("title")} description={t("subtitle")} />

      <PipelineBoard
        opportunities={board.opportunities}
        summary={board.summary}
      />
    </div>
  );
}
