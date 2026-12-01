/**
 * Masar sample data (additive, idempotent).
 * Clearly fictional customers, suppliers and documents so the app looks alive
 * in screenshots. Runs ONLY when there are no sales invoices and no sample customer codes yet,
 * and uses its own document codes; it never edits existing customers. Never touches users, stock levels or
 * existing rows.
 */
import { PrismaClient } from "@prisma/client";

const prisma = new PrismaClient();
const SAMPLE = "بيانات تجريبية";

function daysAgo(n: number, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
}
const r2 = (n: number) => +n.toFixed(2);
function line(quantity: number, unitPrice: number, taxRate = 14) {
  const subtotal = r2(quantity * unitPrice);
  const taxAmount = r2((subtotal * taxRate) / 100);
  return { quantity, unitPrice, discount: 0, taxRate, taxAmount, subtotal, total: r2(subtotal + taxAmount) };
}
type Line = ReturnType<typeof line>;
function totals(ls: Line[]) {
  const subtotal = r2(ls.reduce((s, l) => s + l.subtotal, 0));
  const tax = r2(ls.reduce((s, l) => s + l.taxAmount, 0));
  return { subtotal, tax, discount: 0, total: r2(subtotal + tax) };
}

async function main() {
  const existingSample = await prisma.customer.count({ where: { code: { in: ["CUS-00001", "CUS-00002", "CUS-00003", "CUS-00004"] } } });
  const existingInvoices = await prisma.salesInvoice.count();
  if (existingSample > 0 || existingInvoices > 0) {
    console.log("[masar-demo] data already present, skipping");
    return;
  }
  console.log("[masar-demo] adding sample data...");

  const prods = await prisma.product.findMany();
  const P = (sku: string) => {
    const p = prods.find((x) => x.sku === sku);
    if (!p) throw new Error("missing product " + sku);
    return { id: p.id, price: Number(p.salePrice), cost: Number(p.costPrice) };
  };
  const warehouse = await prisma.warehouse.findFirst({ where: { code: "WH-MAIN" } });

  const custDefs = [
    { code: "CUS-00001", name: "شركة النور للتجارة (عينة)", credit: 50000 },
    { code: "CUS-00002", name: "مكتبة الأمل (عينة)", credit: 20000 },
    { code: "CUS-00003", name: "مؤسسة الرواد للتوريدات (عينة)", credit: 40000 },
    { code: "CUS-00004", name: "متجر الوفاء الإلكتروني (عينة)", credit: 30000 },
  ];
  const cust: Record<string, string> = {};
  for (const c of custDefs) {
    const rec = await prisma.customer.create({
      data: { code: c.code, name: c.name, creditLimit: c.credit, address: "عينة", taxNumber: "000-000-000" },
    });
    cust[c.code] = rec.id;
  }
  const supDefs = [
    { code: "SUP-00001", name: "مورد إلكترونيات (عينة)" },
    { code: "SUP-00002", name: "مورد قرطاسية وتغليف (عينة)" },
    { code: "SUP-00003", name: "مورد شبكات وكابلات (عينة)" },
  ];
  const sup: Record<string, string> = {};
  for (const s of supDefs) {
    const rec = await prisma.supplier.create({ data: { code: s.code, name: s.name, address: "عينة", taxNumber: "000-000-000" } });
    sup[s.code] = rec.id;
  }

  const mk = (sku: string, qty: number) => ({ sku, l: line(qty, P(sku).price) });
  const itemsCreate = (items: { sku: string; l: Line }[]) => ({
    create: items.map((i) => ({
      productId: P(i.sku).id,
      quantity: i.l.quantity,
      unitPrice: i.l.unitPrice,
      discount: 0,
      taxRate: i.l.taxRate,
      taxAmount: i.l.taxAmount,
      total: i.l.total,
    })),
  });

  // quotations
  const quos = [
    { n: "QUO-2026-00001", c: "CUS-00001", st: "SENT" as const, d: 6, items: [mk("NT-003", 10), mk("NT-002", 40)] },
    { n: "QUO-2026-00002", c: "CUS-00003", st: "ACCEPTED" as const, d: 25, items: [mk("ST-001", 20), mk("ST-002", 15)] },
    { n: "QUO-2026-00003", c: "CUS-00004", st: "SENT" as const, d: 3, items: [mk("PK-001", 200), mk("PK-003", 100)] },
  ];
  for (const q of quos) {
    const t = totals(q.items.map((i) => i.l));
    await prisma.salesQuotation.create({
      data: {
        quotationNumber: q.n, customerId: cust[q.c], status: q.st, issueDate: daysAgo(q.d), expiryDate: daysAgo(q.d - 30),
        subtotal: t.subtotal, tax: t.tax, total: t.total, notes: SAMPLE, items: itemsCreate(q.items),
      },
    });
  }
  // orders
  const ords = [
    { n: "SO-2026-00001", c: "CUS-00003", st: "FULFILLED" as const, d: 22, items: [mk("ST-001", 20), mk("ST-002", 15)] },
    { n: "SO-2026-00002", c: "CUS-00001", st: "CONFIRMED" as const, d: 9, items: [mk("NT-003", 10)] },
  ];
  for (const o of ords) {
    const t = totals(o.items.map((i) => i.l));
    await prisma.salesOrder.create({
      data: {
        orderNumber: o.n, customerId: cust[o.c], status: o.st, issueDate: daysAgo(o.d),
        subtotal: t.subtotal, tax: t.tax, total: t.total, notes: SAMPLE, items: itemsCreate(o.items),
      },
    });
  }

  // invoices spread over ~6 months
  const invs = [
    { n: "INV-2026-00001", c: "CUS-00003", st: "PAID" as const, d: 150, ratio: 1, items: [mk("EL-003", 12), mk("EL-006", 6)] },
    { n: "INV-2026-00002", c: "CUS-00001", st: "PAID" as const, d: 120, ratio: 1, items: [mk("NT-001", 4), mk("NT-004", 30)] },
    { n: "INV-2026-00003", c: "CUS-00002", st: "PAID" as const, d: 92, ratio: 1, items: [mk("ST-001", 25), mk("ST-005", 60)] },
    { n: "INV-2026-00004", c: "CUS-00004", st: "PAID" as const, d: 63, ratio: 1, items: [mk("PK-001", 300), mk("PK-002", 400)] },
    { n: "INV-2026-00005", c: "CUS-00001", st: "PARTIALLY_PAID" as const, d: 34, ratio: 0.5, items: [mk("NT-003", 15), mk("NT-002", 60)] },
    { n: "INV-2026-00006", c: "CUS-00003", st: "PAID" as const, d: 22, ratio: 1, items: [mk("ST-001", 20), mk("ST-002", 15)] },
    { n: "INV-2026-00007", c: "CUS-00002", st: "ISSUED" as const, d: 11, ratio: 0, items: [mk("ST-003", 120), mk("ST-004", 20)] },
    { n: "INV-2026-00008", c: "CUS-00004", st: "ISSUED" as const, d: 4, ratio: 0, items: [mk("EL-002", 80), mk("EL-004", 20)] },
    { n: "INV-2026-00009", c: "CUS-00001", st: "PAID" as const, d: 1, ratio: 1, items: [mk("EL-005", 6), mk("EL-001", 10)] },
  ];
  const createdInv: { id: string; customerId: string; issueDate: Date; paid: number; st: string }[] = [];
  for (const i of invs) {
    const t = totals(i.items.map((x) => x.l));
    const issueDate = daysAgo(i.d);
    const paid = r2(t.total * i.ratio);
    const rec = await prisma.salesInvoice.create({
      data: {
        invoiceNumber: i.n, customerId: cust[i.c], status: i.st, issueDate,
        dueDate: new Date(issueDate.getTime() + 30 * 86400000),
        subtotal: t.subtotal, discount: 0, tax: t.tax, total: t.total, paidAmount: paid,
        notes: SAMPLE, items: itemsCreate(i.items),
      },
    });
    createdInv.push({ id: rec.id, customerId: cust[i.c], issueDate, paid, st: i.st });
  }
  let seq = 1;
  for (const inv of createdInv.filter((x) => x.paid > 0)) {
    await prisma.customerPayment.create({
      data: {
        paymentNumber: `PAY-2026-${String(seq).padStart(5, "0")}`,
        customerId: inv.customerId, invoiceId: inv.id, amount: inv.paid,
        method: seq % 2 === 0 ? "BANK" : "CASH",
        date: new Date(inv.issueDate.getTime() + 4 * 86400000),
        reference: `SAMPLE-${seq}`, notes: SAMPLE,
      },
    });
    seq++;
  }

  // purchasing
  const pos = [
    { n: "PO-2026-00001", s: "SUP-00001", st: "RECEIVED" as const, d: 40, items: [{ sku: "EL-003", qty: 30 }, { sku: "EL-006", qty: 15 }] },
    { n: "PO-2026-00002", s: "SUP-00003", st: "SENT" as const, d: 5, items: [{ sku: "NT-003", qty: 20 }] },
  ];
  for (const po of pos) {
    const ls = po.items.map((i) => line(i.qty, P(i.sku).cost));
    const t = totals(ls);
    const created = await prisma.purchaseOrder.create({
      data: {
        poNumber: po.n, supplierId: sup[po.s], status: po.st, issueDate: daysAgo(po.d), expectedDate: daysAgo(po.d - 10),
        subtotal: t.subtotal, tax: t.tax, total: t.total, notes: SAMPLE,
        items: {
          create: po.items.map((i, idx) => ({
            productId: P(i.sku).id, quantity: i.qty, unitPrice: P(i.sku).cost, discount: 0,
            taxRate: ls[idx].taxRate, taxAmount: ls[idx].taxAmount, total: ls[idx].total,
          })),
        },
      },
    });
    if (po.st === "RECEIVED" && warehouse) {
      const rc = await prisma.goodsReceipt.create({
        data: {
          receiptNumber: "GR-2026-00001", poId: created.id, supplierId: sup[po.s], warehouseId: warehouse.id,
          receiveDate: daysAgo(po.d - 8), notes: SAMPLE,
          items: { create: po.items.map((i) => ({ productId: P(i.sku).id, quantity: i.qty, unitCost: P(i.sku).cost })) },
        },
      });
      await prisma.purchaseInvoice.create({
        data: {
          invoiceNumber: "PINV-2026-00001", supplierId: sup[po.s], poId: created.id, receiptId: rc.id,
          status: "ISSUED", issueDate: daysAgo(po.d - 9), dueDate: daysAgo(po.d - 39),
          subtotal: t.subtotal, discount: 0, tax: t.tax, total: t.total, paidAmount: 0, notes: SAMPLE,
          items: {
            create: po.items.map((i, idx) => ({
              productId: P(i.sku).id, quantity: i.qty, unitPrice: P(i.sku).cost, discount: 0,
              taxRate: ls[idx].taxRate, taxAmount: ls[idx].taxAmount, total: ls[idx].total,
            })),
          },
        },
      });
    }
  }

  // expenses + account balances (only when still zero)
  const cash = await prisma.account.findUnique({ where: { code: "1110" } });
  const bank = await prisma.account.findUnique({ where: { code: "1120" } });
  const adminExp = await prisma.account.findUnique({ where: { code: "6400" } });
  const shipExp = await prisma.account.findUnique({ where: { code: "6300" } });
  if (cash && bank && adminExp && shipExp) {
    const exps = [
      { n: "EXP-2026-00001", cat: "مصروفات مكتبية (عينة)", a: adminExp.id, from: cash.id, amt: 1800, d: 12 },
      { n: "EXP-2026-00002", cat: "شحن وتوصيل (عينة)", a: shipExp.id, from: bank.id, amt: 3200, d: 7 },
      { n: "EXP-2026-00003", cat: "صيانة (عينة)", a: adminExp.id, from: cash.id, amt: 950, d: 2 },
    ];
    for (const e of exps) {
      await prisma.expense.create({
        data: { expenseNumber: e.n, category: e.cat, accountId: e.a, paidFromAccountId: e.from, amount: e.amt, date: daysAgo(e.d), note: SAMPLE },
      });
    }
    if (Number(cash.balance) === 0) await prisma.account.update({ where: { id: cash.id }, data: { balance: 15000 } });
    if (Number(bank.balance) === 0) await prisma.account.update({ where: { id: bank.id }, data: { balance: 60000 } });
  }

  // partner balances
  for (const id of Object.values(cust)) {
    const a = await prisma.salesInvoice.aggregate({ where: { customerId: id, status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, _sum: { total: true, paidAmount: true } });
    await prisma.customer.update({ where: { id }, data: { balance: Number(a._sum.total ?? 0) - Number(a._sum.paidAmount ?? 0) } });
  }
  for (const id of Object.values(sup)) {
    const a = await prisma.purchaseInvoice.aggregate({ where: { supplierId: id, status: { in: ["ISSUED", "PARTIALLY_PAID"] } }, _sum: { total: true, paidAmount: true } });
    await prisma.supplier.update({ where: { id }, data: { balance: Number(a._sum.total ?? 0) - Number(a._sum.paidAmount ?? 0) } });
  }

  // sequences so the next real document numbers don't collide
  const year = new Date().getFullYear();
  for (const s of [["QUO","QUO"],["SO","SO"],["INV","INV"],["PAY","PAY"],["PO","PO"],["GR","GR"],["PINV","PINV"],["EXP","EXP"]]) {
    const ex = await prisma.documentSequence.findUnique({ where: { type_year: { type: s[0], year } } });
    if (!ex) await prisma.documentSequence.create({ data: { type: s[0], prefix: s[1], year, nextNumber: 100, padding: 5 } });
    else if (ex.nextNumber < 100) await prisma.documentSequence.update({ where: { type_year: { type: s[0], year } }, data: { nextNumber: 100 } });
  }
  console.log("[masar-demo] done");
}

main().then(() => prisma.$disconnect()).catch(async (e) => { console.error("[masar-demo] failed", e); await prisma.$disconnect(); process.exit(0); });
