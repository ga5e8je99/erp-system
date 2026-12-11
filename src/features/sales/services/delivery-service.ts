import { Prisma, SalesOrderStatus, StockMovementType } from "@prisma/client";
import { db } from "@/lib/db";
import { getNextDocumentNumber } from "@/lib/sequence";
import { recordStockMovement } from "@/features/inventory/services/stock-movement";
import {
  assertDeliverableQuantities,
  determineOrderStatusAfterDelivery,
  getOrderFulfilment,
} from "./order-fulfilment";

export type DbClient = Prisma.TransactionClient | typeof db;

export interface CreateDeliveryNoteParams {
  orderId: string;
  warehouseId: string;
  deliveryDate?: Date;
  notes?: string | null;
  items: Array<{ orderItemId: string; quantity: number }>;
  userId: string;
}

/**
 * Raises a delivery note against a sales order:
 * 1. Validates every line against what is still undelivered on that order line.
 * 2. Creates the DeliveryNote and its lines (cost snapshot per line).
 * 3. Moves stock OUT of the dispatch warehouse for stock-tracked products.
 * 4. Rolls the order to FULFILLED once every line is delivered in full.
 *
 * Delivery notes move stock only. Cost of goods is still posted by the sales invoice,
 * which reads the cost snapshot taken here, so stock and COGS are never posted twice.
 */
export async function createDeliveryNoteTransaction(
  params: CreateDeliveryNoteParams,
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    const {
      orderId,
      warehouseId,
      deliveryDate = new Date(),
      notes,
      items,
      userId,
    } = params;

    const order = await tx.salesOrder.findUnique({
      where: { id: orderId },
      include: {
        customer: { select: { id: true, name: true } },
        items: { select: { id: true, productId: true, quantity: true } },
      },
    });

    if (!order) {
      throw new Error("ORDER_NOT_FOUND: أمر البيع غير موجود");
    }

    if (order.status === SalesOrderStatus.CANCELLED) {
      throw new Error("CANNOT_DELIVER_CANCELLED: لا يمكن تسليم أمر بيع ملغي");
    }

    if (order.status === SalesOrderStatus.DRAFT) {
      throw new Error(
        "ORDER_NOT_CONFIRMED: يجب تأكيد أمر البيع قبل تسليم البضاعة"
      );
    }

    const warehouse = await tx.warehouse.findUnique({
      where: { id: warehouseId },
      select: { id: true, name: true },
    });
    if (!warehouse) {
      throw new Error("WAREHOUSE_NOT_FOUND: المستودع المحدد غير موجود");
    }

    const fulfilment = await getOrderFulfilment(tx, orderId);
    assertDeliverableQuantities(fulfilment, items);

    const settings = await tx.companySettings.findFirst({
      select: { deliveryPrefix: true },
    });
    const noteNumber = await getNextDocumentNumber({
      type: "DELIVERY_NOTE",
      prefix: settings?.deliveryPrefix || "DN",
      tx,
    });

    const deliveryNote = await tx.deliveryNote.create({
      data: {
        noteNumber,
        orderId,
        customerId: order.customerId,
        warehouseId,
        deliveryDate,
        notes: notes || null,
        createdById: userId,
        items: {
          create: items.map((line) => ({
            orderItemId: line.orderItemId,
            productId:
              order.items.find((orderItem) => orderItem.id === line.orderItemId)!
                .productId,
            quantity: new Prisma.Decimal(line.quantity),
          })),
        },
      },
      include: { items: true },
    });

    // Move stock out and snapshot the cost of goods at this moment.
    for (const line of deliveryNote.items) {
      const product = await tx.product.findUnique({
        where: { id: line.productId },
        select: { id: true, costPrice: true, trackStock: true },
      });

      if (!product) {
        throw new Error(`PRODUCT_NOT_FOUND: Product ${line.productId} does not exist`);
      }

      let unitCost = Number(product.costPrice);

      if (product.trackStock) {
        const { movement } = await recordStockMovement(tx, {
          productId: line.productId,
          warehouseId,
          type: StockMovementType.OUT,
          quantity: Number(line.quantity),
          unitCost,
          referenceType: "DELIVERY_NOTE",
          referenceId: deliveryNote.id,
          note: `تسليم بضاعة - إشعار ${noteNumber}`,
          createdById: userId,
        });
        unitCost = Number(movement.unitCost);
      }

      await tx.deliveryNoteItem.update({
        where: { id: line.id },
        data: { unitCost: new Prisma.Decimal(unitCost) },
      });
    }

    // Roll the order forward once everything ordered has shipped.
    const refreshed = await getOrderFulfilment(tx, orderId);
    const nextStatus = determineOrderStatusAfterDelivery([...refreshed.values()]);

    if (nextStatus === SalesOrderStatus.FULFILLED && order.status !== SalesOrderStatus.FULFILLED) {
      await tx.salesOrder.update({
        where: { id: orderId },
        data: { status: SalesOrderStatus.FULFILLED },
      });
    }

    return {
      deliveryNote,
      orderStatus: nextStatus ?? order.status,
    };
  };

  if (client && "deliveryNote" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

/**
 * Loads a delivery note with everything a detail screen needs.
 */
export async function getDeliveryNoteById(id: string) {
  return db.deliveryNote.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, name: true, code: true, address: true } },
      order: { select: { id: true, orderNumber: true } },
      warehouse: { select: { id: true, name: true, code: true } },
      items: {
        include: {
          product: { select: { id: true, name: true, sku: true } },
          orderItem: { select: { id: true, quantity: true, unitPrice: true } },
          invoiceItems: {
            select: {
              id: true,
              quantity: true,
              invoice: { select: { id: true, invoiceNumber: true, status: true } },
            },
          },
        },
      },
    },
  });
}
