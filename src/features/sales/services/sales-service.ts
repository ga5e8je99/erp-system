import {
  Prisma,
  SalesInvoiceStatus,
  SalesOrderStatus,
  SalesQuotationStatus,
  StockMovementType,
  PaymentMethod,
} from "@prisma/client";
import { db } from "@/lib/db";
import { recordStockMovement } from "@/features/inventory/services/stock-movement";
import { calculateDocumentTotals } from "./sales-calculations";
import { postJournalEntry, getPostingAccountMappings } from "@/features/accounting/services/posting";
import {
  assertInvoiceWithinDelivered,
  getOrderFulfilment,
} from "./order-fulfilment";

export type DbClient = Prisma.TransactionClient | typeof db;

/**
 * Atomically generates sequential numbers for business documents.
 */
export async function getNextSalesDocNumber(
  client: DbClient,
  type: "QUO" | "SO" | "INV" | "PAY" | "RTN" | "JRN",
  customPrefix?: string
): Promise<string> {
  const currentYear = new Date().getFullYear();
  const prefix = customPrefix || type;

  const seq = await client.documentSequence.upsert({
    where: {
      type_year: {
        type,
        year: currentYear,
      },
    },
    update: {
      nextNumber: { increment: 1 },
    },
    create: {
      type,
      prefix,
      year: currentYear,
      nextNumber: 2,
      padding: 5,
    },
  });

  const num = seq.nextNumber - 1;
  const padded = String(num).padStart(seq.padding, "0");
  return `${prefix}-${currentYear}-${padded}`;
}

/**
 * Generates an automatic unique customer code: CUST-00001
 */
export async function generateCustomerCode(client: DbClient): Promise<string> {
  const currentYear = new Date().getFullYear();
  const seq = await client.documentSequence.upsert({
    where: {
      type_year: {
        type: "CUST",
        year: currentYear,
      },
    },
    update: {
      nextNumber: { increment: 1 },
    },
    create: {
      type: "CUST",
      prefix: "CUST",
      year: currentYear,
      nextNumber: 2,
      padding: 4,
    },
  });

  const num = seq.nextNumber - 1;
  const padded = String(num).padStart(seq.padding, "0");
  return `CUST-${padded}`;
}

/**
 * Helper to retrieve GL Account IDs for system transactions.
 */
export async function getGlAccount(client: DbClient, code: string) {
  const account = await client.account.findUnique({
    where: { code },
  });
  if (!account) {
    throw new Error(`ACCOUNT_NOT_FOUND: General Ledger Account with code '${code}' was not found`);
  }
  return account;
}

/**
 * Issues a draft Sales Invoice:
 * 1. Locks document status to ISSUED
 * 2. Checks Customer Credit Limit
 * 3. Re-checks that the invoice only bills delivered quantity (order-linked invoices)
 * 4. Deducts Stock via StockMovement (OUT) for goods that were not already dispatched
 *    by a delivery note
 * 5. Increases Customer Balance
 * 6. Posts double-entry Journal Entry (AR, Revenue, VAT, COGS, Inventory), with COGS
 *    read from the cost snapshot stored on the movement (or on the delivery line)
 */
export async function issueSalesInvoiceTransaction(
  invoiceId: string,
  warehouseId: string,
  userId: string,
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    // 1. Fetch invoice with items and customer
    const invoice = await tx.salesInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        customer: true,
        items: {
          include: {
            product: true,
            deliveryNoteItem: true,
          },
        },
      },
    });

    if (!invoice) {
      throw new Error("INVOICE_NOT_FOUND: Invoice does not exist");
    }

    if (invoice.status !== SalesInvoiceStatus.DRAFT) {
      throw new Error(`INVALID_STATUS: Only DRAFT invoices can be issued. Current status: ${invoice.status}`);
    }

    const companySettings = await tx.companySettings.findFirst();
    const invoiceTotal = Number(invoice.total);
    const customerBalance = Number(invoice.customer.balance);
    const creditLimit = Number(invoice.customer.creditLimit);

    // 2. Enforce Customer Credit Limit
    if (companySettings?.blockOnCreditLimit && creditLimit > 0) {
      if (customerBalance + invoiceTotal > creditLimit) {
        throw new Error(
          `CREDIT_LIMIT_EXCEEDED: Customer balance (${customerBalance} + ${invoiceTotal} = ${customerBalance + invoiceTotal}) exceeds credit limit of ${creditLimit}`
        );
      }
    }

    // 3. Order-linked invoices may only bill quantity that was actually delivered.
    if (invoice.orderId) {
      const fulfilment = await getOrderFulfilment(tx, invoice.orderId, {
        excludeInvoiceId: invoice.id,
      });
      assertInvoiceWithinDelivered(
        fulfilment,
        invoice.items.map((item) => ({
          orderItemId: item.orderItemId,
          quantity: Number(item.quantity),
        }))
      );
    }

    // 4. Cost of goods from the snapshot taken when the goods left stock.
    //    Lines already dispatched by a delivery note must not move stock again.
    let totalCogs = 0;
    for (const item of invoice.items) {
      const itemQty = Number(item.quantity);
      let itemCost = Number(item.product.costPrice);

      if (item.deliveryNoteItemId && item.deliveryNoteItem) {
        itemCost = Number(item.deliveryNoteItem.unitCost);
      } else if (item.product.trackStock) {
        const { movement } = await recordStockMovement(tx, {
          productId: item.productId,
          warehouseId,
          type: StockMovementType.OUT,
          quantity: itemQty,
          referenceType: "SALES_INVOICE",
          referenceId: invoice.invoiceNumber,
          note: `صرف مبيعات - فاتورة ${invoice.invoiceNumber}`,
          createdById: userId,
        });
        itemCost = Number(movement.unitCost);
      }

      totalCogs += itemQty * itemCost;

      await tx.salesInvoiceItem.update({
        where: { id: item.id },
        data: { unitCost: new Prisma.Decimal(itemCost) },
      });
    }

    // 4. Increase Customer Balance by invoice total
    await tx.customer.update({
      where: { id: invoice.customerId },
      data: {
        balance: {
          increment: new Prisma.Decimal(invoiceTotal),
        },
      },
    });

    // 5. Update invoice status to ISSUED
    const updatedInvoice = await tx.salesInvoice.update({
      where: { id: invoiceId },
      data: {
        status: SalesInvoiceStatus.ISSUED,
      },
    });

    // 6. Post Accounting Journal Entry via centralized posting service
    const mappings = await getPostingAccountMappings(tx);
    const netSales = Number(invoice.subtotal) - Number(invoice.discount);
    const vat = Number(invoice.tax);

    const postingLines = [
      // Dr Accounts Receivable
      {
        accountId: mappings.arAccountId,
        debit: invoiceTotal,
        credit: 0,
        description: `استحقاق فاتورة مبيعات ${invoice.invoiceNumber} - العميل: ${invoice.customer.name}`,
      },
      // Cr Sales Revenue
      {
        accountId: mappings.salesAccountId,
        debit: 0,
        credit: netSales,
        description: `إيراد فاتورة مبيعات ${invoice.invoiceNumber}`,
      },
    ];

    // Cr VAT if tax > 0
    if (vat > 0) {
      postingLines.push({
        accountId: mappings.taxAccountId,
        debit: 0,
        credit: vat,
        description: `ضريبة القيمة المضافة لفاتورة مبيعات ${invoice.invoiceNumber}`,
      });
    }

    // Plus COGS and Inventory asset lines if totalCogs > 0
    if (totalCogs > 0) {
      postingLines.push(
        {
          accountId: mappings.cogsAccountId,
          debit: totalCogs,
          credit: 0,
          description: `تكلفة بضاعة مباعة لفاتورة ${invoice.invoiceNumber}`,
        },
        {
          accountId: mappings.inventoryAccountId,
          debit: 0,
          credit: totalCogs,
          description: `صرف مخزون بضاعة لفاتورة ${invoice.invoiceNumber}`,
        }
      );
    }

    const journalEntry = await postJournalEntry(tx, {
      date: invoice.issueDate,
      description: `قيد فاتورة مبيعات ${invoice.invoiceNumber} - ${invoice.customer.name}`,
      sourceType: "SALES_INVOICE",
      sourceId: invoice.id,
      postedById: userId,
      lines: postingLines,
    });

    return { invoice: updatedInvoice, journalEntry };
  };

  if (client && "salesInvoice" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

/**
 * Converts an accepted quotation into a sales order.
 *
 * This is the single implementation behind both the sales screen's convert
 * button and the CRM opportunity screen: the order it creates is a real
 * `SalesOrder` with the quotation's customer, lines, discount and tax carried
 * over, numbered from the same atomic sequence as a hand-entered order. The
 * quotation is marked ACCEPTED so it cannot be converted twice.
 */
export async function convertQuotationToOrderTransaction(
  quotationId: string,
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    const quotation = await tx.salesQuotation.findUnique({
      where: { id: quotationId },
      include: {
        items: true,
        orders: { select: { id: true, orderNumber: true } },
      },
    });

    if (!quotation) {
      throw new Error("QUOTATION_NOT_FOUND: عرض السعر غير موجود");
    }

    if (
      quotation.status === SalesQuotationStatus.REJECTED ||
      quotation.status === SalesQuotationStatus.EXPIRED
    ) {
      throw new Error("INVALID_STATUS: لا يمكن تحويل عرض أسعار ملغي أو مرفوض");
    }

    if (quotation.orders.length > 0) {
      throw new Error(
        `QUOTATION_ALREADY_CONVERTED: تم تحويل عرض السعر ${quotation.quotationNumber} إلى أمر بيع بالفعل`
      );
    }

    const companySettings = await tx.companySettings.findFirst();
    const orderNumber = await getNextSalesDocNumber(
      tx,
      "SO",
      companySettings?.orderPrefix || "SO"
    );

    const order = await tx.salesOrder.create({
      data: {
        orderNumber,
        customerId: quotation.customerId,
        quotationId: quotation.id,
        issueDate: new Date(),
        status: SalesOrderStatus.DRAFT,
        subtotal: quotation.subtotal,
        tax: quotation.tax,
        total: quotation.total,
        notes: quotation.notes
          ? `من عرض سعر ${quotation.quotationNumber}: ${quotation.notes}`
          : `من عرض سعر ${quotation.quotationNumber}`,
        items: {
          create: quotation.items.map((item) => ({
            productId: item.productId,
            quantity: item.quantity,
            unitPrice: item.unitPrice,
            discount: item.discount,
            taxRate: item.taxRate,
            taxAmount: item.taxAmount,
            total: item.total,
          })),
        },
      },
    });

    await tx.salesQuotation.update({
      where: { id: quotation.id },
      data: { status: SalesQuotationStatus.ACCEPTED },
    });

    return { order, quotation };
  };

  if (client && "salesQuotation" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

/**
 * Records a Customer Payment against an invoice or on account:
 * 1. Creates CustomerPayment record
 * 2. If invoiceId provided, updates invoice paidAmount & status (PARTIALLY_PAID or PAID)
 * 3. Decreases Customer Balance
 * 4. Posts Journal Entry: Dr Cash/Bank, Cr Accounts Receivable
 */
export async function recordCustomerPaymentTransaction(
  params: {
    customerId: string;
    invoiceId?: string;
    amount: number;
    method: PaymentMethod;
    date: Date;
    reference?: string;
    notes?: string;
    userId: string;
  },
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    const { customerId, invoiceId, amount, method, date, reference, notes, userId } = params;

    if (amount <= 0) {
      throw new Error("INVALID_AMOUNT: Payment amount must be strictly greater than 0");
    }

    const customer = await tx.customer.findUnique({
      where: { id: customerId },
    });
    if (!customer) {
      throw new Error("CUSTOMER_NOT_FOUND: Customer does not exist");
    }

    // 1. Validate the targeted invoice BEFORE anything is written:
    //    it must exist, belong to this customer, still be open, and the
    //    payment must not exceed what is still owed on it.
    let payableInvoice: {
      id: string;
      total: Prisma.Decimal;
      paidAmount: Prisma.Decimal;
    } | null = null;

    if (invoiceId) {
      const invoice = await tx.salesInvoice.findUnique({
        where: { id: invoiceId },
        select: {
          id: true,
          customerId: true,
          total: true,
          paidAmount: true,
          status: true,
        },
      });

      if (!invoice) {
        throw new Error("INVOICE_NOT_FOUND: الفاتورة المحددة غير موجودة");
      }
      if (invoice.customerId !== customerId) {
        throw new Error("INVOICE_CUSTOMER_MISMATCH: الفاتورة المحددة لا تخص هذا العميل");
      }
      if (
        invoice.status === SalesInvoiceStatus.DRAFT ||
        invoice.status === SalesInvoiceStatus.VOID
      ) {
        throw new Error(
          "INVOICE_NOT_PAYABLE: لا يمكن تسجيل سداد على فاتورة مسودة أو ملغاة"
        );
      }

      const remaining = Number(invoice.total) - Number(invoice.paidAmount);
      if (remaining <= 0.009) {
        throw new Error("INVOICE_ALREADY_PAID: هذه الفاتورة مسددة بالكامل");
      }
      if (amount - remaining > 0.009) {
        throw new Error(
          `PAYMENT_EXCEEDS_BALANCE: المبلغ (${amount.toFixed(2)}) أكبر من المتبقي على الفاتورة (${remaining.toFixed(2)})`
        );
      }

      payableInvoice = invoice;
    }

    const companySettings = await tx.companySettings.findFirst();
    const paymentNumber = await getNextSalesDocNumber(
      tx,
      "PAY",
      companySettings?.paymentPrefix || "PAY"
    );

    // 1. Create Payment
    const payment = await tx.customerPayment.create({
      data: {
        paymentNumber,
        customerId,
        invoiceId: invoiceId || null,
        amount: new Prisma.Decimal(amount),
        method,
        date,
        reference: reference || null,
        notes: notes || null,
      },
    });

    // 2. If an invoice was targeted, update its paid amount & status
    if (payableInvoice) {
      const currentPaid = Number(payableInvoice.paidAmount);
      const newPaid = currentPaid + amount;
      const invoiceTotal = Number(payableInvoice.total);

      const newStatus =
        newPaid >= invoiceTotal - 0.009
          ? SalesInvoiceStatus.PAID
          : SalesInvoiceStatus.PARTIALLY_PAID;

      await tx.salesInvoice.update({
        where: { id: payableInvoice.id },
        data: {
          paidAmount: new Prisma.Decimal(newPaid),
          status: newStatus,
        },
      });
    }

    // 3. Decrease Customer Balance
    await tx.customer.update({
      where: { id: customerId },
      data: {
        balance: {
          decrement: new Prisma.Decimal(amount),
        },
      },
    });

    // 4. Post Journal Entry: Dr Cash or Bank, Cr Accounts Receivable
    const mappings = await getPostingAccountMappings(tx);
    const paymentAccountId =
      method === PaymentMethod.BANK ? mappings.bankAccountId : mappings.cashAccountId;

    await postJournalEntry(tx, {
      date,
      description: `سند قبض ${paymentNumber} - من العميل: ${customer.name}`,
      sourceType: "CUSTOMER_PAYMENT",
      sourceId: payment.id,
      postedById: userId,
      lines: [
        // Dr Cash or Bank
        {
          accountId: paymentAccountId,
          debit: amount,
          credit: 0,
          description: `تحصيل سند قبض ${paymentNumber} (${method})`,
        },
        // Cr Accounts Receivable
        {
          accountId: mappings.arAccountId,
          debit: 0,
          credit: amount,
          description: `سداد من العميل ${customer.name} - سند ${paymentNumber}`,
        },
      ],
    });

    return { payment };
  };

  if (client && "customerPayment" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

/**
 * Creates and processes a Sales Return / Credit Note:
 * 1. Creates SalesReturn and lines
 * 2. Reverses Stock: IN movement on warehouse
 * 3. Decreases Customer Balance
 * 4. Posts Reversing Accounting Entry (Cr AR, Dr Sales Revenue, Dr VAT; Dr Inventory, Cr COGS)
 */
export async function createSalesReturnTransaction(
  params: {
    customerId: string;
    invoiceId?: string;
    warehouseId: string;
    notes?: string;
    items: { productId: string; quantity: number; unitPrice: number; taxRate: number }[];
    userId: string;
  },
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    const { customerId, invoiceId, warehouseId, notes, items, userId } = params;

    const customer = await tx.customer.findUnique({ where: { id: customerId } });
    if (!customer) throw new Error("CUSTOMER_NOT_FOUND");

    const companySettings = await tx.companySettings.findFirst();
    const returnNumber = await getNextSalesDocNumber(
      tx,
      "RTN",
      companySettings?.returnPrefix || "RTN"
    );

    // Calculate totals
    const calc = calculateDocumentTotals({
      items: items.map((i) => ({
        quantity: i.quantity,
        unitPrice: i.unitPrice,
        taxRate: i.taxRate,
      })),
    });

    const salesReturn = await tx.salesReturn.create({
      data: {
        returnNumber,
        customerId,
        invoiceId: invoiceId || null,
        status: "COMPLETED",
        subtotal: new Prisma.Decimal(calc.subtotal),
        tax: new Prisma.Decimal(calc.tax),
        total: new Prisma.Decimal(calc.total),
        notes: notes || null,
        items: {
          create: items.map((i) => {
            const line = calc.items.find((ci) => ci.unitPrice === i.unitPrice && ci.quantity === i.quantity);
            return {
              productId: i.productId,
              quantity: new Prisma.Decimal(i.quantity),
              unitPrice: new Prisma.Decimal(i.unitPrice),
              taxAmount: new Prisma.Decimal(line?.taxAmount || 0),
              total: new Prisma.Decimal(line?.total || 0),
            };
          }),
        },
      },
    });

    // Re-inward stock & compute COGS from the cost snapshot (invoice line first,
    // then the product's current cost for legacy lines that carry no snapshot).
    const invoiceSnapshotCosts = new Map<string, number>();
    if (invoiceId) {
      const invoiceLines = await tx.salesInvoiceItem.findMany({
        where: { invoiceId },
        select: { productId: true, unitCost: true },
      });
      for (const line of invoiceLines) {
        const cost = Number(line.unitCost);
        if (cost > 0) invoiceSnapshotCosts.set(line.productId, cost);
      }
    }

    let returnCogs = 0;
    for (const item of items) {
      const product = await tx.product.findUnique({
        where: { id: item.productId },
        select: { costPrice: true, trackStock: true },
      });
      if (product) {
        const snapshotCost = invoiceSnapshotCosts.get(item.productId);
        const unitCost = snapshotCost ?? Number(product.costPrice);
        returnCogs += item.quantity * unitCost;
        if (product.trackStock) {
          await recordStockMovement(tx, {
            productId: item.productId,
            warehouseId,
            type: StockMovementType.IN,
            quantity: item.quantity,
            unitCost,
            referenceType: "SALES_RETURN",
            referenceId: returnNumber,
            note: `مرتجع مبيعات - سند ${returnNumber}`,
            createdById: userId,
          });
        }
      }
    }

    // Decrement Customer Balance
    await tx.customer.update({
      where: { id: customerId },
      data: {
        balance: {
          decrement: new Prisma.Decimal(calc.total),
        },
      },
    });

    // Accounting entries via centralized posting service
    const mappings = await getPostingAccountMappings(tx);

    const returnPostingLines = [
      // Cr Accounts Receivable (Reduces customer debt)
      {
        accountId: mappings.arAccountId,
        debit: 0,
        credit: calc.total,
        description: `إشعار دائن / مرتجع مبيعات ${returnNumber} - ${customer.name}`,
      },
      // Dr Sales Revenue (Reverses revenue)
      {
        accountId: mappings.salesAccountId,
        debit: calc.subtotal,
        credit: 0,
        description: `عكس إيراد مرتجع مبيعات ${returnNumber}`,
      },
    ];

    if (calc.tax > 0) {
      returnPostingLines.push({
        accountId: mappings.taxAccountId,
        debit: calc.tax,
        credit: 0,
        description: `عكس ضريبة مبيعات مرتجع ${returnNumber}`,
      });
    }

    if (returnCogs > 0) {
      returnPostingLines.push(
        {
          accountId: mappings.inventoryAccountId,
          debit: returnCogs,
          credit: 0,
          description: `إعادة إدخال مخزون مرتجع مبيعات ${returnNumber}`,
        },
        {
          accountId: mappings.cogsAccountId,
          debit: 0,
          credit: returnCogs,
          description: `عكس تكلفة بضاعة مباعة مرتجع مبيعات ${returnNumber}`,
        }
      );
    }

    await postJournalEntry(tx, {
      date: new Date(),
      description: `قيد مرتجع مبيعات ${returnNumber} - ${customer.name}`,
      sourceType: "SALES_RETURN",
      sourceId: salesReturn.id,
      postedById: userId,
      lines: returnPostingLines,
    });

    return { salesReturn };
  };

  if (client && "salesReturn" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}

/**
 * Voids an issued invoice by posting reversing entries rather than deleting records:
 * 1. Sets invoice status to VOID
 * 2. Reverses stock back into warehouse
 * 3. Decreases customer balance
 * 4. Posts reversing journal entry
 */
export async function voidSalesInvoiceTransaction(
  invoiceId: string,
  warehouseId: string,
  userId: string,
  reason: string,
  client?: DbClient
) {
  const runner = async (tx: Prisma.TransactionClient) => {
    const invoice = await tx.salesInvoice.findUnique({
      where: { id: invoiceId },
      include: {
        customer: true,
        items: { include: { product: true } },
        payments: true,
      },
    });

    if (!invoice) throw new Error("INVOICE_NOT_FOUND");
    if (invoice.status === SalesInvoiceStatus.VOID) {
      throw new Error("ALREADY_VOID: Invoice is already void");
    }

    if (Number(invoice.paidAmount) > 0) {
      throw new Error("CANNOT_VOID_PAID_INVOICE: Cannot void an invoice with applied customer payments");
    }

    const invoiceTotal = Number(invoice.total);

    // 1. Mark status as VOID
    await tx.salesInvoice.update({
      where: { id: invoiceId },
      data: { status: SalesInvoiceStatus.VOID, notes: invoice.notes ? `${invoice.notes} | ملغاة: ${reason}` : `ملغاة: ${reason}` },
    });

    // 2. Reverse Stock (IN)
    let cogsToReverse = 0;
    for (const item of invoice.items) {
      const qty = Number(item.quantity);
      const snapshotCost = Number(item.unitCost);
      const unitCost =
        snapshotCost > 0 ? snapshotCost : Number(item.product.costPrice);
      cogsToReverse += qty * unitCost;
      if (item.product.trackStock) {
        await recordStockMovement(tx, {
          productId: item.productId,
          warehouseId,
          type: StockMovementType.IN,
          quantity: qty,
          unitCost,
          referenceType: "VOID_INVOICE",
          referenceId: invoice.invoiceNumber,
          note: `إلغاء فاتورة مبيعات ${invoice.invoiceNumber} - ${reason}`,
          createdById: userId,
        });
      }
    }

    // 3. Decrement customer balance
    await tx.customer.update({
      where: { id: invoice.customerId },
      data: {
        balance: {
          decrement: new Prisma.Decimal(invoiceTotal),
        },
      },
    });

    // 4. Reverse Journal Entry via centralized posting service
    const mappings = await getPostingAccountMappings(tx);
    const netSales = Number(invoice.subtotal) - Number(invoice.discount);
    const vat = Number(invoice.tax);

    const voidPostingLines = [
      {
        accountId: mappings.arAccountId,
        debit: 0,
        credit: invoiceTotal,
        description: `عكس استحقاق فاتورة مبيعات ملغاة ${invoice.invoiceNumber}`,
      },
      {
        accountId: mappings.salesAccountId,
        debit: netSales,
        credit: 0,
        description: `عكس إيراد فاتورة مبيعات ملغاة ${invoice.invoiceNumber}`,
      },
    ];

    if (vat > 0) {
      voidPostingLines.push({
        accountId: mappings.taxAccountId,
        debit: vat,
        credit: 0,
        description: `عكس ضريبة فاتورة مبيعات ملغاة ${invoice.invoiceNumber}`,
      });
    }

    if (cogsToReverse > 0) {
      voidPostingLines.push(
        {
          accountId: mappings.inventoryAccountId,
          debit: cogsToReverse,
          credit: 0,
          description: `إعادة إدخال مخزون فاتورة ملغاة ${invoice.invoiceNumber}`,
        },
        {
          accountId: mappings.cogsAccountId,
          debit: 0,
          credit: cogsToReverse,
          description: `عكس تكلفة بضاعة مباعة فاتورة ملغاة ${invoice.invoiceNumber}`,
        }
      );
    }

    await postJournalEntry(tx, {
      date: new Date(),
      description: `قيد إلغاء فاتورة مبيعات ${invoice.invoiceNumber} - ${reason}`,
      sourceType: "VOID_INVOICE",
      sourceId: invoice.id,
      postedById: userId,
      lines: voidPostingLines,
    });

    return { success: true };
  };

  if (client && "salesInvoice" in client && !("$transaction" in client)) {
    return runner(client as Prisma.TransactionClient);
  }

  return db.$transaction(async (tx) => runner(tx));
}
