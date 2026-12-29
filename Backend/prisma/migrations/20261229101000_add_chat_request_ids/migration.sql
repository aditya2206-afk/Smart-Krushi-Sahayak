ALTER TABLE "ChatMessage" ADD COLUMN "clientRequestId" TEXT;
ALTER TABLE "ChatAttachment" ADD COLUMN "clientRequestId" TEXT;
CREATE UNIQUE INDEX "ChatMessage_clientRequestId_key" ON "ChatMessage"("clientRequestId");
CREATE UNIQUE INDEX "ChatAttachment_clientRequestId_key" ON "ChatAttachment"("clientRequestId");
