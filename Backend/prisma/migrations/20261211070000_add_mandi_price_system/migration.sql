CREATE TABLE "MandiPriceRecord" (
    "id" SERIAL NOT NULL,
    "state" TEXT NOT NULL,
    "district" TEXT,
    "market" TEXT NOT NULL,
    "commodity" TEXT NOT NULL,
    "variety" TEXT,
    "grade" TEXT,
    "arrivalDate" DATE NOT NULL,
    "minPrice" DECIMAL(12,2),
    "maxPrice" DECIMAL(12,2),
    "modalPrice" DECIMAL(12,2),
    "unit" TEXT,
    "source" TEXT NOT NULL,
    "sourceRecordId" TEXT NOT NULL,
    "importedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "MandiPriceRecord_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "MandiImportRun" (
    "id" SERIAL NOT NULL,
    "source" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "status" TEXT NOT NULL,
    "recordsRead" INTEGER NOT NULL DEFAULT 0,
    "recordsImported" INTEGER NOT NULL DEFAULT 0,
    "recordsUpdated" INTEGER NOT NULL DEFAULT 0,
    "recordsRejected" INTEGER NOT NULL DEFAULT 0,
    "latestReportingDate" DATE,
    "errorMessage" TEXT,
    "fileName" TEXT,
    "fileChecksum" TEXT,
    "sourceUrl" TEXT,

    CONSTRAINT "MandiImportRun_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "MandiPriceRecord_source_sourceRecordId_key"
ON "MandiPriceRecord"("source", "sourceRecordId");
CREATE INDEX "MandiPriceRecord_state_arrivalDate_idx"
ON "MandiPriceRecord"("state", "arrivalDate");
CREATE INDEX "MandiPriceRecord_district_arrivalDate_idx"
ON "MandiPriceRecord"("district", "arrivalDate");
CREATE INDEX "MandiPriceRecord_commodity_arrivalDate_idx"
ON "MandiPriceRecord"("commodity", "arrivalDate");
CREATE INDEX "MandiPriceRecord_market_arrivalDate_idx"
ON "MandiPriceRecord"("market", "arrivalDate");
CREATE INDEX "MandiImportRun_source_startedAt_idx"
ON "MandiImportRun"("source", "startedAt");
CREATE INDEX "MandiImportRun_status_startedAt_idx"
ON "MandiImportRun"("status", "startedAt");
