-- CreateEnum
CREATE TYPE "GovernmentSchemeLevel" AS ENUM ('CENTRAL', 'MAHARASHTRA', 'OTHER');

-- CreateEnum
CREATE TYPE "GovernmentSchemeApplicationMethod" AS ENUM ('ONLINE', 'OFFLINE', 'THROUGH_DEPARTMENT', 'THROUGH_PORTAL');

-- CreateEnum
CREATE TYPE "GovernmentSchemeApplicationStatus" AS ENUM ('OPEN', 'CLOSED', 'UPCOMING', 'NOT_CONFIRMED');

-- CreateEnum
CREATE TYPE "GovernmentSchemeVerificationStatus" AS ENUM ('VERIFIED', 'NEEDS_REVIEW', 'UNVERIFIED');

-- CreateTable
CREATE TABLE "GovernmentScheme" (
    "id" SERIAL NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "officialName" TEXT,
    "shortDescription" TEXT NOT NULL,
    "fullDescription" TEXT NOT NULL,
    "governmentLevel" "GovernmentSchemeLevel" NOT NULL,
    "departmentName" TEXT NOT NULL,
    "categories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "benefits" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "eligibility" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "requiredDocuments" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "applicationSteps" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "eligibleStates" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "eligibleDistricts" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "eligibleCrops" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "farmerCategories" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "landholdingRequirements" TEXT,
    "applicationMethod" "GovernmentSchemeApplicationMethod" NOT NULL DEFAULT 'THROUGH_DEPARTMENT',
    "applicationUrl" TEXT,
    "informationUrl" TEXT NOT NULL,
    "portalName" TEXT,
    "applicationStatus" "GovernmentSchemeApplicationStatus" NOT NULL DEFAULT 'NOT_CONFIRMED',
    "applicationStartDate" TIMESTAMP(3),
    "applicationEndDate" TIMESTAMP(3),
    "lastVerifiedAt" TIMESTAMP(3) NOT NULL,
    "sourceName" TEXT NOT NULL,
    "sourceUrl" TEXT NOT NULL,
    "verificationStatus" "GovernmentSchemeVerificationStatus" NOT NULL DEFAULT 'NEEDS_REVIEW',
    "isPublished" BOOLEAN NOT NULL DEFAULT false,
    "nameTranslations" JSONB,
    "descriptionTranslations" JSONB,
    "benefitsTranslations" JSONB,
    "eligibilityTranslations" JSONB,
    "applicationStepsTranslations" JSONB,
    "lastModifiedById" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "GovernmentScheme_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "GovernmentSchemeSave" (
    "id" SERIAL NOT NULL,
    "schemeId" INTEGER NOT NULL,
    "userId" INTEGER NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "GovernmentSchemeSave_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "GovernmentScheme_slug_key" ON "GovernmentScheme"("slug");

-- CreateIndex
CREATE INDEX "GovernmentScheme_governmentLevel_idx" ON "GovernmentScheme"("governmentLevel");

-- CreateIndex
CREATE INDEX "GovernmentScheme_applicationStatus_idx" ON "GovernmentScheme"("applicationStatus");

-- CreateIndex
CREATE INDEX "GovernmentScheme_verificationStatus_idx" ON "GovernmentScheme"("verificationStatus");

-- CreateIndex
CREATE INDEX "GovernmentScheme_isPublished_idx" ON "GovernmentScheme"("isPublished");

-- CreateIndex
CREATE INDEX "GovernmentScheme_lastVerifiedAt_idx" ON "GovernmentScheme"("lastVerifiedAt");

-- CreateIndex
CREATE INDEX "GovernmentScheme_name_idx" ON "GovernmentScheme"("name");

-- CreateIndex
CREATE INDEX "GovernmentSchemeSave_userId_idx" ON "GovernmentSchemeSave"("userId");

-- CreateIndex
CREATE INDEX "GovernmentSchemeSave_schemeId_idx" ON "GovernmentSchemeSave"("schemeId");

-- CreateIndex
CREATE UNIQUE INDEX "GovernmentSchemeSave_schemeId_userId_key" ON "GovernmentSchemeSave"("schemeId", "userId");

-- AddForeignKey
ALTER TABLE "GovernmentScheme" ADD CONSTRAINT "GovernmentScheme_lastModifiedById_fkey" FOREIGN KEY ("lastModifiedById") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernmentSchemeSave" ADD CONSTRAINT "GovernmentSchemeSave_schemeId_fkey" FOREIGN KEY ("schemeId") REFERENCES "GovernmentScheme"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "GovernmentSchemeSave" ADD CONSTRAINT "GovernmentSchemeSave_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
