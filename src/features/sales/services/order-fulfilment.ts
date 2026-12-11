import { Prisma, SalesInvoiceStatus } from "@prisma/client";
import { db } from "@/lib/db";

export type DbClient = Prisma.TransactionClient | typeof db;

/** Small tolerance for 2-decimal quantity comparisons. */
export const QUANTITY_EPSILON = 0.009;

export interface OrderLineFulfilment {
  orderItemId: string;
  productId: string;
  orderedQuantity: number;
  deliveredQuantity: number;
  invoicedQuantity: number;
}

/**
 * Reads how much of every sales order line has been delivered (through delivery
 * notes) and invoiced (through live sales invoices).
 *
 * Delivered quantities are aggregated per order line, not per product, so an order
 * that lists the same product twice keeps each line's own progress.
 */
export async function getOrderFulfilment(
  client: DbClient,
  orderId: string,
  options: { excludeInvoiceId?: string } = {}
): Promise<Map<string, OrderLineFulfilment>> {
  const items = await client.salesOrderItem.findMany({
    where: { orderId },
    select: { id: true, productId: true, quantity: true },
  });

  const fulfilment = new Map<string, OrderLineFulfilment>();
  for (const item of items) {
    fulfilment.set(item.id, {
      orderItemId: item.id,
      productId: item.productId,
      orderedQuantity: Number(item.quantity),
      deliveredQuantity: 0,
      invoicedQuantity: 0,
    });
  }

  if (items.length === 0) {
    return fulfilment;
  }

  const deliveryLines = await client.deliveryNoteItem.findMany({
    where: { deliveryNote: { orderId } },
    select: { orderItemId: true, quantity: true },
  });

  for (const line of deliveryLines) {
    const entry = fulfilment.get(line.orderItemId);
    if (entry) {
      entry.deliveredQuantity += Number(line.quantity);
    }
  }

  const invoiceLines = await client.salesInvoiceItem.findMany({
    where: {
      orderItemId: { not: null },
      invoice: {
        orderId,
        status: { not: SalesInvoiceStatus.VOID },
        ...(options.excludeInvoiceId ? { id: { not: options.excludeInvoiceId } } : {}),
      },
    },
    select: { orderItemId: true, quantity: true },
  });

  for (const line of invoiceLines) {
    if (!line.orderItemId) continue;
    const entry = fulfilment.get(line.orderItemId);
    if (entry) {
      entry.invoicedQuantity += Number(line.quantity);
    }
  }

  return fulfilment;
}

/**
 * Quantity of an order line still waiting to be delivered.
 */
export function remainingToDeliver(line: OrderLineFulfilment): number {
  return Math.max(0, line.orderedQuantity - line.deliveredQuantity);
}

/**
 * Quantity of an order line that was delivered but not yet billed.
 */
export function remainingToInvoice(line: OrderLineFulfilment): number {
  return Math.max(
    0,
    line.deliveredQuantity - line.invoicedQuantity
  );
}

/**
 * Rolls the order to FULFILLED once every line has been delivered in full.
 * Returns the status the order should carry, or null when it should stay as is.
 */
export function determineOrderStatusAfterDelivery(
  lines: OrderLineFulfilment[]
): "FULFILLED" | null {
  if (lines.length === 0) return null;
  const fullyDelivered = lines.every(
    (line) => line.deliveredQuantity + QUANTITY_EPSILON >= line.orderedQuantity
  );
  return fullyDelivered ? "FULFILLED" : null;
}

/**
 * Validates a set of requested delivery quantities against what is still undelivered.
 * Throws with a descriptive code the server actions pass straight to the UI.
 */
export function assertDeliverableQuantities(
  fulfilment: Map<string, OrderLineFulfilment>,
  requested: Array<{ orderItemId: string; quantity: number }>
): void {
  if (requested.length === 0) {
    throw new Error("EMPTY_DELIVERY: يجب إضافة بند تسليم واحد على الأقل");
  }

  for (const line of requested) {
    if (line.quantity <= 0) {
      throw new Error("INVALID_QUANTITY: الكمية المسلمة يجب أن تكون أكبر من صفر");
    }

    const orderLine = fulfilment.get(line.orderItemId);
    if (!orderLine) {
      throw new Error("ORDER_ITEM_NOT_FOUND: البند المحدد لا يخص أمر البيع هذا");
    }

    const remaining = remainingToDeliver(orderLine);
    if (line.quantity - remaining > QUANTITY_EPSILON) {
      throw new Error(
        `DELIVERY_EXCEEDS_ORDER: الكمية المطلوبة (${line.quantity}) أكبر من المتبقي للتسليم (${remaining.toFixed(2)})`
      );
    }
  }
}

/**
 * Validates that invoice lines only bill quantity that was actually delivered and
 * not already invoiced. Used both when the invoice is created and again when it is
 * issued, so a stale draft cannot slip past the delivery rule.
 */
export function assertInvoiceWithinDelivered(
  fulfilment: Map<string, OrderLineFulfilment>,
  requested: Array<{ orderItemId: string | null | undefined; quantity: number }>
): void {
  const requestedPerLine = new Map<string, number>();

  for (const line of requested) {
    if (!line.orderItemId) {
      throw new Error(
        "ORDER_ITEM_REQUIRED: كل بند في فاتورة مرتبطة بأمر بيع يجب أن يشير إلى بند الأمر"
      );
    }
    const orderLine = fulfilment.get(line.orderItemId);
    if (!orderLine) {
      throw new Error("ORDER_ITEM_NOT_FOUND: بند الفاتورة لا يخص أمر البيع هذا");
    }
    requestedPerLine.set(
      line.orderItemId,
      (requestedPerLine.get(line.orderItemId) || 0) + line.quantity
    );
  }

  for (const [orderItemId, quantity] of requestedPerLine) {
    const orderLine = fulfilment.get(orderItemId)!;
    const billable = remainingToInvoice(orderLine);
    if (quantity - billable > QUANTITY_EPSILON) {
      throw new Error(
        `INVOICE_EXCEEDS_DELIVERED: الكمية المفوترة (${quantity.toFixed(2)}) أكبر من الكمية المسلمة غير المفوترة (${billable.toFixed(2)})`
      );
    }
  }
}
