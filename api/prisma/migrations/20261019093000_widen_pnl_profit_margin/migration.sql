-- Losses relative to small revenue can legitimately exceed 999.99 percent.
-- Preserve source values and existing precision instead of clamping margins.
ALTER TABLE "lumina"."PnlReport"
ALTER COLUMN "profitMarginPct" TYPE DECIMAL(10,2);
