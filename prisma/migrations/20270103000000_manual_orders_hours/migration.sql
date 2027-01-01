BEGIN;
SET LOCAL lock_timeout = '5s';
-- CreateEnum
CREATE TYPE "OrderSource" AS ENUM ('WEBSITE', 'PHONE', 'WHATSAPP', 'IN_STORE');

-- AlterTable
ALTER TABLE "Order" ADD COLUMN     "guestId" TEXT,
ADD COLUMN     "operatorId" TEXT,
ADD COLUMN     "source" "OrderSource" NOT NULL DEFAULT 'WEBSITE',
ALTER COLUMN "customerId" DROP NOT NULL;

-- AlterTable
ALTER TABLE "RestaurantSettings" ADD COLUMN     "automaticHours" BOOLEAN NOT NULL DEFAULT false;

-- CreateTable
CREATE TABLE "Guest" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "phoneNumber" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Guest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "Guest_phoneNumber_idx" ON "Guest"("phoneNumber");

-- CreateIndex
CREATE INDEX "Order_guestId_createdAt_idx" ON "Order"("guestId", "createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Order_operatorId_submissionKey_key" ON "Order"("operatorId", "submissionKey");

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_operatorId_fkey" FOREIGN KEY ("operatorId") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Order" ADD CONSTRAINT "Order_guestId_fkey" FOREIGN KEY ("guestId") REFERENCES "Guest"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

ALTER TABLE "Order" ADD CONSTRAINT "Order_owner_check"
  CHECK (num_nonnulls("customerId", "guestId") = 1),
  ADD CONSTRAINT "Order_source_check"
  CHECK (("source" = 'WEBSITE' AND "operatorId" IS NULL AND "customerId" IS NOT NULL)
    OR ("source" <> 'WEBSITE' AND "operatorId" IS NOT NULL));
ALTER TABLE "Guest" ENABLE ROW LEVEL SECURITY;
COMMIT;
