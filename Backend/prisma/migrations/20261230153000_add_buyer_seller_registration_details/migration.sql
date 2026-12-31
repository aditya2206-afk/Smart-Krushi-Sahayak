ALTER TABLE "SellerProfile"
  ADD COLUMN "taluka" TEXT,
  ADD COLUMN "village" TEXT,
  ADD COLUMN "pincode" TEXT,
  ADD COLUMN "productCategories" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "BuyerProfile"
  ADD COLUMN "taluka" TEXT,
  ADD COLUMN "village" TEXT,
  ADD COLUMN "pincode" TEXT;
