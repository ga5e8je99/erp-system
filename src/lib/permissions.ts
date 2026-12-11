/**
 * The single source of truth for permission keys.
 *
 * `prisma/seed-prod.ts` seeds the Permission table from this list, and
 * `PermissionKey` is derived from it, so a key that does not exist here cannot
 * be referenced from code: it is a compile error rather than a gate that
 * silently denies everyone.
 */

export interface PermissionDefinition {
  key: string;
  module: string;
  description: string;
}

export const PERMISSIONS = [
  // system
  { key: "*", module: "system", description: "Full superuser access to all system functions and resources" },
  // auth
  { key: "auth.user.manage", module: "auth", description: "Manage users and accounts" },
  { key: "auth.role.manage", module: "auth", description: "Manage roles and permissions" },
  { key: "auth.audit.view", module: "auth", description: "View audit logs" },
  // settings
  { key: "company.settings.manage", module: "settings", description: "Manage company settings and configuration" },
  // inventory
  { key: "inventory.category.manage", module: "inventory", description: "Manage product categories" },
  { key: "inventory.unit.manage", module: "inventory", description: "Manage measurement units" },
  { key: "inventory.product.view", module: "inventory", description: "View products and catalog" },
  { key: "inventory.product.create", module: "inventory", description: "Create new products" },
  { key: "inventory.product.edit", module: "inventory", description: "Update existing products" },
  { key: "inventory.product.delete", module: "inventory", description: "Delete products" },
  { key: "inventory.warehouse.manage", module: "inventory", description: "Manage warehouses and locations" },
  { key: "inventory.stock.adjust", module: "inventory", description: "Perform stock adjustments" },
  { key: "inventory.stock.transfer", module: "inventory", description: "Transfer stock between warehouses" },
  // crm
  { key: "crm.lead.view", module: "crm", description: "View leads and the sales pipeline" },
  { key: "crm.lead.manage", module: "crm", description: "Create, edit, qualify and convert leads" },
  { key: "crm.opportunity.view", module: "crm", description: "View opportunities and their activity" },
  { key: "crm.opportunity.manage", module: "crm", description: "Create and edit opportunities, move stages, log activity" },
  // sales
  { key: "sales.customer.view", module: "sales", description: "View customer profiles and list" },
  { key: "sales.customer.manage", module: "sales", description: "Create and edit customer records" },
  { key: "sales.quotation.view", module: "sales", description: "View sales quotations" },
  { key: "sales.quotation.manage", module: "sales", description: "Create and update quotations" },
  { key: "sales.order.view", module: "sales", description: "View sales orders" },
  { key: "sales.order.manage", module: "sales", description: "Create and confirm sales orders" },
  { key: "sales.invoice.view", module: "sales", description: "View sales invoices" },
  { key: "sales.invoice.create", module: "sales", description: "Create sales invoices" },
  { key: "sales.invoice.post", module: "sales", description: "Post and finalize sales invoices" },
  { key: "sales.payment.create", module: "sales", description: "Record customer payments" },
  { key: "sales.return.manage", module: "sales", description: "Process sales returns" },
  // purchasing
  { key: "purchasing.supplier.view", module: "purchasing", description: "View supplier profiles" },
  { key: "purchasing.supplier.manage", module: "purchasing", description: "Create and edit suppliers" },
  { key: "purchasing.order.view", module: "purchasing", description: "View purchase orders" },
  { key: "purchasing.order.manage", module: "purchasing", description: "Create and manage purchase orders" },
  { key: "purchasing.receipt.view", module: "purchasing", description: "View goods receipts" },
  { key: "purchasing.receipt.create", module: "purchasing", description: "Record goods receipts" },
  { key: "purchasing.invoice.view", module: "purchasing", description: "View purchase invoices" },
  { key: "purchasing.invoice.create", module: "purchasing", description: "Create purchase bills" },
  { key: "purchasing.invoice.post", module: "purchasing", description: "Post and finalize purchase invoices" },
  { key: "purchasing.payment.view", module: "purchasing", description: "View supplier payments" },
  { key: "purchasing.payment.create", module: "purchasing", description: "Record payments to suppliers" },
  { key: "purchasing.return.manage", module: "purchasing", description: "Process purchase returns" },
  // accounting
  { key: "accounting.account.view", module: "accounting", description: "View chart of accounts" },
  { key: "accounting.account.manage", module: "accounting", description: "Create and modify accounts" },
  { key: "accounting.journal.view", module: "accounting", description: "View journal entries" },
  { key: "accounting.journal.create", module: "accounting", description: "Create draft journal entries" },
  { key: "accounting.journal.post", module: "accounting", description: "Post journal entries to ledger" },
  { key: "accounting.period.manage", module: "accounting", description: "Manage fiscal periods" },
  { key: "accounting.expense.manage", module: "accounting", description: "Record and manage expenses" },
  // hr
  { key: "hr.department.manage", module: "hr", description: "Manage organizational departments" },
  { key: "hr.position.manage", module: "hr", description: "Manage employee job positions" },
  { key: "hr.employee.view", module: "hr", description: "View employee profiles" },
  { key: "hr.employee.manage", module: "hr", description: "Create, update and manage employees" },
  { key: "hr.attendance.manage", module: "hr", description: "Record employee attendance" },
  { key: "hr.leave.manage", module: "hr", description: "Process leave requests" },
  { key: "hr.payroll.manage", module: "hr", description: "Process and run monthly payroll" },
  { key: "hr.salary.view", module: "hr", description: "View sensitive employee salary details" },
  // reports
  { key: "reports.sales.view", module: "reports", description: "View sales analytics and reports" },
  { key: "reports.purchases.view", module: "reports", description: "View purchase analytics and reports" },
  { key: "reports.inventory.view", module: "reports", description: "View inventory valuation and movement reports" },
  { key: "reports.financial.view", module: "reports", description: "View income statements and balance sheets" },
] as const satisfies readonly PermissionDefinition[];

export type PermissionDefinitionItem = (typeof PERMISSIONS)[number];

/** Every valid permission key, derived from the seeded list. */
export type PermissionKey = PermissionDefinitionItem["key"];

/** The wildcard is the only key that bypasses specific checks. */
export const ADMIN_WILDCARD = "*" satisfies PermissionKey;

export const PERMISSION_KEYS: readonly PermissionKey[] = PERMISSIONS.map(
  (permission) => permission.key
);
