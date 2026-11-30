import { redirect } from "next/navigation";

/**
 * The dashboard top navigation links to /inventory as a section entry point.
 * There is no standalone inventory page, so send the visitor to the products
 * list instead of a 404.
 */
export default async function InventoryIndexPage({
  params,
}: {
  params: Promise<{ locale: string }>;
}) {
  const { locale } = await params;
  redirect(`/${locale}/inventory/products`);
}
