CREATE TYPE "ChatConversationType" AS ENUM ('FARMER_OFFICER', 'BUYER_SELLER');

ALTER TABLE "ChatConversation"
  ADD COLUMN "type" "ChatConversationType" NOT NULL DEFAULT 'FARMER_OFFICER',
  ADD COLUMN "buyerId" INTEGER,
  ADD COLUMN "sellerId" INTEGER,
  ADD COLUMN "productId" INTEGER,
  ALTER COLUMN "farmerId" DROP NOT NULL,
  ALTER COLUMN "officerId" DROP NOT NULL;

CREATE UNIQUE INDEX "ChatConversation_buyerId_sellerId_productId_key"
ON "ChatConversation"("buyerId", "sellerId", "productId");
CREATE INDEX "ChatConversation_buyerId_lastMessageAt_idx"
ON "ChatConversation"("buyerId", "lastMessageAt");
CREATE INDEX "ChatConversation_sellerId_lastMessageAt_idx"
ON "ChatConversation"("sellerId", "lastMessageAt");
CREATE INDEX "ChatConversation_productId_idx" ON "ChatConversation"("productId");

ALTER TABLE "ChatConversation"
  ADD CONSTRAINT "ChatConversation_buyerId_fkey"
  FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ChatConversation_sellerId_fkey"
  FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "ChatConversation_productId_fkey"
  FOREIGN KEY ("productId") REFERENCES "ProduceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;
