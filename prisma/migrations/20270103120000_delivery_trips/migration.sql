-- Delivery trips: the orders a driver takes out together. It changes and deletes no rows. The attempts there
-- are now keep an empty tripId, and no trip is made up for the past.
-- Apply it before the code that comes with it. The code from before it keeps working.
-- It is one block, so it saves everything or nothing
DO $$
BEGIN
  CREATE TYPE "DeliveryTripStatus" AS ENUM ('PREPARING', 'ON_THE_WAY', 'COMPLETED', 'CANCELLED');

  CREATE TABLE "DeliveryTrip" (
    "id" TEXT NOT NULL,
    "driverId" TEXT NOT NULL,
    "status" "DeliveryTripStatus" NOT NULL DEFAULT 'PREPARING',
    "createdById" TEXT NOT NULL,
    "dispatchedById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,
    "dispatchedAt" TIMESTAMP(3),
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "DeliveryTrip_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "DeliveryTrip_driverId_fkey" FOREIGN KEY ("driverId") REFERENCES "DriverProfile"("userId") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DeliveryTrip_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "DeliveryTrip_dispatchedById_fkey" FOREIGN KEY ("dispatchedById") REFERENCES "user"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    -- By hand: who sent it and when are saved from the departure on, and only a trip that never left is cancelled.
    -- A new status has to be added here, or the database refuses it
    CONSTRAINT "DeliveryTrip_status_check" CHECK (
      ("status" = 'PREPARING'
        AND "dispatchedAt" IS NULL AND "dispatchedById" IS NULL AND "completedAt" IS NULL AND "cancelledAt" IS NULL)
      OR ("status" = 'ON_THE_WAY'
        AND "dispatchedAt" IS NOT NULL AND "dispatchedById" IS NOT NULL AND "completedAt" IS NULL AND "cancelledAt" IS NULL)
      OR ("status" = 'COMPLETED'
        AND "dispatchedAt" IS NOT NULL AND "dispatchedById" IS NOT NULL AND "completedAt" IS NOT NULL AND "cancelledAt" IS NULL)
      OR ("status" = 'CANCELLED'
        AND "dispatchedAt" IS NULL AND "dispatchedById" IS NULL AND "completedAt" IS NULL AND "cancelledAt" IS NOT NULL)
    ),
    -- By hand. An empty value passes a check, so only the times that are there are compared
    CONSTRAINT "DeliveryTrip_times_check" CHECK (
      "dispatchedAt" >= "createdAt" AND "completedAt" >= "dispatchedAt" AND "cancelledAt" >= "createdAt"
    )
  );

  CREATE UNIQUE INDEX "DeliveryTrip_id_driverId_key" ON "DeliveryTrip"("id", "driverId");
  CREATE INDEX "DeliveryTrip_driverId_createdAt_idx" ON "DeliveryTrip"("driverId", "createdAt");
  -- By hand: one open trip for a driver, and any number of finished or cancelled ones
  CREATE UNIQUE INDEX "DeliveryTrip_one_open_per_driver"
    ON "DeliveryTrip" ("driverId") WHERE "status" IN ('PREPARING', 'ON_THE_WAY');

  -- Both columns together, so an attempt can't join another driver's trip. Without a tripId nothing is checked.
  -- No cascade on update: moving a trip to another driver must not rewrite who had its orders
  ALTER TABLE "DeliveryAttempt"
    ADD COLUMN "tripId" TEXT,
    ADD CONSTRAINT "DeliveryAttempt_tripId_driverId_fkey" FOREIGN KEY ("tripId", "driverId")
      REFERENCES "DeliveryTrip"("id", "driverId") ON DELETE RESTRICT ON UPDATE RESTRICT;

  CREATE INDEX "DeliveryAttempt_tripId_status_idx" ON "DeliveryAttempt"("tripId", "status");
END $$;
