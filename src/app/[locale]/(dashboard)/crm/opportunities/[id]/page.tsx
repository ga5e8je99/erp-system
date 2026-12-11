import { notFound } from "next/navigation";
import { auth } from "@/lib/auth";
import { hasPermission, requirePermission } from "@/lib/rbac";
import { getOpportunityById } from "@/features/crm/queries/opportunities";
import { getCrmOwnerOptions } from "@/features/crm/queries/leads";
import { OpportunityDetailClient } from "./opportunity-detail-client";

interface OpportunityDetailPageProps {
  params: Promise<{ id: string }>;
}

export default async function OpportunityDetailPage({
  params,
}: OpportunityDetailPageProps) {
  await requirePermission("crm.opportunity.view");
  const { id } = await params;

  const [opportunity, owners, session] = await Promise.all([
    getOpportunityById(id),
    getCrmOwnerOptions(),
    auth(),
  ]);

  if (!opportunity) {
    notFound();
  }

  return (
    <OpportunityDetailClient
      opportunity={opportunity}
      owners={owners}
      canManage={hasPermission(session, "crm.opportunity.manage")}
      canManageQuotes={hasPermission(session, "sales.quotation.manage")}
      canConvertToOrder={hasPermission(session, "sales.order.manage")}
    />
  );
}
