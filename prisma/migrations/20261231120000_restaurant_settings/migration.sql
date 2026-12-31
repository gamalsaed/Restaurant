-- New restaurant settings: opening hours, map location and distance prices.
-- It is one statement, so it saves everything or nothing. It changes and deletes no rows:
-- if a saved row breaks a rule, nothing is applied and the error names the rule
ALTER TABLE "RestaurantSettings"
  ADD COLUMN "formattedAddress" TEXT,
  ADD COLUMN "latitude" DECIMAL(9,6),
  ADD COLUMN "longitude" DECIMAL(9,6),
  ADD COLUMN "openingTime" TEXT,
  ADD COLUMN "closingTime" TEXT,
  ADD COLUMN "pricePerKm" DECIMAL(12,2),
  ADD COLUMN "minimumDeliveryFee" DECIMAL(12,2),
  -- Only for a row made from now on, a saved one keeps its value
  ALTER COLUMN "isOpen" SET DEFAULT true,
  -- There is only one restaurant
  ADD CONSTRAINT "RestaurantSettings_single_row_check" CHECK ("id" = 'restaurant'),
  -- An empty value passes a check, so each pair also has to be set together
  ADD CONSTRAINT "RestaurantSettings_location_check" CHECK (
    ("latitude" IS NULL) = ("longitude" IS NULL)
    AND "latitude" BETWEEN -90 AND 90
    AND "longitude" BETWEEN -180 AND 180
  ),
  ADD CONSTRAINT "RestaurantSettings_hours_check" CHECK (
    ("openingTime" IS NULL) = ("closingTime" IS NULL)
    AND "openingTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
    AND "closingTime" ~ '^([01][0-9]|2[0-3]):[0-5][0-9]$'
  ),
  ADD CONSTRAINT "RestaurantSettings_amounts_check" CHECK (
    "minimumOrderAmount" >= 0 AND "pricePerKm" >= 0 AND "minimumDeliveryFee" >= 0
  );
