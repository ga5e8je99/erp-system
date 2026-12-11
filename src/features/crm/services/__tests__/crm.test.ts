import { describe, it, expect, beforeAll, afterAll } from "vitest";
import { db } from "@/lib/db";
import {
  CrmActivityType,
  CrmLeadSource,
  CrmLeadStatus,
  CrmOpportunityStage,
  Prisma,
  SalesQuotationStatus,
} from "@prisma/client";
import {
  clampProbability,
  computePipelineSummary,
  customerIdentityFromLead,
  defaultProbabilityForStage,
  weightedValue,
} from "../pipeline";
import {
  convertLeadTransaction,
  moveOpportunityStageTransaction,
} from "../crm-service";
import {
  convertQuotationToOrderTransaction,
  generateCustomerCode,
} from "@/features/sales/services/sales-service";

describe("CRM pipeline calculations", () => {
  it("weights a deal by its win probability in minor units", () => {
    expect(weightedValue(10000, 30)).toBe(3000);
    expect(weightedValue(1000, 15)).toBe(150);
    // 333.33 at 33% -> 110.00 (rounded, not drifted)
    expect(weightedValue(333.33, 33)).toBe(110);
  });

  it("clamps probabilities into whole percentages", () => {
    expect(clampProbability(-5)).toBe(0);
    expect(clampProbability(140)).toBe(100);
    expect(clampProbability(42.6)).toBe(43);
    expect(clampProbability(null)).toBe(0);
  });

  it("suggests a probability per stage", () => {
    expect(defaultProbabilityForStage(CrmOpportunityStage.QUALIFICATION)).toBe(10);
    expect(defaultProbabilityForStage(CrmOpportunityStage.NEGOTIATION)).toBe(60);
    expect(defaultProbabilityForStage(CrmOpportunityStage.WON)).toBe(100);
    expect(defaultProbabilityForStage(CrmOpportunityStage.LOST)).toBe(0);
  });

  it("summarises the pipeline: open deals weighted, closed deals reported apart", () => {
    const summary = computePipelineSummary([
      { stage: CrmOpportunityStage.QUALIFICATION, value: 10000, probability: 10 },
      { stage: CrmOpportunityStage.NEGOTIATION, value: 50000, probability: 60 },
      { stage: CrmOpportunityStage.WON, value: 20000, probability: 100 },
      { stage: CrmOpportunityStage.LOST, value: 5000, probability: 0 },
    ]);

    expect(summary.openCount).toBe(2);
    expect(summary.openValue).toBe(60000);
    // 10% of 10000 + 60% of 50000 = 1000 + 30000
    expect(summary.weightedTotal).toBe(31000);
    expect(summary.wonCount).toBe(1);
    expect(summary.wonValue).toBe(20000);
    expect(summary.lostCount).toBe(1);
    expect(summary.lostValue).toBe(5000);
    expect(summary.winRate).toBe(50);

    const wonBucket = summary.byStage.find(
      (bucket) => bucket.stage === CrmOpportunityStage.WON
    );
    expect(wonBucket?.count).toBe(1);
    expect(wonBucket?.total).toBe(20000);
  });

  it("keeps a closed deal out of the weighted total", () => {
    const summary = computePipelineSummary([
      { stage: CrmOpportunityStage.WON, value: 80000, probability: 100 },
    ]);

    expect(summary.openCount).toBe(0);
    expect(summary.weightedTotal).toBe(0);
    expect(summary.wonValue).toBe(80000);
  });

  it("reports an empty pipeline without a win rate", () => {
    const summary = computePipelineSummary([]);

    expect(summary.openCount).toBe(0);
    expect(summary.weightedTotal).toBe(0);
    expect(summary.winRate).toBeNull();
    expect(summary.byStage).toHaveLength(5);
    expect(summary.byStage.every((bucket) => bucket.count === 0)).toBe(true);
  });

  it("names the customer after the company, falling back to the person", () => {
    expect(
      customerIdentityFromLead({ name: "سارة", company: "شركة النخبة" })
    ).toEqual({ name: "شركة النخبة", email: null, phone: null });

    expect(customerIdentityFromLead({ name: "سارة", company: "   " })).toEqual({
      name: "سارة",
      email: null,
      phone: null,
    });

    expect(
      customerIdentityFromLead({
        name: "سارة",
        company: null,
        email: "sara@example.com",
        phone: "0555000000",
      })
    ).toEqual({
      name: "سارة",
      email: "sara@example.com",
      phone: "0555000000",
    });
  });
});

describe("CRM transactional services", () => {
  let userId: string;
  let leadId: string;
  let customerId: string;
  let opportunityId: string;
  let productId: string;
  let unitId: string;

  beforeAll(async () => {
    // Activity and owner columns are real user references, so the tests need a
    // real user rather than a placeholder id.
    const existingUser = await db.user.findFirst({ select: { id: true } });
    if (existingUser) {
      userId = existingUser.id;
    } else {
      const role = await db.role.create({
        data: { name: `CRM Test Role ${Date.now()}` },
      });
      const user = await db.user.create({
        data: {
          name: "CRM Test User",
          email: `crm-test-${Date.now()}@example.com`,
          passwordHash: "x",
          roleId: role.id,
        },
      });
      userId = user.id;
    }

    let unit = await db.unit.findFirst();
    if (!unit) {
      unit = await db.unit.create({ data: { name: "قطعة", symbol: "قطعة" } });
    }
    unitId = unit.id;

    const product = await db.product.create({
      data: {
        name: "صنف تجارب CRM",
        sku: `SKU-CRM-${Date.now()}`,
        unitId,
        costPrice: 100,
        salePrice: 200,
        taxRate: 14,
        trackStock: false,
      },
    });
    productId = product.id;

    const lead = await db.crmLead.create({
      data: {
        name: "خالد العتيبي",
        company: "شركة الأفق للتقنية",
        email: "khaled@ufuq.example",
        phone: "0551234567",
        source: CrmLeadSource.REFERRAL,
        estimatedValue: new Prisma.Decimal(75000),
        ownerId: userId,
      },
    });
    leadId = lead.id;
  });

  afterAll(async () => {
    if (leadId) {
      const opportunities = await db.crmOpportunity.findMany({
        where: { leadId },
        select: { id: true, customerId: true },
      });
      const opportunityIds = opportunities.map((row) => row.id);
      const customerIds = opportunities.map((row) => row.customerId);

      const quotations = await db.salesQuotation.findMany({
        where: { opportunityId: { in: opportunityIds } },
        select: { id: true },
      });
      const quotationIds = quotations.map((row) => row.id);

      const orders = await db.salesOrder.findMany({
        where: { quotationId: { in: quotationIds } },
        select: { id: true },
      });
      const orderIds = orders.map((row) => row.id);

      await db.salesOrderItem.deleteMany({ where: { orderId: { in: orderIds } } });
      await db.salesOrder.deleteMany({ where: { id: { in: orderIds } } });
      await db.salesQuotationItem.deleteMany({
        where: { quotationId: { in: quotationIds } },
      });
      await db.salesQuotation.deleteMany({ where: { id: { in: quotationIds } } });
      await db.crmActivity.deleteMany({
        where: { opportunityId: { in: opportunityIds } },
      });
      await db.crmOpportunity.deleteMany({ where: { id: { in: opportunityIds } } });
      await db.crmContact.deleteMany({
        where: { customerId: { in: customerIds } },
      });
      await db.crmLead.deleteMany({ where: { id: leadId } });
      await db.customer.deleteMany({ where: { id: { in: customerIds } } });
    }

    if (productId) {
      await db.product.deleteMany({ where: { id: productId } });
    }
  });

  it("converts a lead into a customer, a contact and an opportunity in one step", async () => {
    const result = await convertLeadTransaction({
      leadId,
      userId,
    });

    customerId = result.customerId;
    opportunityId = result.opportunityId;

    expect(result.customerCode).toMatch(/^CUST-\d{4}$/);

    const customer = await db.customer.findUnique({
      where: { id: result.customerId },
    });
    // The customer is the company, because the lead named one.
    expect(customer?.name).toBe("شركة الأفق للتقنية");
    expect(customer?.email).toBe("khaled@ufuq.example");
    expect(Number(customer?.balance)).toBe(0);

    const contact = await db.crmContact.findUnique({
      where: { id: result.contactId },
    });
    expect(contact?.name).toBe("خالد العتيبي");
    expect(contact?.isPrimary).toBe(true);

    const opportunity = await db.crmOpportunity.findUnique({
      where: { id: result.opportunityId },
    });
    expect(opportunity?.customerId).toBe(result.customerId);
    expect(opportunity?.contactId).toBe(result.contactId);
    expect(opportunity?.leadId).toBe(leadId);
    expect(Number(opportunity?.value)).toBe(75000);
    expect(opportunity?.stage).toBe(CrmOpportunityStage.QUALIFICATION);
    expect(opportunity?.probability).toBe(10);

    const lead = await db.crmLead.findUnique({ where: { id: leadId } });
    expect(lead?.status).toBe(CrmLeadStatus.CONVERTED);
    expect(lead?.convertedCustomerId).toBe(result.customerId);
    expect(lead?.convertedAt).not.toBeNull();

    // The conversion is written onto the deal's timeline.
    const activities = await db.crmActivity.findMany({
      where: { opportunityId: result.opportunityId },
    });
    expect(activities.map((activity) => activity.type)).toContain(
      CrmActivityType.CONVERSION
    );
  });

  it("refuses to convert the same lead twice", async () => {
    await expect(
      convertLeadTransaction({ leadId, userId })
    ).rejects.toThrow(/LEAD_ALREADY_CONVERTED/);
  });

  it("carries the quotation into a real sales order, then refuses a second conversion", async () => {
    const quotationNumber = `QUO-CRM-${Date.now()}`;
    const quotation = await db.salesQuotation.create({
      data: {
        quotationNumber,
        customerId,
        opportunityId,
        issueDate: new Date(),
        expiryDate: new Date(Date.now() + 15 * 24 * 60 * 60 * 1000),
        subtotal: new Prisma.Decimal(400),
        tax: new Prisma.Decimal(56),
        total: new Prisma.Decimal(456),
        items: {
          create: [
            {
              productId,
              quantity: new Prisma.Decimal(2),
              unitPrice: new Prisma.Decimal(200),
              discount: new Prisma.Decimal(0),
              taxRate: new Prisma.Decimal(14),
              taxAmount: new Prisma.Decimal(56),
              total: new Prisma.Decimal(456),
            },
          ],
        },
      },
    });

    const { order } = await convertQuotationToOrderTransaction(quotation.id);

    // A real SalesOrder, numbered by the sales document sequence.
    expect(order.orderNumber).toMatch(/^SO-\d{4}-\d{5}$/);
    expect(order.customerId).toBe(customerId);
    expect(order.quotationId).toBe(quotation.id);
    expect(Number(order.subtotal)).toBe(400);
    expect(Number(order.tax)).toBe(56);
    expect(Number(order.total)).toBe(456);

    const orderItems = await db.salesOrderItem.findMany({
      where: { orderId: order.id },
    });
    expect(orderItems).toHaveLength(1);
    expect(orderItems[0].productId).toBe(productId);
    expect(Number(orderItems[0].total)).toBe(456);

    const reloaded = await db.salesQuotation.findUnique({
      where: { id: quotation.id },
    });
    expect(reloaded?.status).toBe(SalesQuotationStatus.ACCEPTED);

    await expect(
      convertQuotationToOrderTransaction(quotation.id)
    ).rejects.toThrow(/QUOTATION_ALREADY_CONVERTED/);
  });

  it("moves a deal through stages, stamping the close and logging the move", async () => {
    const { opportunity, previousStage } = await moveOpportunityStageTransaction({
      opportunityId,
      stage: CrmOpportunityStage.NEGOTIATION,
      userId,
    });

    expect(previousStage).toBe(CrmOpportunityStage.QUALIFICATION);
    expect(opportunity.stage).toBe(CrmOpportunityStage.NEGOTIATION);
    // The stage's suggested probability applies unless one is given.
    expect(opportunity.probability).toBe(60);
    expect(opportunity.closedAt).toBeNull();

    const won = await moveOpportunityStageTransaction({
      opportunityId,
      stage: CrmOpportunityStage.WON,
      userId,
    });
    expect(won.opportunity.stage).toBe(CrmOpportunityStage.WON);
    expect(won.opportunity.probability).toBe(100);
    expect(won.opportunity.closedAt).not.toBeNull();

    const stageChanges = await db.crmActivity.findMany({
      where: { opportunityId, type: CrmActivityType.STAGE_CHANGE },
      orderBy: { createdAt: "asc" },
    });
    expect(stageChanges).toHaveLength(2);
    expect(stageChanges[0].subject).toBe("QUALIFICATION → NEGOTIATION");
    expect(stageChanges[1].subject).toBe("NEGOTIATION → WON");

    await expect(
      moveOpportunityStageTransaction({
        opportunityId,
        stage: CrmOpportunityStage.WON,
        userId,
      })
    ).rejects.toThrow(/STAGE_UNCHANGED/);
  });

  it("allocates customer codes from the same sequence sales uses", async () => {
    const code = await generateCustomerCode(db);
    expect(code).toMatch(/^CUST-\d{4}$/);
  });
});
