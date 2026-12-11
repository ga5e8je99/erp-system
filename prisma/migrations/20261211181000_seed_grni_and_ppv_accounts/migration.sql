-- Goods Received Not Invoiced (GRNI) and Purchase Price Variance (PPV).
-- Receipts credit GRNI instead of jumping straight into Inventory, and a matched
-- supplier invoice clears GRNI and books any price difference to PPV.
-- Idempotent: safe on databases that already seeded these accounts by code.

INSERT INTO "Account" ("id", "code", "name", "type", "parentId", "isPostable", "balance", "createdAt", "updatedAt")
VALUES (
  gen_random_uuid()::text,
  '2140',
  'بضاعة مستلمة غير مفوترة (GRNI)',
  'LIABILITY',
  (SELECT "id" FROM "Account" WHERE "code" = '2100' AND "deletedAt" IS NULL),
  true,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;

INSERT INTO "Account" ("id", "code", "name", "type", "parentId", "isPostable", "balance", "createdAt", "updatedAt")
VALUES (
  gen_random_uuid()::text,
  '5110',
  'فروقات أسعار الشراء (PPV)',
  'EXPENSE',
  (SELECT "id" FROM "Account" WHERE "code" = '5000' AND "deletedAt" IS NULL),
  true,
  0,
  CURRENT_TIMESTAMP,
  CURRENT_TIMESTAMP
)
ON CONFLICT ("code") DO NOTHING;

-- Wire the new accounts into company settings where they are not set yet.
UPDATE "CompanySettings"
SET "grniAccountId" = (SELECT "id" FROM "Account" WHERE "code" = '2140' AND "deletedAt" IS NULL)
WHERE "grniAccountId" IS NULL;

UPDATE "CompanySettings"
SET "ppvAccountId" = (SELECT "id" FROM "Account" WHERE "code" = '5110' AND "deletedAt" IS NULL)
WHERE "ppvAccountId" IS NULL;
