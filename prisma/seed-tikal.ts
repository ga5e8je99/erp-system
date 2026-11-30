/**
 * Tikal demo seed.
 *
 * Every record created here is clearly-labelled sample data for a sales demo.
 * It is never real Tikal data, never real prices, and it lives in its own
 * Postgres schema (tikal_demo) so it can never touch the original application.
 */
import { PrismaClient } from "@prisma/client";
import bcryptjs from "bcryptjs";

const prisma = new PrismaClient();

const SAMPLE = "بيانات تجريبية - عرض توضيحي";

function daysAgo(n: number, hour = 10) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  d.setHours(hour, 0, 0, 0);
  return d;
}

type Line = { quantity: number; unitPrice: number; discount: number; taxRate: number; taxAmount: number; total: number; subtotal: number };

function line(quantity: number, unitPrice: number, taxRate = 14, discount = 0): Line {
  const gross = +(quantity * unitPrice - discount).toFixed(2);
  const taxAmount = +((gross * taxRate) / 100).toFixed(2);
  return {
    quantity,
    unitPrice,
    discount,
    taxRate,
    taxAmount,
    subtotal: gross,
    total: +(gross + taxAmount).toFixed(2),
  };
}

function totals(lines: Line[]) {
  const subtotal = +lines.reduce((s, l) => s + l.subtotal, 0).toFixed(2);
  const tax = +lines.reduce((s, l) => s + l.taxAmount, 0).toFixed(2);
  const discount = +lines.reduce((s, l) => s + l.discount, 0).toFixed(2);
  return { subtotal, tax, discount, total: +(subtotal + tax).toFixed(2) };
}

async function main() {
  console.log("[tikal] seeding demo data...");

  // ---------------------------------------------------------------- settings
  await prisma.companySettings.updateMany({
    data: {
      name: "تيكال لأنظمة المياه والري (نسخة تجريبية)",
      taxNumber: "000-000-000",
      phone: "+20 2 0000 0000",
      email: "info@tikal-demo.example",
      address: "المصنع: المنطقة الصناعية - مدينة بدر، القاهرة | المكتب: مدينة نصر، القاهرة",
      currency: "EGP",
      defaultTaxRate: 14,
      invoicePrefix: "INV",
      orderPrefix: "SO",
      poPrefix: "PO",
      receiptPrefix: "GR",
      returnPrefix: "RTN",
      paymentPrefix: "PAY",
      journalPrefix: "JRN",
      expensePrefix: "EXP",
    },
  });

  // ---------------------------------------------------------------- users
  const adminRole = await prisma.role.findFirst({ where: { name: "Admin" } });
  if (adminRole) {
    await prisma.user.upsert({
      where: { email: "demo@tikal.local" },
      update: { name: "عرض توضيحي (Demo)", roleId: adminRole.id, isActive: true },
      create: {
        name: "عرض توضيحي (Demo)",
        email: "demo@tikal.local",
        passwordHash: bcryptjs.hashSync("Demo@12345", 10),
        roleId: adminRole.id,
        locale: "ar",
        isActive: true,
      },
    });
  }

  // ---------------------------------------------------------------- units
  const unitDefs = [
    { name: "مجموعة", symbol: "مجموعة" },
    { name: "طن", symbol: "طن" },
  ];
  for (const u of unitDefs) {
    const existing = await prisma.unit.findFirst({ where: { name: u.name } });
    if (!existing) await prisma.unit.create({ data: u });
  }
  const units = await prisma.unit.findMany();
  const unitId = (name: string) => units.find((u) => u.name === name)!.id;

  // ---------------------------------------------------------------- categories
  const categoryDefs = [
    { name: "محطات معالجة المياه", description: SAMPLE },
    { name: "وحدات التحلية", description: SAMPLE },
    { name: "أنظمة الري", description: SAMPLE },
    { name: "قطع غيار ومستهلكات", description: SAMPLE },
    { name: "كيماويات معالجة", description: SAMPLE },
  ];
  const categoryIds: Record<string, string> = {};
  for (const c of categoryDefs) {
    const found = await prisma.category.findFirst({ where: { name: c.name } });
    const rec = found ?? (await prisma.category.create({ data: c }));
    categoryIds[c.name] = rec.id;
  }

  // ---------------------------------------------------------------- products
  const warehouse = await prisma.warehouse.findFirst({ where: { code: "WH-MAIN" } });
  if (!warehouse) throw new Error("main warehouse missing");

  const productDefs = [
    { sku: "TKL-RO-50", name: "وحدة تحلية وتنقية مياه RO - 50 م3/يوم", category: "وحدات التحلية", unit: "مجموعة", cost: 900000, price: 1200000, reorder: 1, qty: 2 },
    { sku: "TKL-STP-100", name: "محطة معالجة صرف صناعي - 100 م3/يوم", category: "محطات معالجة المياه", unit: "مجموعة", cost: 1500000, price: 2000000, reorder: 1, qty: 1 },
    { sku: "TKL-DRIP-50", name: "شبكة ري بالتنقيط - 50 فدان", category: "أنظمة الري", unit: "مجموعة", cost: 300000, price: 450000, reorder: 1, qty: 3 },
    { sku: "TKL-PUMP-15", name: "مضخة طرد مركزي 15 ك.و", category: "قطع غيار ومستهلكات", unit: "قطعة", cost: 20000, price: 30000, reorder: 5, qty: 12 },
    { sku: "TKL-FILT-SAND", name: "فلتر رملي ضغط عالي", category: "محطات معالجة المياه", unit: "قطعة", cost: 40000, price: 60000, reorder: 3, qty: 4 },
    { sku: "TKL-FILT-CARBON", name: "فلتر كربوني", category: "محطات معالجة المياه", unit: "قطعة", cost: 35000, price: 50000, reorder: 3, qty: 2 },
    { sku: "TKL-MEMB-4040", name: "غشاء RO مقاس 4040", category: "قطع غيار ومستهلكات", unit: "قطعة", cost: 5000, price: 8000, reorder: 20, qty: 8 },
    { sku: "TKL-VALVE-2", name: "محبس فراشة 2 بوصة", category: "قطع غيار ومستهلكات", unit: "قطعة", cost: 800, price: 1500, reorder: 30, qty: 45 },
    { sku: "TKL-PIPE-HDPE", name: "أنبوب HDPE قطر 110 مم", category: "أنظمة الري", unit: "متر", cost: 200, price: 350, reorder: 500, qty: 1200 },
    { sku: "TKL-CHEM-ANTI", name: "مانع ترسيب للأغشية", category: "كيماويات معالجة", unit: "لتر", cost: 300, price: 500, reorder: 100, qty: 60 },
    { sku: "TKL-CHEM-CHLOR", name: "هيبوكلوريت صوديوم 12%", category: "كيماويات معالجة", unit: "لتر", cost: 100, price: 180, reorder: 200, qty: 350 },
    { sku: "TKL-CTRL-PLC", name: "لوحة تحكم PLC لمحطة معالجة", category: "محطات معالجة المياه", unit: "قطعة", cost: 60000, price: 90000, reorder: 2, qty: 3 },
    { sku: "TKL-SPARE-KIT", name: "طقم صيانة سنوي للمحطة", category: "قطع غيار ومستهلكات", unit: "طقم", cost: 15000, price: 25000, reorder: 4, qty: 5 },
    { sku: "TKL-SVC-AMC", name: "عقد تشغيل وصيانة سنوي", category: "قطع غيار ومستهلكات", unit: "مجموعة", cost: 0, price: 300000, reorder: 0, qty: 0, trackStock: false },
  ];

  const products: Record<string, string> = {};
  for (const p of productDefs) {
    const unitName = units.some((u) => u.name === p.unit) ? p.unit : "قطعة";
    const rec = await prisma.product.upsert({
      where: { sku: p.sku },
      update: {
        name: p.name,
        costPrice: p.cost,
        salePrice: p.price,
        reorderLevel: p.reorder,
        categoryId: categoryIds[p.category],
        unitId: unitId(unitName),
        trackStock: p.trackStock !== false,
      },
      create: {
        sku: p.sku,
        name: p.name,
        description: `${SAMPLE} - صنف نموذجي لقطاع معالجة المياه والري`,
        categoryId: categoryIds[p.category],
        unitId: unitId(unitName),
        costPrice: p.cost,
        salePrice: p.price,
        reorderLevel: p.reorder,
        trackStock: p.trackStock !== false,
        isActive: true,
      },
    });
    products[p.sku] = rec.id;
  }

  // ---------------------------------------------------------------- partners
  const customerDefs = [
    { code: "CUS-00001", name: "شركة الدلتا للمقاولات (عينة)", phone: "+20 100 000 0001", email: "buyer@delta-sample.example", address: "القاهرة الجديدة (عينة)", credit: 5000000 },
    { code: "CUS-00002", name: "جهاز مياه المحافظة - إدارة المشروعات (عينة)", phone: "+20 100 000 0002", email: "projects@water-authority-sample.example", address: "المحافظة (عينة)", credit: 10000000 },
    { code: "CUS-00003", name: "مزارع النيل الحديثة (عينة)", phone: "+20 100 000 0003", email: "farm@nile-farms-sample.example", address: "البحيرة (عينة)", credit: 2000000 },
    { code: "CUS-00004", name: "مكتب النيل للاستشارات الهندسية (عينة)", phone: "+20 100 000 0004", email: "office@nile-consult-sample.example", address: "مدينة نصر، القاهرة (عينة)", credit: 1000000 },
  ];
  const customers: Record<string, string> = {};
  for (const c of customerDefs) {
    const rec = await prisma.customer.upsert({
      where: { code: c.code },
      update: { name: c.name },
      create: {
        code: c.code,
        name: c.name,
        phone: c.phone,
        email: c.email,
        address: c.address,
        creditLimit: c.credit,
        taxNumber: "000-000-000",
      },
    });
    customers[c.code] = rec.id;
  }

  const supplierDefs = [
    { code: "SUP-00001", name: "مورد أغشية وفلاتر (عينة)", phone: "+20 100 000 0011", email: "sales@membranes-sample.example" },
    { code: "SUP-00002", name: "مورد مضخات ومحركات (عينة)", phone: "+20 100 000 0012", email: "sales@pumps-sample.example" },
    { code: "SUP-00003", name: "مورد كيماويات معالجة (عينة)", phone: "+20 100 000 0013", email: "sales@chemicals-sample.example" },
    { code: "SUP-00004", name: "مورد مواسير ووصلات (عينة)", phone: "+20 100 000 0014", email: "sales@pipes-sample.example" },
  ];
  const suppliers: Record<string, string> = {};
  for (const s of supplierDefs) {
    const rec = await prisma.supplier.upsert({
      where: { code: s.code },
      update: { name: s.name },
      create: { code: s.code, name: s.name, phone: s.phone, email: s.email, address: "القاهرة (عينة)", taxNumber: "000-000-000" },
    });
    suppliers[s.code] = rec.id;
  }

  // ---------------------------------------------------------------- quotations
  const quotationDefs = [
    {
      number: "QUO-2026-00001",
      customer: "CUS-00002",
      status: "SENT" as const,
      issueDate: daysAgo(9),
      expiryDate: daysAgo(-21),
      notes: `مناقصة توريد وتركيب محطة معالجة مياه - ${SAMPLE}`,
      items: [
        { sku: "TKL-STP-100", l: line(1, 2000000) },
        { sku: "TKL-CTRL-PLC", l: line(1, 90000) },
        { sku: "TKL-SVC-AMC", l: line(1, 300000) },
      ],
    },
    {
      number: "QUO-2026-00002",
      customer: "CUS-00003",
      status: "ACCEPTED" as const,
      issueDate: daysAgo(34),
      expiryDate: daysAgo(-6),
      notes: `عرض توريد وتركيب شبكة ري - ${SAMPLE}`,
      items: [
        { sku: "TKL-DRIP-50", l: line(1, 450000) },
        { sku: "TKL-PIPE-HDPE", l: line(800, 350) },
        { sku: "TKL-PUMP-15", l: line(2, 30000) },
      ],
    },
    {
      number: "QUO-2026-00003",
      customer: "CUS-00001",
      status: "ACCEPTED" as const,
      issueDate: daysAgo(52),
      expiryDate: daysAgo(22),
      notes: `عرض وحدة تحلية 50 م3/يوم - ${SAMPLE}`,
      items: [
        { sku: "TKL-RO-50", l: line(1, 1200000) },
        { sku: "TKL-FILT-SAND", l: line(2, 60000) },
        { sku: "TKL-CHEM-ANTI", l: line(50, 500) },
      ],
    },
    {
      number: "QUO-2026-00004",
      customer: "CUS-00004",
      status: "SENT" as const,
      issueDate: daysAgo(4),
      expiryDate: daysAgo(-26),
      notes: `عرض توريد قطع غيار وأغشية - ${SAMPLE}`,
      items: [
        { sku: "TKL-MEMB-4040", l: line(12, 8000) },
        { sku: "TKL-SPARE-KIT", l: line(1, 25000) },
      ],
    },
    {
      number: "QUO-2026-00005",
      customer: "CUS-00002",
      status: "REJECTED" as const,
      issueDate: daysAgo(75),
      expiryDate: daysAgo(45),
      notes: `مناقصة تشغيل وصيانة سنوية - لم يتم الترسية - ${SAMPLE}`,
      items: [{ sku: "TKL-SVC-AMC", l: line(1, 300000) }],
    },
  ];

  for (const q of quotationDefs) {
    const t = totals(q.items.map((i) => i.l));
    const existing = await prisma.salesQuotation.findUnique({ where: { quotationNumber: q.number } });
    if (existing) continue;
    await prisma.salesQuotation.create({
      data: {
        quotationNumber: q.number,
        customerId: customers[q.customer],
        status: q.status,
        issueDate: q.issueDate,
        expiryDate: q.expiryDate,
        subtotal: t.subtotal,
        tax: t.tax,
        total: t.total,
        notes: q.notes,
        items: {
          create: q.items.map((i) => ({
            productId: products[i.sku],
            quantity: i.l.quantity,
            unitPrice: i.l.unitPrice,
            discount: i.l.discount,
            taxRate: i.l.taxRate,
            taxAmount: i.l.taxAmount,
            total: i.l.total,
          })),
        },
      },
    });
  }

  // ---------------------------------------------------------------- orders
  const orderDefs = [
    {
      number: "SO-2026-00001",
      customer: "CUS-00003",
      quotation: "QUO-2026-00002",
      status: "FULFILLED" as const,
      issueDate: daysAgo(30),
      notes: `أمر بيع - مشروع شبكة الري - ${SAMPLE}`,
      items: [
        { sku: "TKL-DRIP-50", l: line(1, 450000) },
        { sku: "TKL-PIPE-HDPE", l: line(800, 350) },
        { sku: "TKL-PUMP-15", l: line(2, 30000) },
      ],
    },
    {
      number: "SO-2026-00002",
      customer: "CUS-00001",
      quotation: "QUO-2026-00003",
      status: "CONFIRMED" as const,
      issueDate: daysAgo(20),
      notes: `أمر بيع - وحدة تحلية - ${SAMPLE}`,
      items: [
        { sku: "TKL-RO-50", l: line(1, 1200000) },
        { sku: "TKL-FILT-SAND", l: line(2, 60000) },
        { sku: "TKL-CHEM-ANTI", l: line(50, 500) },
      ],
    },
    {
      number: "SO-2026-00003",
      customer: "CUS-00004",
      quotation: null,
      status: "DRAFT" as const,
      issueDate: daysAgo(2),
      notes: `طلب مبدئي - قطع غيار - ${SAMPLE}`,
      items: [{ sku: "TKL-MEMB-4040", l: line(6, 8000) }],
    },
  ];

  for (const o of orderDefs) {
    const t = totals(o.items.map((i) => i.l));
    const existing = await prisma.salesOrder.findUnique({ where: { orderNumber: o.number } });
    if (existing) continue;
    const quotation = o.quotation
      ? await prisma.salesQuotation.findUnique({ where: { quotationNumber: o.quotation } })
      : null;
    await prisma.salesOrder.create({
      data: {
        orderNumber: o.number,
        customerId: customers[o.customer],
        quotationId: quotation?.id ?? null,
        status: o.status,
        issueDate: o.issueDate,
        subtotal: t.subtotal,
        tax: t.tax,
        total: t.total,
        notes: o.notes,
        items: {
          create: o.items.map((i) => ({
            productId: products[i.sku],
            quantity: i.l.quantity,
            unitPrice: i.l.unitPrice,
            discount: i.l.discount,
            taxRate: i.l.taxRate,
            taxAmount: i.l.taxAmount,
            total: i.l.total,
          })),
        },
      },
    });
  }

  // ---------------------------------------------------------------- invoices
  const invoiceDefs = [
    { number: "INV-2026-00001", customer: "CUS-00003", order: "SO-2026-00001", status: "PAID" as const, issueDate: daysAgo(28), dueIn: 30, paidRatio: 1, items: [{ sku: "TKL-DRIP-50", l: line(1, 450000) }, { sku: "TKL-PUMP-15", l: line(2, 30000) }] },
    { number: "INV-2026-00002", customer: "CUS-00001", order: "SO-2026-00002", status: "PARTIALLY_PAID" as const, issueDate: daysAgo(18), dueIn: 30, paidRatio: 0.4, items: [{ sku: "TKL-RO-50", l: line(1, 1200000) }] },
    { number: "INV-2026-00003", customer: "CUS-00002", order: null, status: "ISSUED" as const, issueDate: daysAgo(46), dueIn: 30, paidRatio: 0, items: [{ sku: "TKL-CTRL-PLC", l: line(1, 90000) }, { sku: "TKL-SPARE-KIT", l: line(1, 25000) }] },
    { number: "INV-2026-00004", customer: "CUS-00004", order: null, status: "ISSUED" as const, issueDate: daysAgo(12), dueIn: 30, paidRatio: 0, items: [{ sku: "TKL-MEMB-4040", l: line(8, 8000) }] },
    { number: "INV-2026-00005", customer: "CUS-00003", order: null, status: "ISSUED" as const, issueDate: daysAgo(0, 9), dueIn: 15, paidRatio: 0, items: [{ sku: "TKL-CHEM-CHLOR", l: line(100, 180) }, { sku: "TKL-VALVE-2", l: line(10, 1500) }] },
    { number: "INV-2026-00006", customer: "CUS-00002", order: null, status: "PAID" as const, issueDate: daysAgo(58), dueIn: 30, paidRatio: 1, items: [{ sku: "TKL-SVC-AMC", l: line(1, 300000) }] },
    { number: "INV-2026-00007", customer: "CUS-00001", order: null, status: "PAID" as const, issueDate: daysAgo(95), dueIn: 30, paidRatio: 1, items: [{ sku: "TKL-FILT-CARBON", l: line(3, 50000) }] },
    { number: "INV-2026-00008", customer: "CUS-00003", order: null, status: "PAID" as const, issueDate: daysAgo(140), dueIn: 30, paidRatio: 1, items: [{ sku: "TKL-PIPE-HDPE", l: line(600, 350) }] },
  ];

  for (const inv of invoiceDefs) {
    const existing = await prisma.salesInvoice.findUnique({ where: { invoiceNumber: inv.number } });
    if (existing) continue;
    const t = totals(inv.items.map((i) => i.l));
    const order = inv.order ? await prisma.salesOrder.findUnique({ where: { orderNumber: inv.order } }) : null;
    const issueDate = inv.issueDate;
    const dueDate = new Date(issueDate.getTime() + inv.dueIn * 86400000);
    const paidAmount = +(t.total * inv.paidRatio).toFixed(2);
    await prisma.salesInvoice.create({
      data: {
        invoiceNumber: inv.number,
        customerId: customers[inv.customer],
        orderId: order?.id ?? null,
        status: inv.status,
        issueDate,
        dueDate,
        subtotal: t.subtotal,
        discount: t.discount,
        tax: t.tax,
        total: t.total,
        paidAmount,
        notes: `فاتورة عرض توضيحي - ${SAMPLE}`,
        items: {
          create: inv.items.map((i) => ({
            productId: products[i.sku],
            quantity: i.l.quantity,
            unitPrice: i.l.unitPrice,
            discount: i.l.discount,
            taxRate: i.l.taxRate,
            taxAmount: i.l.taxAmount,
            total: i.l.total,
          })),
        },
      },
    });
  }

  // ---------------------------------------------------------------- customer payments
  const paidInvoices = await prisma.salesInvoice.findMany({
    where: { invoiceNumber: { in: ["INV-2026-00001", "INV-2026-00002", "INV-2026-00006", "INV-2026-00007", "INV-2026-00008"] } },
  });
  let paySeq = 1;
  for (const inv of paidInvoices) {
    const number = `PAY-2026-${String(paySeq++).padStart(5, "0")}`;
    const exists = await prisma.customerPayment.findUnique({ where: { paymentNumber: number } });
    if (exists) continue;
    await prisma.customerPayment.create({
      data: {
        paymentNumber: number,
        customerId: inv.customerId,
        invoiceId: inv.id,
        amount: inv.paidAmount,
        method: paySeq % 2 === 0 ? "BANK" : "CHEQUE",
        date: new Date(inv.issueDate.getTime() + 5 * 86400000),
        reference: `TRX-DEMO-${1000 + paySeq}`,
        notes: `تحصيل عرض توضيحي - ${SAMPLE}`,
      },
    });
  }

  // ---------------------------------------------------------------- purchasing
  const poDefs = [
    {
      number: "PO-2026-00001",
      supplier: "SUP-00001",
      status: "RECEIVED" as const,
      issueDate: daysAgo(26),
      expectedDate: daysAgo(16),
      items: [{ sku: "TKL-MEMB-4040", qty: 20, cost: 5000 }, { sku: "TKL-FILT-SAND", qty: 2, cost: 40000 }],
      receive: true,
    },
    {
      number: "PO-2026-00002",
      supplier: "SUP-00002",
      status: "PARTIALLY_RECEIVED" as const,
      issueDate: daysAgo(11),
      expectedDate: daysAgo(-4),
      items: [{ sku: "TKL-PUMP-15", qty: 6, cost: 20000 }],
      receive: true,
    },
    {
      number: "PO-2026-00003",
      supplier: "SUP-00003",
      status: "SENT" as const,
      issueDate: daysAgo(5),
      expectedDate: daysAgo(-10),
      items: [{ sku: "TKL-CHEM-ANTI", qty: 100, cost: 300 }, { sku: "TKL-CHEM-CHLOR", qty: 200, cost: 100 }],
      receive: false,
    },
  ];

  const receipts: Record<string, string> = {};
  for (const po of poDefs) {
    const existing = await prisma.purchaseOrder.findUnique({ where: { poNumber: po.number } });
    if (existing) {
      const r = await prisma.goodsReceipt.findFirst({ where: { poId: existing.id } });
      if (r) receipts[po.number] = r.id;
      continue;
    }
    const lines = po.items.map((i) => line(i.qty, i.cost));
    const t = totals(lines);
    const created = await prisma.purchaseOrder.create({
      data: {
        poNumber: po.number,
        supplierId: suppliers[po.supplier],
        status: po.status,
        issueDate: po.issueDate,
        expectedDate: po.expectedDate,
        subtotal: t.subtotal,
        tax: t.tax,
        total: t.total,
        notes: `أمر شراء عرض توضيحي - ${SAMPLE}`,
        items: {
          create: po.items.map((i, idx) => ({
            productId: products[i.sku],
            quantity: i.qty,
            unitPrice: i.cost,
            discount: 0,
            taxRate: lines[idx].taxRate,
            taxAmount: lines[idx].taxAmount,
            total: lines[idx].total,
          })),
        },
      },
    });
    if (po.receive) {
      const receiptNumber = `GR-2026-${po.number.slice(-5)}`;
      const rec = await prisma.goodsReceipt.create({
        data: {
          receiptNumber,
          poId: created.id,
          supplierId: suppliers[po.supplier],
          warehouseId: warehouse.id,
          receiveDate: po.expectedDate ?? daysAgo(10),
          notes: `استلام عرض توضيحي - ${SAMPLE}`,
          items: {
            create: po.items.map((i) => ({ productId: products[i.sku], quantity: i.qty, unitCost: i.cost })),
          },
        },
      });
      receipts[po.number] = rec.id;
    }
  }

  const piDefs = [
    { number: "PINV-2026-00001", supplier: "SUP-00001", po: "PO-2026-00001", status: "ISSUED" as const, issueDate: daysAgo(15), dueIn: 30, paidRatio: 0, items: [{ sku: "TKL-MEMB-4040", qty: 20, cost: 5000 }] },
    { number: "PINV-2026-00002", supplier: "SUP-00002", po: "PO-2026-00002", status: "PARTIALLY_PAID" as const, issueDate: daysAgo(8), dueIn: 30, paidRatio: 0.5, items: [{ sku: "TKL-PUMP-15", qty: 4, cost: 20000 }] },
  ];
  for (const pi of piDefs) {
    const existing = await prisma.purchaseInvoice.findUnique({ where: { invoiceNumber: pi.number } });
    if (existing) continue;
    const lines = pi.items.map((i) => line(i.qty, i.cost));
    const t = totals(lines);
    const po = await prisma.purchaseOrder.findUnique({ where: { poNumber: pi.po } });
    await prisma.purchaseInvoice.create({
      data: {
        invoiceNumber: pi.number,
        supplierId: suppliers[pi.supplier],
        poId: po?.id ?? null,
        receiptId: receipts[pi.po] ?? null,
        status: pi.status,
        issueDate: pi.issueDate,
        dueDate: new Date(pi.issueDate.getTime() + pi.dueIn * 86400000),
        subtotal: t.subtotal,
        discount: t.discount,
        tax: t.tax,
        total: t.total,
        paidAmount: +(t.total * pi.paidRatio).toFixed(2),
        notes: `فاتورة مشتريات عرض توضيحي - ${SAMPLE}`,
        items: {
          create: pi.items.map((i, idx) => ({
            productId: products[i.sku],
            quantity: i.qty,
            unitPrice: i.cost,
            discount: 0,
            taxRate: lines[idx].taxRate,
            taxAmount: lines[idx].taxAmount,
            total: lines[idx].total,
          })),
        },
      },
    });
  }

  // ---------------------------------------------------------------- stock
  const movementCount = await prisma.stockMovement.count();
  for (const p of productDefs) {
    if (p.trackStock === false) continue;
    await prisma.stockLevel.upsert({
      where: { productId_warehouseId: { productId: products[p.sku], warehouseId: warehouse.id } },
      update: { quantity: p.qty },
      create: { productId: products[p.sku], warehouseId: warehouse.id, quantity: p.qty },
    });
    if (movementCount === 0 && p.qty > 0) {
      await prisma.stockMovement.create({
        data: {
          productId: products[p.sku],
          warehouseId: warehouse.id,
          type: "IN",
          quantity: p.qty,
          referenceType: "OPENING",
          note: `رصيد افتتاحي عرض توضيحي - ${SAMPLE}`,
          createdAt: daysAgo(60),
        },
      });
    }
  }

  // ---------------------------------------------------------------- expenses
  const cash = await prisma.account.findUnique({ where: { code: "1110" } });
  const bank = await prisma.account.findUnique({ where: { code: "1120" } });
  const adminExp = await prisma.account.findUnique({ where: { code: "6400" } });
  const shippingExp = await prisma.account.findUnique({ where: { code: "6300" } });
  if (cash && bank && adminExp && shippingExp) {
    const expenseDefs = [
      { number: "EXP-2026-00001", category: "مصاريف موقع - محطة معالجة (عينة)", accountId: adminExp.id, paidFrom: cash.id, amount: 25000, date: daysAgo(14), note: `مصاريف تشغيل موقع - ${SAMPLE}` },
      { number: "EXP-2026-00002", category: "نقل وتركيب - مشروع ري (عينة)", accountId: shippingExp.id, paidFrom: bank.id, amount: 40000, date: daysAgo(9), note: `نقل معدات - ${SAMPLE}` },
      { number: "EXP-2026-00003", category: "معايرة وتحاليل معملية (عينة)", accountId: adminExp.id, paidFrom: cash.id, amount: 12000, date: daysAgo(3), note: `تحاليل مياه - ${SAMPLE}` },
    ];
    for (const e of expenseDefs) {
      const exists = await prisma.expense.findUnique({ where: { expenseNumber: e.number } });
      if (exists) continue;
      await prisma.expense.create({
        data: {
          expenseNumber: e.number,
          category: e.category,
          accountId: e.accountId,
          paidFromAccountId: e.paidFrom,
          amount: e.amount,
          date: e.date,
          note: e.note,
        },
      });
    }
    await prisma.account.update({ where: { id: cash.id }, data: { balance: 250000 } });
    await prisma.account.update({ where: { id: bank.id }, data: { balance: 750000 } });
  }

  // ---------------------------------------------------------------- balances
  for (const code of Object.keys(customers)) {
    const agg = await prisma.salesInvoice.aggregate({
      where: { customerId: customers[code], status: { in: ["ISSUED", "PARTIALLY_PAID"] } },
      _sum: { total: true, paidAmount: true },
    });
    const balance = Number(agg._sum.total ?? 0) - Number(agg._sum.paidAmount ?? 0);
    await prisma.customer.update({ where: { id: customers[code] }, data: { balance } });
  }
  for (const code of Object.keys(suppliers)) {
    const agg = await prisma.purchaseInvoice.aggregate({
      where: { supplierId: suppliers[code], status: { in: ["ISSUED", "PARTIALLY_PAID"] } },
      _sum: { total: true, paidAmount: true },
    });
    const balance = Number(agg._sum.total ?? 0) - Number(agg._sum.paidAmount ?? 0);
    await prisma.supplier.update({ where: { id: suppliers[code] }, data: { balance } });
  }

  // ---------------------------------------------------------------- sequences
  const year = new Date().getFullYear();
  const seqs = [
    { type: "QUO", prefix: "QUO" },
    { type: "SO", prefix: "SO" },
    { type: "INV", prefix: "INV" },
    { type: "PAY", prefix: "PAY" },
    { type: "PO", prefix: "PO" },
    { type: "GR", prefix: "GR" },
    { type: "PINV", prefix: "PINV" },
    { type: "EXP", prefix: "EXP" },
  ];
  for (const s of seqs) {
    await prisma.documentSequence.upsert({
      where: { type_year: { type: s.type, year } },
      update: { nextNumber: { set: 200 } },
      create: { type: s.type, prefix: s.prefix, year, nextNumber: 200, padding: 5 },
    });
  }

  const counts = {
    products: await prisma.product.count(),
    customers: await prisma.customer.count(),
    quotations: await prisma.salesQuotation.count(),
    orders: await prisma.salesOrder.count(),
    invoices: await prisma.salesInvoice.count(),
    purchaseOrders: await prisma.purchaseOrder.count(),
  };
  console.log("[tikal] demo seed done", counts);
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("[tikal] demo seed failed", e);
    await prisma.$disconnect();
    process.exit(1);
  });
