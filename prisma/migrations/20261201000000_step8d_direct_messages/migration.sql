-- AlterTable: Room direct-message fields
ALTER TABLE "Room" ADD COLUMN "isDirect" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Room" ADD COLUMN "dmKey" TEXT;

-- AlterTable: Membership per-user DM hiding
ALTER TABLE "Membership" ADD COLUMN "hiddenAt" TIMESTAMP(3);

-- CreateIndex: enforce at most one DM per user pair
CREATE UNIQUE INDEX "Room_dmKey_key" ON "Room"("dmKey");

-- CreateIndex: accelerate shared-room membership lookups for search_users and start_dm
CREATE INDEX "Membership_roomId_userId_idx" ON "Membership"("roomId", "userId");
