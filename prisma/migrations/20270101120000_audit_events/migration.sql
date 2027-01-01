-- Who changed what in the admin pages. It changes and deletes no rows.
-- The code that comes with it needs this table for every save in the menu, the settings and the accounts,
-- so this has to be applied first. The code from before it keeps working
CREATE TYPE "AuditAction" AS ENUM ('CREATED', 'UPDATED', 'PUBLISHED', 'ARCHIVED', 'RESTORED', 'SUSPENDED', 'REACTIVATED', 'PRICE_CONFIRMED', 'REORDERED', 'LINKED_TO_ALL');
CREATE TYPE "AuditEntity" AS ENUM ('PRODUCT', 'COMBO', 'CATEGORY', 'SETTINGS', 'STAFF', 'DRIVER', 'CUSTOMER');

CREATE TABLE "AuditEvent" (
    "id" SERIAL NOT NULL,
    "actorId" TEXT,
    "actorName" TEXT NOT NULL,
    "actorRole" TEXT NOT NULL,
    "action" "AuditAction" NOT NULL,
    "entity" "AuditEntity" NOT NULL,
    "entityId" TEXT,
    "entityName" TEXT,
    "changes" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditEvent_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AuditEvent_actorId_fkey" FOREIGN KEY ("actorId") REFERENCES "user"("id") ON DELETE SET NULL ON UPDATE CASCADE
);
CREATE INDEX "AuditEvent_createdAt_idx" ON "AuditEvent"("createdAt");
CREATE INDEX "AuditEvent_actorId_createdAt_idx" ON "AuditEvent"("actorId", "createdAt");

-- The activity page reads the newest of these two as well. New orders wait while the first one is made
CREATE INDEX "OrderEvent_createdAt_idx" ON "OrderEvent"("createdAt");
CREATE INDEX "ComboEvent_createdAt_idx" ON "ComboEvent"("createdAt");
