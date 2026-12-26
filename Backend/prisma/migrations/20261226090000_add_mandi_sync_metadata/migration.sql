ALTER TABLE "MandiImportRun"
ADD COLUMN "sourceReportingDate" DATE,
ADD COLUMN "maharashtraReportingDate" DATE,
ADD COLUMN "fallbackUsed" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "dataSource" TEXT;
