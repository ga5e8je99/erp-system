import { toMinorUnits, fromMinorUnits } from "@/lib/money";

/**
 * GRNI (Goods Received Not Invoiced) allocation.
 *
 * A goods receipt already debited Inventory and credited GRNI at the receipt cost.
 * When a supplier invoice arrives it must:
 *   1. clear GRNI for the quantity that was actually received (Dr GRNI), and
 *   2. book the difference between the invoiced price and the receipt cost to PPV.
 *
 * Quantity the invoice bills that was never received has no GRNI to clear, so it
 * follows the existing receipt-less path: the invoice capitalises it into Inventory.
 * That keeps the ledger balanced without inventing a GRNI movement for goods that
 * never entered the warehouse.
 */

export interface GrniReceiptLine {
  receiptItemId: string;
  productId: string;
  /** Quantity received on this receipt line. */
  quantity: number;
  /** Cost per unit posted to GRNI when the receipt was created. */
  unitCost: number;
  /** Quantity already cleared by earlier supplier invoices. */
  invoicedQuantity: number;
}

export interface GrniInvoiceLine {
  productId: string;
  quantity: number;
  /** Line value net of every discount, before tax. */
  netAmount: number;
}

export interface GrniClearing {
  receiptItemId: string;
  quantity: number;
}

export interface GrniAllocationLine {
  productId: string;
  quantity: number;
  netAmount: number;
  /** Quantity matched against a receipt and cleared out of GRNI. */
  clearedQuantity: number;
  /** Quantity with no receipt behind it; capitalised into Inventory at invoice price. */
  unreceivedQuantity: number;
  /** Debit to GRNI. */
  grniAmount: number;
  /** Debit to Inventory. */
  inventoryAmount: number;
  /** Signed PPV: positive = debit (paid above receipt cost), negative = credit. */
  ppvAmount: number;
  clears: GrniClearing[];
}

export interface GrniAllocationResult {
  lines: GrniAllocationLine[];
  grniTotal: number;
  inventoryTotal: number;
  ppvTotal: number;
}

/**
 * Allocates invoice lines against outstanding receipt lines, FIFO in the order the
 * receipt lines are supplied. Receipt quantities already cleared by a previous
 * invoice are skipped, so two invoices can never clear the same receipt twice.
 */
export function allocateInvoiceToReceipts(
  invoiceLines: GrniInvoiceLine[],
  receiptLines: GrniReceiptLine[]
): GrniAllocationResult {
  // Working copy of the outstanding quantity per receipt line.
  const outstanding = receiptLines.map((line) => ({
    receiptItemId: line.receiptItemId,
    productId: line.productId,
    unitCostMinor: toMinorUnits(line.unitCost),
    remaining: Math.max(0, line.quantity - line.invoicedQuantity),
  }));

  const lines: GrniAllocationLine[] = [];
  let grniTotalMinor = 0;
  let inventoryTotalMinor = 0;
  let ppvTotalMinor = 0;

  for (const invoiceLine of invoiceLines) {
    const quantity = Math.max(0, invoiceLine.quantity);
    const netMinor = toMinorUnits(invoiceLine.netAmount);
    const unitPriceMinor = quantity > 0 ? netMinor / quantity : 0;

    let remainingQty = quantity;
    let grniMinor = 0;
    const clears: GrniClearing[] = [];

    for (const candidate of outstanding) {
      if (remainingQty <= 0) break;
      if (candidate.productId !== invoiceLine.productId) continue;
      if (candidate.remaining <= 0) continue;

      const take = Math.min(remainingQty, candidate.remaining);
      grniMinor += Math.round(candidate.unitCostMinor * take);
      candidate.remaining -= take;
      remainingQty -= take;
      clears.push({ receiptItemId: candidate.receiptItemId, quantity: take });
    }

    const clearedQuantity = quantity - remainingQty;
    const clearedValueMinor = Math.round(unitPriceMinor * clearedQuantity);
    const inventoryMinor = netMinor - clearedValueMinor;
    const ppvMinor = clearedValueMinor - grniMinor;

    grniTotalMinor += grniMinor;
    inventoryTotalMinor += inventoryMinor;
    ppvTotalMinor += ppvMinor;

    lines.push({
      productId: invoiceLine.productId,
      quantity,
      netAmount: fromMinorUnits(netMinor),
      clearedQuantity,
      unreceivedQuantity: remainingQty,
      grniAmount: fromMinorUnits(grniMinor),
      inventoryAmount: fromMinorUnits(inventoryMinor),
      ppvAmount: fromMinorUnits(ppvMinor),
      clears,
    });
  }

  return {
    lines,
    grniTotal: fromMinorUnits(grniTotalMinor),
    inventoryTotal: fromMinorUnits(inventoryTotalMinor),
    ppvTotal: fromMinorUnits(ppvTotalMinor),
  };
}

/**
 * Spreads a document-level discount over invoice lines pro-rata to their subtotal,
 * so every line has a net value that adds up to the invoice net subtotal.
 */
export function allocateHeaderDiscount(
  lines: Array<{ productId: string; quantity: number; subtotal: number; discount: number }>,
  headerDiscount: number
): GrniInvoiceLine[] {
  const subtotalMinor = lines.reduce((sum, l) => sum + toMinorUnits(l.subtotal), 0);
  const headerMinor = toMinorUnits(headerDiscount);

  let allocatedMinor = 0;

  return lines.map((line, index) => {
    const lineSubtotalMinor = toMinorUnits(line.subtotal);
    let shareMinor = 0;

    if (headerMinor > 0 && subtotalMinor > 0) {
      shareMinor =
        index === lines.length - 1
          ? headerMinor - allocatedMinor // last line absorbs rounding
          : Math.round((lineSubtotalMinor * headerMinor) / subtotalMinor);
      allocatedMinor += shareMinor;
    }

    const netMinor = Math.max(
      0,
      lineSubtotalMinor - toMinorUnits(line.discount) - shareMinor
    );

    return {
      productId: line.productId,
      quantity: line.quantity,
      netAmount: fromMinorUnits(netMinor),
    };
  });
}
