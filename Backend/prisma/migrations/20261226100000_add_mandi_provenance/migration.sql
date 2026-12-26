ALTER TABLE "MandiImportRun"
ADD COLUMN "officialLiveVerifiedAt" TIMESTAMP(3),
ADD COLUMN "officialLiveVerifiedCount" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "MandiPriceRecord"
ADD COLUMN "importRunId" INTEGER,
ADD COLUMN "officialVerifiedAt" TIMESTAMP(3);

ALTER TABLE "MandiPriceRecord"
ADD CONSTRAINT "MandiPriceRecord_importRunId_fkey"
FOREIGN KEY ("importRunId") REFERENCES "MandiImportRun"("id")
ON DELETE SET NULL ON UPDATE CASCADE;

CREATE INDEX "MandiPriceRecord_importRunId_idx"
ON "MandiPriceRecord"("importRunId");

-- Conservatively link only records created within the known successful
-- 26-Dec-2026 API batch to run 20 (22 records). Other historical batches
-- remain deliberately unlinked until their individual provenance is established.
WITH target_run AS (
  SELECT r."id", r."startedAt", r."completedAt"
  FROM "MandiImportRun" r
  WHERE r."status" = 'SUCCESS'
    AND r."recordsImported" = 22
    AND r."maharashtraReportingDate" = DATE '2026-12-26'
  ORDER BY r."startedAt" DESC
  LIMIT 1
)
UPDATE "MandiPriceRecord" p
SET "importRunId" = r."id"
FROM target_run r
WHERE p."source" = 'AGMARKNET-derived data from data.gov.in'
  AND p."arrivalDate" = DATE '2026-12-26'
  AND p."createdAt" >= r."startedAt"
  AND p."createdAt" <= r."completedAt";

WITH target_run AS (
  SELECT r."id", r."startedAt", r."completedAt"
  FROM "MandiImportRun" r
  WHERE r."status" = 'SUCCESS'
    AND r."recordsImported" = 22
    AND r."maharashtraReportingDate" = DATE '2026-12-26'
  ORDER BY r."startedAt" DESC
  LIMIT 1
)
UPDATE "MandiPriceRecord" p
SET "officialVerifiedAt" = r."completedAt"
FROM target_run r
WHERE p."importRunId" = r."id";

WITH target_run AS (
  SELECT r."id", r."completedAt"
  FROM "MandiImportRun" r
  WHERE r."status" = 'SUCCESS'
    AND r."recordsImported" = 22
    AND r."maharashtraReportingDate" = DATE '2026-12-26'
  ORDER BY r."startedAt" DESC
  LIMIT 1
)
UPDATE "MandiImportRun" r
SET "officialLiveVerifiedAt" = t."completedAt",
    "officialLiveVerifiedCount" = (
      SELECT COUNT(*) FROM "MandiPriceRecord" p WHERE p."importRunId" = t."id"
    )
FROM target_run t
WHERE r."id" = t."id";
