import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { hasPermission } from "@/lib/rbac";
import { db } from "@/lib/db";
import { PurchaseOrderStatus, PurchaseInvoiceStatus } from "@prisma/client";

/**
 * Matching options for a supplier invoice: the purchase orders of a supplier and
 * their receipts, with the quantity still waiting to be invoiced per receipt line.
 * Used by the invoice form so a posted invoice can clear GRNI instead of
 * capitalising the purchase into inventory a second time.
 */
export async function GET(request: NextRequest) {
  const session = await auth();
  if (!session?.user) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const hasAccess =
    hasPermission(session, "purchasing.invoice.create") ||
    hasPermission(session, "purchasing.invoice.post") ||
    hasPermission(session, "purchasing.order.view");

  if (!hasAccess) {
    return NextResponse.json(
      { error: "Forbidden: Missing required purchasing permission" },
      { status: 403 }
    );
  }

  const supplierId = request.nextUrl.searchParams.get("supplierId") || "";
  if (!supplierId) {
    return NextResponse.json({ orders: [], receipts: [] });
  }

  const orders = await db.purchaseOrder.findMany({
    where: {
      supplierId,
      status: {
        in: [
          PurchaseOrderStatus.SENT,
          PurchaseOrderStatus.PARTIALLY_RECEIVED,
          PurchaseOrderStatus.RECEIVED,
        ],
      },
    },
    take: 50,
    orderBy: { issueDate: "desc" },
    select: { id: true, poNumber: true, status: true, total: true },
  });

  const receipts = await db.goodsReceipt.findMany({
    where: { supplierId },
    take: 50,
    orderBy: { receiveDate: "desc" },
    select: {
      id: true,
      receiptNumber: true,
      poId: true,
      receiveDate: true,
      items: {
        select: { id: true, productId: true, quantity: true, unitCost: true, invoicedQuantity: true },
      },
      invoices: {
        where: { status: { not: PurchaseInvoiceStatus.VOID } },
        select: { id: true },
      },
    },
  });

  return NextResponse.json({
    orders: orders.map((order) => ({
      id: order.id,
      poNumber: order.poNumber,
      status: order.status,
      total: Number(order.total),
    })),
    receipts: receipts
      .map((receipt) => ({
        id: receipt.id,
        receiptNumber: receipt.receiptNumber,
        poId: receipt.poId,
        receiveDate: receipt.receiveDate,
        hasInvoices: receipt.invoices.length > 0,
        outstandingQuantity: receipt.items.reduce(
          (sum, item) =>
            sum + Math.max(0, Number(item.quantity) - Number(item.invoicedQuantity)),
          0
        ),
      }))
      // only receipts still holding quantity that has not been invoiced yet
      .filter((receipt) => receipt.outstandingQuantity > 0),
  });
}
