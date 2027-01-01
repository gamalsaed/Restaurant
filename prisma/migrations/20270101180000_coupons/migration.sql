-- Coupons, and what each order got from one. Old orders keep their numbers with a discount of 0.
-- The code that comes with it reads the new columns for every order, so this has to be applied first.
-- The code from before it keeps working
ALTER TYPE "AuditEntity" ADD VALUE 'COUPON';

CREATE TYPE "CouponType" AS ENUM ('PERCENT', 'FIXED');

CREATE TABLE "Coupon" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "type" "CouponType" NOT NULL,
    "value" INTEGER NOT NULL,
    "maxDiscount" INTEGER,
    "minimumOrder" INTEGER,
    "startsOn" DATE NOT NULL,
    "endsOn" DATE NOT NULL,
    "maxUses" INTEGER,
    "maxUsesPerCustomer" INTEGER,
    "isActive" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "Coupon_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "Coupon_code_check" CHECK ("code" ~ '^[A-Z0-9]{3,20}$'),
    CONSTRAINT "Coupon_value_check" CHECK ("value" > 0 AND ("type" <> 'PERCENT' OR "value" <= 100)),
    CONSTRAINT "Coupon_maxDiscount_check" CHECK ("maxDiscount" IS NULL OR ("maxDiscount" > 0 AND "type" = 'PERCENT')),
    CONSTRAINT "Coupon_limits_check" CHECK (
        ("minimumOrder" IS NULL OR "minimumOrder" > 0)
        AND ("maxUses" IS NULL OR "maxUses" > 0)
        AND ("maxUsesPerCustomer" IS NULL OR "maxUsesPerCustomer" > 0)
    ),
    CONSTRAINT "Coupon_days_check" CHECK ("startsOn" <= "endsOn")
);
CREATE UNIQUE INDEX "Coupon_code_key" ON "Coupon"("code");

ALTER TABLE "Order"
    ADD COLUMN "couponId" TEXT,
    ADD COLUMN "couponCode" TEXT,
    ADD COLUMN "discount" DECIMAL(12,2) NOT NULL DEFAULT 0,
    ADD CONSTRAINT "Order_couponId_fkey" FOREIGN KEY ("couponId") REFERENCES "Coupon"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    -- Either all three or none
    ADD CONSTRAINT "Order_coupon_check" CHECK (
        ("couponId" IS NULL AND "couponCode" IS NULL AND "discount" = 0)
        OR ("couponId" IS NOT NULL AND "couponCode" IS NOT NULL AND "discount" > 0 AND "discount" <= "subtotal")
    );

-- Counts the uses of a coupon. New orders wait while it is made
CREATE INDEX "Order_couponId_customerId_idx" ON "Order"("couponId", "customerId");
