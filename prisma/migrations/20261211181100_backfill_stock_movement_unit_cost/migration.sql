-- Backfill the unit cost snapshot on historical stock movements.
-- Until now no cost was stored on the movement, so the best available estimate is the
-- product's current weighted average cost. Rows touched here are flagged
-- "costBackfilled" = true so reports can tell them apart from movements that
-- captured their own cost at creation time.
UPDATE "StockMovement" sm
SET "unitCost" = p."costPrice",
    "costBackfilled" = true
FROM "Product" p
WHERE sm."productId" = p."id"
  AND sm."costBackfilled" = false
  AND sm."unitCost" = 0;
