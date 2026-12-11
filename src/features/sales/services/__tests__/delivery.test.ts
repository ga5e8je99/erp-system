import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { SalesInvoiceStatus, SalesOrderStatus, StockMovementType } from "@prisma/client";
import { createDeliveryNoteTransaction } from "../delivery-service";
import { issueSalesInvoiceTransaction, getNextSalesDocNumber } from "../sales-service";
import {
  assertInvoiceWithinDelivered,
  getOrderFulfilment,
  remainingToInvoice,
} from "../order-fulfilment";

describe("Sales Delivery Notes & Delivered-Quantity Invoicing", () => {
  let testCustomerId: string;
  let testWarehouseId: string;
  let testProductId: string;
  let testUnitId: string;
  let testOrderId: string;
  let testOrderItemId: string;
  const createdInvoiceIds: string[] = [];

  const ORDER_QTY = 10;
  const UNIT_PRICE = 150;

  beforeAll(async () => {
    let unit = await db.unit.findFirst({ where: { name: "قطعة تجارب التسليم" } });
    if (!unit) {
      unit = await db.unit.create({
        data: { name: "قطعة تجارب التسليم", symbol: "قطعة" },
      });
    }
    testUnitId = unit.id;

    const warehouse = await db.warehouse.upsert({
      where: { code: "WH-DELIV-TEST" },
      update: {},
      create: { name: "مستودع اختبار التسليم", code: "WH-DELIV-TEST" },
    });
    testWarehouseId = warehouse.id;

    // Product: cost 100, sale 150, opening stock 100.
    const product = await db.product.create({
      data: {
        name: "صنف تجارب التسليم",
        sku: `SKU-DLV-${Date.now()}`,
        unitId: testUnitId,
        costPrice: 100,
        salePrice: UNIT_PRICE,
        taxRate: 14,
        trackStock: true,
      },
    });
    testProductId = product.id;

    await db.stockMovement.create({
      data: {
        productId: testProductId,
        warehouseId: testWarehouseId,
        type: StockMovementType.IN,
        quantity: 100,
        unitCost: 100,
        note: "رصيد افتتاحي لاختبار التسليم",
      },
    });
    await db.stockLevel.create({
      data: { productId: testProductId, warehouseId: testWarehouseId, quantity: 100 },
    });

    const customer = await db.customer.create({
      data: {
        code: `CUST-DLV-${Date.now()}`,
        name: "عميل تجارب التسليم",
        creditLimit: 0,
        balance: 0,
      },
    });
    testCustomerId = customer.id;

    const order = await db.salesOrder.create({
      data: {
        orderNumber: `SO-DLV-${Date.now()}`,
        customerId: testCustomerId,
        status: SalesOrderStatus.CONFIRMED,
        issueDate: new Date(),
        subtotal: ORDER_QTY * UNIT_PRICE,
        tax: 0,
        total: ORDER_QTY * UNIT_PRICE,
        items: {
          create: [
            {
              productId: testProductId,
              quantity: ORDER_QTY,
              unitPrice: UNIT_PRICE,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: ORDER_QTY * UNIT_PRICE,
            },
          ],
        },
      },
      include: { items: true },
    });
    testOrderId = order.id;
    testOrderItemId = order.items[0].id;
  });

  afterAll(async () => {
    await db.salesInvoiceItem.deleteMany({ where: { productId: testProductId } });
    await db.salesInvoice.deleteMany({ where: { customerId: testCustomerId } });
    await db.deliveryNoteItem.deleteMany({ where: { productId: testProductId } });
    await db.deliveryNote.deleteMany({ where: { orderId: testOrderId } });
    await db.salesOrderItem.deleteMany({ where: { orderId: testOrderId } });
    await db.salesOrder.deleteMany({ where: { id: testOrderId } });
    await db.journalEntry.deleteMany({
      where: { sourceType: "SALES_INVOICE", sourceId: { in: createdInvoiceIds } },
    });
    await db.stockMovement.deleteMany({ where: { productId: testProductId } });
    await db.stockLevel.deleteMany({ where: { productId: testProductId } });
    await db.customer.deleteMany({ where: { id: testCustomerId } });
    await db.product.deleteMany({ where: { id: testProductId } });
    await db.warehouse.deleteMany({ where: { code: "WH-DELIV-TEST" } });
  });

  const stockQty = async () => {
    const level = await db.stockLevel.findUnique({
      where: {
        productId_warehouseId: {
          productId: testProductId,
          warehouseId: testWarehouseId,
        },
      },
    });
    return Number(level?.quantity || 0);
  };

  it("delivers part of an order: moves stock out, snapshots cost, keeps the order open", async () => {
    const { deliveryNote, orderStatus } = await createDeliveryNoteTransaction({
      orderId: testOrderId,
      warehouseId: testWarehouseId,
      items: [{ orderItemId: testOrderItemId, quantity: 4 }],
      userId: "test-user",
    });

    expect(deliveryNote.noteNumber).toMatch(/^DN-/);
    expect(orderStatus).toBe(SalesOrderStatus.CONFIRMED);

    // 100 - 4 = 96 in stock
    expect(await stockQty()).toBe(96);

    // Delivery line carries the cost snapshot of the moment it shipped
    const line = await db.deliveryNoteItem.findFirst({
      where: { deliveryNoteId: deliveryNote.id },
    });
    expect(Number(line?.unitCost)).toBe(100);

    // The stock movement carries the same snapshot and points at the delivery note
    const movement = await db.stockMovement.findFirst({
      where: { referenceType: "DELIVERY_NOTE", referenceId: deliveryNote.id },
    });
    expect(movement?.type).toBe(StockMovementType.OUT);
    expect(Number(movement?.quantity)).toBe(4);
    expect(Number(movement?.unitCost)).toBe(100);
    expect(movement?.costBackfilled).toBe(false);

    const order = await db.salesOrder.findUnique({ where: { id: testOrderId } });
    expect(order?.status).toBe(SalesOrderStatus.CONFIRMED);
  });

  it("rejects delivering more than the ordered quantity", async () => {
    await expect(
      createDeliveryNoteTransaction({
        orderId: testOrderId,
        warehouseId: testWarehouseId,
        items: [{ orderItemId: testOrderItemId, quantity: 7 }],
        userId: "test-user",
      })
    ).rejects.toThrow(/DELIVERY_EXCEEDS_ORDER/);

    expect(await stockQty()).toBe(96);
  });

  it("refuses to invoice more than was delivered", async () => {
    const fulfilment = await getOrderFulfilment(db, testOrderId);
    const line = fulfilment.get(testOrderItemId)!;

    expect(line.deliveredQuantity).toBe(4);
    expect(remainingToInvoice(line)).toBe(4);

    expect(() =>
      assertInvoiceWithinDelivered(fulfilment, [
        { orderItemId: testOrderItemId, quantity: 10 },
      ])
    ).toThrow(/INVOICE_EXCEEDS_DELIVERED/);
  });

  it("invoices the delivered quantity only, without moving stock a second time", async () => {
    const invoiceNumber = await getNextSalesDocNumber(db, "INV");

    const invoice = await db.salesInvoice.create({
      data: {
        invoiceNumber,
        customerId: testCustomerId,
        orderId: testOrderId,
        status: SalesInvoiceStatus.DRAFT,
        dueDate: new Date(),
        subtotal: 4 * UNIT_PRICE,
        discount: 0,
        tax: 0,
        total: 4 * UNIT_PRICE,
        notes: "اختبار التسليم - فاتورة الكمية المسلمة",
        items: {
          create: [
            {
              productId: testProductId,
              orderItemId: testOrderItemId,
              deliveryNoteItemId: (
                await db.deliveryNoteItem.findFirst({
                  where: { orderItemId: testOrderItemId },
                })
              )!.id,
              quantity: 4,
              unitPrice: UNIT_PRICE,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: 4 * UNIT_PRICE,
            },
          ],
        },
      },
    });

    createdInvoiceIds.push(invoice.id);

    const result = await issueSalesInvoiceTransaction(
      invoice.id,
      testWarehouseId,
      "test-user"
    );

    expect(result.invoice.status).toBe(SalesInvoiceStatus.ISSUED);

    // Stock was already reduced at delivery: no second OUT movement
    expect(await stockQty()).toBe(96);
    const outMovements = await db.stockMovement.count({
      where: {
        productId: testProductId,
        type: StockMovementType.OUT,
        referenceType: "SALES_INVOICE",
      },
    });
    expect(outMovements).toBe(0);

    // COGS posted from the delivery snapshot: 4 * 100
    const cogsAccount = await db.account.findUnique({ where: { code: "5100" } });
    const cogsLines = result.journalEntry.lines.filter(
      (line) => line.accountId === cogsAccount?.id
    );
    const cogsDebit = cogsLines.reduce((sum, line) => sum + Number(line.debit), 0);
    expect(cogsDebit).toBe(400);

    // Invoice line keeps the snapshot for later reversals
    const invoiceLine = await db.salesInvoiceItem.findFirst({
      where: { invoiceId: invoice.id },
    });
    expect(Number(invoiceLine?.unitCost)).toBe(100);
  });

  it("keeps COGS on the historical snapshot after the weighted average cost moves", async () => {
    // Cost moves to 200 after the goods were dispatched
    await db.product.update({
      where: { id: testProductId },
      data: { costPrice: 200 },
    });

    const fulfilment = await getOrderFulfilment(db, testOrderId);
    // 4 delivered, 4 already invoiced -> nothing left to bill on this order
    expect(remainingToInvoice(fulfilment.get(testOrderItemId)!)).toBe(0);

    // A second, direct (order-less) invoice picks up today's cost, proving the
    // order-linked invoice above did not drift with the cost change.
    const invoiceNumber = await getNextSalesDocNumber(db, "INV");
    const directInvoice = await db.salesInvoice.create({
      data: {
        invoiceNumber,
        customerId: testCustomerId,
        status: SalesInvoiceStatus.DRAFT,
        dueDate: new Date(),
        subtotal: UNIT_PRICE,
        discount: 0,
        tax: 0,
        total: UNIT_PRICE,
        notes: "اختبار التسليم - فاتورة مباشرة",
        items: {
          create: [
            {
              productId: testProductId,
              quantity: 1,
              unitPrice: UNIT_PRICE,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: UNIT_PRICE,
            },
          ],
        },
      },
    });

    createdInvoiceIds.push(directInvoice.id);

    const result = await issueSalesInvoiceTransaction(
      directInvoice.id,
      testWarehouseId,
      "test-user"
    );

    const movement = await db.stockMovement.findFirst({
      where: { referenceType: "SALES_INVOICE", referenceId: directInvoice.invoiceNumber },
    });
    expect(Number(movement?.unitCost)).toBe(200);

    const cogsAccount = await db.account.findUnique({ where: { code: "5100" } });
    const cogsDebit = result.journalEntry.lines
      .filter((line) => line.accountId === cogsAccount?.id)
      .reduce((sum, line) => sum + Number(line.debit), 0);
    expect(cogsDebit).toBe(200);

    // Restore cost for any later test in this file
    await db.product.update({
      where: { id: testProductId },
      data: { costPrice: 100 },
    });
  });

  it("closes the order as FULFILLED once the remaining quantity ships", async () => {
    const { orderStatus } = await createDeliveryNoteTransaction({
      orderId: testOrderId,
      warehouseId: testWarehouseId,
      items: [{ orderItemId: testOrderItemId, quantity: 6 }],
      userId: "test-user",
    });

    expect(orderStatus).toBe(SalesOrderStatus.FULFILLED);

    const order = await db.salesOrder.findUnique({ where: { id: testOrderId } });
    expect(order?.status).toBe(SalesOrderStatus.FULFILLED);

    // 96 - 1 (direct invoice) - 6 = 89
    expect(await stockQty()).toBe(89);

    // Nothing left to deliver on a fulfilled order
    await expect(
      createDeliveryNoteTransaction({
        orderId: testOrderId,
        warehouseId: testWarehouseId,
        items: [{ orderItemId: testOrderItemId, quantity: 1 }],
        userId: "test-user",
      })
    ).rejects.toThrow(/DELIVERY_EXCEEDS_ORDER/);
  });
});
