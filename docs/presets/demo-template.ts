/**
 * Empty demo dataset skeleton for a new client instance.
 *
 * Copy this file over src/branding/demo-dataset.ts and fill it with the
 * client's real catalogue and staff. Keep the shapes: prisma/seed.ts reads
 * exactly these fields.
 *
 * Department codes seeded by prisma/seed-prod.ts: MGMT, FIN, SALES, LOG
 * Position codes seeded by prisma/seed-prod.ts: GM, FM, ACC, SM, REP, WH_MGR, WH_KPR, LOG_SUP
 */
import type { DemoDataset } from "../../src/branding/demo-dataset";

export const demoDataset: DemoDataset = {
  // 3-5 categories that match how the client groups their stock.
  categories: [
    { name: "Category one", description: "What belongs here" },
  ],

  // 10-30 products. `category` must match a name above.
  products: [
    { sku: "SKU-001", name: "Product name", category: "Category one", cost: 100, price: 150, stock: 50 },
  ],

  // Customers that look like the client's real customer base.
  customers: [
    {
      code: "CUST-001",
      name: "Customer name",
      phone: "+20 10 0000 0000",
      email: "customer@example.com",
      address: "Area, City",
      creditLimit: 50000,
      balance: 0,
    },
  ],

  suppliers: [
    {
      code: "SUPP-001",
      name: "Supplier name",
      phone: "+20 2 0000 0000",
      email: "supplier@example.com",
      address: "Area, City",
      balance: 0,
    },
  ],

  // Employees appear on payslips and payroll runs.
  employees: [
    {
      code: "EMP-001",
      name: "Employee name",
      nationalId: "00000000000000",
      emailLocal: "employee",
      phone: "+20 10 0000 0000",
      hireDate: "2024-01-01",
      department: "FIN",
      position: "ACC",
      salary: 12000,
    },
  ],
};
