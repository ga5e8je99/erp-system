import { PrismaClient, EmployeeStatus } from "@prisma/client";
import { seedProductionEssentials } from "./seed-prod";
import { brand } from "../src/branding/brand.config";
import { demoDataset } from "../src/branding/demo-dataset";

const prisma = new PrismaClient();

/**
 * Demo seed.
 *
 * System essentials (roles, permissions, admin, chart of accounts, sequences,
 * company profile, branches) come from seed-prod.ts.
 *
 * The demo catalogue, customers, suppliers and employees come from
 * src/branding/demo-dataset.ts, so a new client instance only has to replace
 * that one file to get a demo that looks like their own business.
 *
 * Skip demo data with SEED_DEMO_DATA=false.
 */
async function main() {
  await seedProductionEssentials();

  const seedDemo =
    process.env.SEED_DEMO_DATA === "true" ||
    (process.env.SEED_DEMO_DATA !== "false" && brand.demo.seedByDefault);

  if (!seedDemo) {
    console.log(
      "ℹ️  Demo data disabled (SEED_DEMO_DATA). System essentials only."
    );
    return;
  }

  console.log("🌱 Seeding demo catalogue and transactions...");

  const defaultBranch =
    brand.company.branches.find((branch) => branch.isDefault) ??
    brand.company.branches[0];

  const warehouse = await prisma.warehouse.findUnique({
    where: { code: defaultBranch.code },
  });

  if (!warehouse) {
    throw new Error(`Default warehouse ${defaultBranch.code} not found`);
  }

  // ----------------------------------------------------
  // Categories & Products
  // ----------------------------------------------------
  const catIds: Record<string, string> = {};
  for (const cat of demoDataset.categories) {
    let catRecord = await prisma.category.findFirst({ where: { name: cat.name } });
    if (!catRecord) {
      catRecord = await prisma.category.create({ data: cat });
    }
    catIds[cat.name] = catRecord.id;
  }

  const defaultUnit = await prisma.unit.findFirst();
  const unitId = defaultUnit?.id || "";

  for (const item of demoDataset.products) {
    const product = await prisma.product.upsert({
      where: { sku: item.sku },
      update: {},
      create: {
        sku: item.sku,
        name: item.name,
        categoryId: catIds[item.category],
        unitId,
        costPrice: item.cost,
        salePrice: item.price,
        taxRate: brand.locale.defaultTaxRate,
        reorderLevel: 15,
        isActive: true,
        trackStock: true,
      },
    });

    await prisma.stockLevel.upsert({
      where: {
        productId_warehouseId: {
          productId: product.id,
          warehouseId: warehouse.id,
        },
      },
      update: {},
      create: {
        productId: product.id,
        warehouseId: warehouse.id,
        quantity: item.stock,
      },
    });
  }

  // ----------------------------------------------------
  // Customers
  // ----------------------------------------------------
  for (const c of demoDataset.customers) {
    await prisma.customer.upsert({
      where: { code: c.code },
      update: {},
      create: c,
    });
  }

  // ----------------------------------------------------
  // Suppliers
  // ----------------------------------------------------
  for (const s of demoDataset.suppliers) {
    await prisma.supplier.upsert({
      where: { code: s.code },
      update: {},
      create: s,
    });
  }

  // ----------------------------------------------------
  // Employees
  // ----------------------------------------------------
  const depts = await prisma.department.findMany();
  const deptMap = Object.fromEntries(depts.map((d) => [d.code, d.id]));

  const positions = await prisma.position.findMany();
  const posMap = Object.fromEntries(positions.map((p) => [p.code, p.id]));

  for (const emp of demoDataset.employees) {
    if (!deptMap[emp.department] || !posMap[emp.position]) continue;

    await prisma.employee.upsert({
      where: { code: emp.code },
      update: {},
      create: {
        code: emp.code,
        fullName: emp.name,
        nationalId: emp.nationalId,
        phone: emp.phone,
        email: `${emp.emailLocal}@${brand.demo.emailDomain}`,
        hireDate: new Date(emp.hireDate),
        departmentId: deptMap[emp.department],
        positionId: posMap[emp.position],
        baseSalary: emp.salary,
        status: EmployeeStatus.ACTIVE,
      },
    });
  }

  console.log("✅ Demo data seeded successfully!");
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error("❌ Seed failed with error:", e);
    await prisma.$disconnect();
    process.exit(1);
  });
