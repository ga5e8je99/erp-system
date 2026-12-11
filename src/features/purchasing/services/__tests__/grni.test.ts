import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import { PurchaseInvoiceStatus, StockMovementType } from "@prisma/client";
import {
  allocateInvoiceToReceipts,
  allocateHeaderDiscount,
  type GrniReceiptLine,
} from "../grni-allocation";
import {
  receiveGoodsTransaction,
  postPurchaseInvoiceTransaction,
  getNextPurchasingDocNumber,
} from "../purchasing-service";

describe("GRNI Allocation (pure)", () => {
  const receipt = (overrides: Partial<GrniReceiptLine> = {}): GrniReceiptLine => ({
    receiptItemId: "ri-1",
    productId: "p-1",
    quantity: 10,
    unitCost: 120,
    invoicedQuantity: 0,
    ...overrides,
  });

  it("clears GRNI at receipt cost and books no variance when prices match", () => {
    const result = allocateInvoiceToReceipts(
      [{ productId: "p-1", quantity: 10, netAmount: 1200 }],
      [receipt()]
    );

    expect(result.grniTotal).toBe(1200);
    expect(result.ppvTotal).toBe(0);
    expect(result.inventoryTotal).toBe(0);
    expect(result.lines[0].clearedQuantity).toBe(10);
    expect(result.lines[0].unreceivedQuantity).toBe(0);
  });

  it("books the price difference to PPV when the invoice is dearer than the receipt", () => {
    const result = allocateInvoiceToReceipts(
      [{ productId: "p-1", quantity: 10, netAmount: 1300 }],
      [receipt()]
    );

    expect(result.grniTotal).toBe(1200);
    expect(result.ppvTotal).toBe(100); // debit PPV
    expect(result.inventoryTotal).toBe(0);
  });

  it("books a credit variance when the invoice is cheaper than the receipt", () => {
    const result = allocateInvoiceToReceipts(
      [{ productId: "p-1", quantity: 10, netAmount: 1100 }],
      [receipt()]
    );

    expect(result.grniTotal).toBe(1200);
    expect(result.ppvTotal).toBe(-100); // credit PPV
    expect(result.inventoryTotal).toBe(0);
  });

  it("capitalises the quantity with no receipt behind it instead of clearing GRNI", () => {
    const result = allocateInvoiceToReceipts(
      [{ productId: "p-1", quantity: 15, netAmount: 1950 }],
      [receipt()]
    );

    expect(result.grniTotal).toBe(1200);
    // the cleared 10 units still carry the 10-per-unit price gap (130 - 120)
    expect(result.ppvTotal).toBe(100);
    // 5 units never received -> inventory at invoice price (5 * 130)
    expect(result.inventoryTotal).toBe(650);
    // grni + ppv + inventory ties back to the invoice net value
    expect(result.grniTotal + result.ppvTotal + result.inventoryTotal).toBe(1950);
    expect(result.lines[0].unreceivedQuantity).toBe(5);
  });

  it("never clears the same receipt quantity twice", () => {
    const result = allocateInvoiceToReceipts(
      [
        { productId: "p-1", quantity: 6, netAmount: 720 },
        { productId: "p-1", quantity: 6, netAmount: 720 },
      ],
      [receipt()]
    );

    expect(result.lines[0].clearedQuantity).toBe(6);
    expect(result.lines[1].clearedQuantity).toBe(4);
    expect(result.lines[1].unreceivedQuantity).toBe(2);
    expect(result.grniTotal).toBe(1200);
  });

  it("skips receipt quantity already invoiced by an earlier invoice", () => {
    const result = allocateInvoiceToReceipts(
      [{ productId: "p-1", quantity: 10, netAmount: 1200 }],
      [receipt({ invoicedQuantity: 7 })]
    );

    expect(result.grniTotal).toBe(360); // only the 3 outstanding units
    expect(result.inventoryTotal).toBe(840);
  });

  it("spreads a header discount over the lines so their net values add up", () => {
    const lines = allocateHeaderDiscount(
      [
        { productId: "p-1", quantity: 10, subtotal: 1200, discount: 0 },
        { productId: "p-2", quantity: 5, subtotal: 800, discount: 0 },
      ],
      200
    );

    expect(lines[0].netAmount).toBe(1080);
    expect(lines[1].netAmount).toBe(720);
    expect(lines[0].netAmount + lines[1].netAmount).toBe(1800);
  });
});

describe("Goods Receipt & Supplier Invoice Journal (GRNI / PPV)", () => {
  let testSupplierId: string;
  let testWarehouseId: string;
  let testProductId: string;
  let testUnitId: string;
  let testPoId: string;
  let receiptId: string;
  const createdInvoiceIds: string[] = [];
  const createdJournalIds: string[] = [];

  let inventoryAccountId: string;
  let grniAccountId: string;
  let ppvAccountId: string;
  let apAccountId: string;

  beforeAll(async () => {
    let unit = await db.unit.findFirst({ where: { name: "قطعة تجارب GRNI" } });
    if (!unit) {
      unit = await db.unit.create({
        data: { name: "قطعة تجارب GRNI", symbol: "قطعة" },
      });
    }
    testUnitId = unit.id;

    const warehouse = await db.warehouse.upsert({
      where: { code: "WH-GRNI-TEST" },
      update: {},
      create: { name: "مستودع اختبار GRNI", code: "WH-GRNI-TEST" },
    });
    testWarehouseId = warehouse.id;

    const product = await db.product.create({
      data: {
        name: "صنف تجارب GRNI",
        sku: `SKU-GRNI-${Date.now()}`,
        unitId: testUnitId,
        costPrice: 0,
        salePrice: 200,
        taxRate: 0,
        trackStock: true,
      },
    });
    testProductId = product.id;

    const supplier = await db.supplier.create({
      data: {
        code: `SUPP-GRNI-${Date.now()}`,
        name: "مورد تجارب GRNI",
        balance: 0,
      },
    });
    testSupplierId = supplier.id;

    const poNumber = await getNextPurchasingDocNumber(db, "PURCHASE_ORDER", "PO");
    const po = await db.purchaseOrder.create({
      data: {
        poNumber,
        supplierId: testSupplierId,
        status: "SENT",
        issueDate: new Date(),
        subtotal: 1200,
        discount: 0,
        tax: 0,
        total: 1200,
        items: {
          create: [
            {
              productId: testProductId,
              quantity: 10,
              unitPrice: 120,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: 1200,
            },
          ],
        },
      },
    });
    testPoId = po.id;

    const [inventory, grni, ppv, ap] = await Promise.all([
      db.account.findUnique({ where: { code: "1140" } }),
      db.account.findUnique({ where: { code: "2140" } }),
      db.account.findUnique({ where: { code: "5110" } }),
      db.account.findUnique({ where: { code: "2110" } }),
    ]);

    inventoryAccountId = inventory!.id;
    grniAccountId = grni!.id;
    ppvAccountId = ppv!.id;
    apAccountId = ap!.id;
  });

  afterAll(async () => {
    await db.journalEntry.deleteMany({ where: { id: { in: createdJournalIds } } });
    await db.purchaseInvoiceItem.deleteMany({
      where: { invoiceId: { in: createdInvoiceIds } },
    });
    await db.purchaseInvoice.deleteMany({ where: { id: { in: createdInvoiceIds } } });
    await db.goodsReceiptItem.deleteMany({ where: { productId: testProductId } });
    await db.goodsReceipt.deleteMany({ where: { poId: testPoId } });
    await db.purchaseOrderItem.deleteMany({ where: { poId: testPoId } });
    await db.purchaseOrder.deleteMany({ where: { id: testPoId } });
    await db.stockMovement.deleteMany({ where: { productId: testProductId } });
    await db.stockLevel.deleteMany({ where: { productId: testProductId } });
    await db.supplier.deleteMany({ where: { id: testSupplierId } });
    await db.product.deleteMany({ where: { id: testProductId } });
    await db.warehouse.deleteMany({ where: { code: "WH-GRNI-TEST" } });
  });

  const journalFor = async (sourceType: string, sourceId: string) => {
    const entry = await db.journalEntry.findFirst({
      where: { sourceType, sourceId },
      include: { lines: true },
    });
    if (entry) createdJournalIds.push(entry.id);
    return entry;
  };

  it("posts Dr Inventory / Cr GRNI when goods are received", async () => {
    const { receipt, journalEntry } = await receiveGoodsTransaction(
      {
        poId: testPoId,
        supplierId: testSupplierId,
        warehouseId: testWarehouseId,
        items: [{ productId: testProductId, quantity: 10, unitCost: 120 }],
        createdById: "test-user",
      },
      db
    );

    receiptId = receipt.id;
    expect(journalEntry).not.toBeNull();

    const entry = await journalFor("GOODS_RECEIPT", receipt.id);
    expect(entry).toBeDefined();

    const debitTotal = entry!.lines.reduce((sum, line) => sum + Number(line.debit), 0);
    const creditTotal = entry!.lines.reduce((sum, line) => sum + Number(line.credit), 0);
    expect(debitTotal).toBe(1200);
    expect(creditTotal).toBe(1200);

    const inventoryLine = entry!.lines.find((line) => line.accountId === inventoryAccountId);
    const grniLine = entry!.lines.find((line) => line.accountId === grniAccountId);

    expect(Number(inventoryLine?.debit)).toBe(1200);
    expect(Number(grniLine?.credit)).toBe(1200);

    // Stock movement carries the receipt cost snapshot
    const movement = await db.stockMovement.findFirst({
      where: { referenceType: "GOODS_RECEIPT", referenceId: receipt.id },
    });
    expect(Number(movement?.unitCost)).toBe(120);
    expect(movement?.costBackfilled).toBe(false);
  });

  it("clears GRNI and books the price variance when the supplier invoice is matched", async () => {
    const invoiceNumber = await getNextPurchasingDocNumber(db, "PURCHASE_INVOICE", "PINV");
    const invoice = await db.purchaseInvoice.create({
      data: {
        invoiceNumber,
        supplierId: testSupplierId,
        poId: testPoId,
        receiptId,
        status: PurchaseInvoiceStatus.DRAFT,
        issueDate: new Date(),
        dueDate: new Date(Date.now() + 30 * 86400000),
        subtotal: 1300,
        discount: 0,
        tax: 0,
        total: 1300,
        items: {
          create: [
            {
              productId: testProductId,
              quantity: 10,
              unitPrice: 130,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: 1300,
            },
          ],
        },
      },
    });
    createdInvoiceIds.push(invoice.id);

    const posted = await postPurchaseInvoiceTransaction(
      { invoiceId: invoice.id, userId: "test-user" },
      db
    );
    expect(posted.status).toBe(PurchaseInvoiceStatus.ISSUED);

    const entry = await journalFor("PURCHASE_INVOICE", invoice.id);
    expect(entry).toBeDefined();

    const debitTotal = entry!.lines.reduce((sum, line) => sum + Number(line.debit), 0);
    const creditTotal = entry!.lines.reduce((sum, line) => sum + Number(line.credit), 0);
    expect(debitTotal).toBe(creditTotal);
    expect(creditTotal).toBe(1300);

    const grniLine = entry!.lines.find((line) => line.accountId === grniAccountId);
    const ppvLine = entry!.lines.find((line) => line.accountId === ppvAccountId);
    const inventoryLine = entry!.lines.find((line) => line.accountId === inventoryAccountId);
    const apLine = entry!.lines.find((line) => line.accountId === apAccountId);

    // Receipt cost 1200 cleared out of GRNI, 100 variance to PPV, no extra inventory
    expect(Number(grniLine?.debit)).toBe(1200);
    expect(Number(ppvLine?.debit)).toBe(100);
    expect(inventoryLine).toBeUndefined();
    expect(Number(apLine?.credit)).toBe(1300);

    // Receipt line records how much was cleared
    const receiptItem = await db.goodsReceiptItem.findFirst({
      where: { receiptId, productId: testProductId },
    });
    expect(Number(receiptItem?.invoicedQuantity)).toBe(10);
  });

  it("does not clear GRNI twice when a second invoice hits the same receipt", async () => {
    const invoiceNumber = await getNextPurchasingDocNumber(db, "PURCHASE_INVOICE", "PINV");
    const invoice = await db.purchaseInvoice.create({
      data: {
        invoiceNumber,
        supplierId: testSupplierId,
        poId: testPoId,
        receiptId,
        status: PurchaseInvoiceStatus.DRAFT,
        issueDate: new Date(),
        dueDate: new Date(Date.now() + 30 * 86400000),
        subtotal: 650,
        discount: 0,
        tax: 0,
        total: 650,
        items: {
          create: [
            {
              productId: testProductId,
              quantity: 5,
              unitPrice: 130,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: 650,
            },
          ],
        },
      },
    });
    createdInvoiceIds.push(invoice.id);

    await postPurchaseInvoiceTransaction({ invoiceId: invoice.id, userId: "test-user" }, db);

    const entry = await journalFor("PURCHASE_INVOICE", invoice.id);
    const grniLine = entry!.lines.find((line) => line.accountId === grniAccountId);
    const inventoryLine = entry!.lines.find((line) => line.accountId === inventoryAccountId);

    // Everything on the receipt is already invoiced, so the invoice capitalises
    // the goods into inventory the way a receipt-less invoice does today.
    expect(grniLine).toBeUndefined();
    expect(Number(inventoryLine?.debit)).toBe(650);
  });

  it("keeps the receipt-less behaviour for invoices with no matching receipt", async () => {
    const invoiceNumber = await getNextPurchasingDocNumber(db, "PURCHASE_INVOICE", "PINV");
    const invoice = await db.purchaseInvoice.create({
      data: {
        invoiceNumber,
        supplierId: testSupplierId,
        status: PurchaseInvoiceStatus.DRAFT,
        issueDate: new Date(),
        dueDate: new Date(Date.now() + 30 * 86400000),
        subtotal: 400,
        discount: 0,
        tax: 0,
        total: 400,
        items: {
          create: [
            {
              productId: testProductId,
              quantity: 2,
              unitPrice: 200,
              discount: 0,
              taxRate: 0,
              taxAmount: 0,
              total: 400,
            },
          ],
        },
      },
    });
    createdInvoiceIds.push(invoice.id);

    await postPurchaseInvoiceTransaction({ invoiceId: invoice.id, userId: "test-user" }, db);

    const entry = await journalFor("PURCHASE_INVOICE", invoice.id);
    const grniLine = entry!.lines.find((line) => line.accountId === grniAccountId);
    const inventoryLine = entry!.lines.find((line) => line.accountId === inventoryAccountId);

    expect(grniLine).toBeUndefined();
    expect(Number(inventoryLine?.debit)).toBe(400);
  });
});

describe("Stock movement cost snapshot", () => {
  let testWarehouseId: string;
  let testProductId: string;
  let testUnitId: string;

  beforeAll(async () => {
    let unit = await db.unit.findFirst({ where: { name: "قطعة تجارب اللقطة" } });
    if (!unit) {
      unit = await db.unit.create({
        data: { name: "قطعة تجارب اللقطة", symbol: "قطعة" },
      });
    }
    testUnitId = unit.id;

    const warehouse = await db.warehouse.upsert({
      where: { code: "WH-SNAP-TEST" },
      update: {},
      create: { name: "مستودع اختبار اللقطة", code: "WH-SNAP-TEST" },
    });
    testWarehouseId = warehouse.id;

    const product = await db.product.create({
      data: {
        name: "صنف تجارب اللقطة",
        sku: `SKU-SNAP-${Date.now()}`,
        unitId: testUnitId,
        costPrice: 50,
        salePrice: 90,
        trackStock: true,
      },
    });
    testProductId = product.id;
  });

  afterAll(async () => {
    await db.stockMovement.deleteMany({ where: { productId: testProductId } });
    await db.stockLevel.deleteMany({ where: { productId: testProductId } });
    await db.product.deleteMany({ where: { id: testProductId } });
    await db.warehouse.deleteMany({ where: { code: "WH-SNAP-TEST" } });
  });

  it("stores the product's cost at creation and keeps it after the cost moves", async () => {
    const { recordStockMovement } = await import(
      "@/features/inventory/services/stock-movement"
    );

    const first = await recordStockMovement(db, {
      productId: testProductId,
      warehouseId: testWarehouseId,
      type: StockMovementType.IN,
      quantity: 10,
    });
    expect(Number(first.movement.unitCost)).toBe(50);
    expect(first.movement.costBackfilled).toBe(false);

    await db.product.update({
      where: { id: testProductId },
      data: { costPrice: 75 },
    });

    const second = await recordStockMovement(db, {
      productId: testProductId,
      warehouseId: testWarehouseId,
      type: StockMovementType.OUT,
      quantity: 4,
    });
    expect(Number(second.movement.unitCost)).toBe(75);

    // The earlier movement is untouched by the cost change
    const stored = await db.stockMovement.findUnique({
      where: { id: first.movement.id },
    });
    expect(Number(stored?.unitCost)).toBe(50);
    expect(stored?.costBackfilled).toBe(false);
  });

  it("accepts an explicit cost so receipts snapshot what was actually paid", async () => {
    const { recordStockMovement } = await import(
      "@/features/inventory/services/stock-movement"
    );

    const { movement } = await recordStockMovement(db, {
      productId: testProductId,
      warehouseId: testWarehouseId,
      type: StockMovementType.IN,
      quantity: 3,
      unitCost: 88,
    });

    expect(Number(movement.unitCost)).toBe(88);
  });
});
