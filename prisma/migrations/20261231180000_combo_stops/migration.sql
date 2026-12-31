-- A combo stops by itself when one of its items is missing, and the admins get a notification about it.
-- It changes and deletes no rows. The new notification types can only be used after it is saved,
-- so nothing here uses them
CREATE TYPE "ComboStop" AS ENUM ('BLOCKED', 'READY', 'KEPT_OFF');
CREATE TYPE "ComboAction" AS ENUM ('STOPPED', 'PARTLY_RECOVERED', 'READY', 'REACTIVATED', 'KEPT_OFF');

ALTER TYPE "NotificationType" ADD VALUE 'COMBO_STOPPED';
ALTER TYPE "NotificationType" ADD VALUE 'COMBO_PARTLY_RECOVERED';
ALTER TYPE "NotificationType" ADD VALUE 'COMBO_READY';

-- Empty for every product there is now
ALTER TABLE "Product" ADD COLUMN "comboStop" "ComboStop";

CREATE TABLE "ComboEvent" (
    "id" SERIAL NOT NULL,
    "comboId" TEXT NOT NULL,
    "actorId" TEXT,
    "action" "ComboAction" NOT NULL,
    "components" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "ComboEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "ComboEvent_comboId_fkey" FOREIGN KEY ("comboId") REFERENCES "Product"("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ComboEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "ComboEvent_comboId_id_idx" ON "ComboEvent"("comboId", "id");

-- A notification is about an order or a combo, never both and never neither.
-- The saved ones all have an order, so they already follow the rule
ALTER TABLE "Notification"
  ALTER COLUMN "eventId" DROP NOT NULL,
  ADD COLUMN "comboEventId" INTEGER,
  ADD CONSTRAINT "Notification_comboEventId_fkey" FOREIGN KEY ("comboEventId") REFERENCES "ComboEvent"("id") ON DELETE CASCADE ON UPDATE CASCADE,
  ADD CONSTRAINT "Notification_one_event_check" CHECK (num_nonnulls("eventId", "comboEventId") = 1);
CREATE UNIQUE INDEX "Notification_recipientId_comboEventId_key" ON "Notification"("recipientId", "comboEventId");
