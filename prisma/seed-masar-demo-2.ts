/** Masar sample data, part 2 (additive, idempotent): display currency + invoices dated this month. */
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();
const SAMPLE = "بيانات تجريبية";
const r2 = (n: number) => +n.toFixed(2);
function line(quantity: number, unitPrice: number, taxRate = 14) {
  const subtotal = r2(quantity * unitPrice);
  const taxAmount = r2((subtotal * taxRate) / 100);
  return { quantity, unitPrice, discount: 0, taxRate, taxAmount, subtotal, total: r2(subtotal + taxAmount) };
}
async function main() {
  // display currency only: labels, no amounts are converted
  const cs = await prisma.companySettings.findFirst();
  if (cs && cs.currency !== "SAR") {
    await prisma.companySettings.update({ where: { id: cs.id }, data: { currency: "SAR", currencySymbol: "ر.س" } });
    console.log("[masar-demo2] display currency set to SAR");
  }
  if (await prisma.salesInvoice.findUnique({ where: { invoiceNumber: "INV-2026-00010" } })) { console.log("[masar-demo2] invoices exist, skipping"); return; }
  const base = await prisma.salesInvoice.findUnique({ where: { invoiceNumber: "INV-2026-00001" } });
  const cust = await prisma.customer.findMany({ where: { code: { in: ["CUS-00001", "CUS-00002", "CUS-00003", "CUS-00004"] } } });
  if (!base || cust.length < 4) { console.log("[masar-demo2] sample base missing, skipping"); return; }
  const C = (code: string) => cust.find((c) => c.code === code)!.id;
  const prods = await prisma.product.findMany();
  const P = (sku: string) => { const p = prods.find((x) => x.sku === sku)!; return { id: p.id, price: Number(p.salePrice) }; };
  const today = new Date(); today.setUTCHours(2, 0, 0, 0);
  const defs = [
    { n: "INV-2026-00010", c: "CUS-00003", st: "PAID" as const, items: [["EL-003", 8], ["EL-002", 40]] as [string, number][] },
    { n: "INV-2026-00011", c: "CUS-00001", st: "ISSUED" as const, items: [["NT-003", 12], ["NT-004", 30]] as [string, number][] },
    { n: "INV-2026-00012", c: "CUS-00004", st: "PAID" as const, items: [["PK-001", 250], ["PK-003", 120]] as [string, number][] },
  ];
  let seq = 100;
  for (const d of defs) {
    const ls = d.items.map(([sku, q]) => ({ sku, l: line(q, P(sku).price) }));
    const subtotal = r2(ls.reduce((s, x) => s + x.l.subtotal, 0));
    const tax = r2(ls.reduce((s, x) => s + x.l.taxAmount, 0));
    const total = r2(subtotal + tax);
    const paid = d.st === "PAID" ? total : 0;
    const inv = await prisma.salesInvoice.create({
      data: {
        invoiceNumber: d.n, customerId: C(d.c), status: d.st, issueDate: today,
        dueDate: new Date(today.getTime() + 30 * 86400000), subtotal, discount: 0, tax, total, paidAmount: paid, notes: SAMPLE,
        items: { create: ls.map((x) => ({ productId: P(x.sku).id, quantity: x.l.quantity, unitPrice: x.l.unitPrice, discount: 0, taxRate: x.l.taxRate, taxAmount: x.l.taxAmount, total: x.l.total })) },
      },
    });
    if (paid > 0) {
      await prisma.customerPayment.create({
        data: { paymentNumber: `PAY-2026-${String(seq++).padStart(5, "0")}`, customerId: C(d.c), invoiceId: inv.id, amount: paid, method: "BANK", date: today, reference: "SAMPLE", notes: SAMPLE },
      });
    }
  }
  for (const id of cust.map((c) => c.id)) {
    const a = await prisma.salesInvoice.aggregate({ where: { customerId: id, status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, _sum: { total: true, paidAmount: true } });
    await prisma.customer.update({ where: { id }, data: { balance: Number(a._sum.total ?? 0) - Number(a._sum.paidAmount ?? 0) } });
  }
  console.log("[masar-demo2] done");
}
main().then(() => prisma.$disconnect()).catch(async (e) => { console.error("[masar-demo2] failed", e); await prisma.$disconnect(); process.exit(0); });
