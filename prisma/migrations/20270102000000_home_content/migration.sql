-- What the owner writes for the home page. Nothing existing changes, and without a row the page looks as before.
-- The new code reads this table for every visit to the home page, so it has to be applied first.
-- The code from before it keeps working
ALTER TYPE "AuditEntity" ADD VALUE 'HOME';

CREATE TABLE "HomeContent" (
    "id" TEXT NOT NULL DEFAULT 'home',
    "content" JSONB NOT NULL,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "HomeContent_pkey" PRIMARY KEY ("id"),
    -- There is only one home page
    CONSTRAINT "HomeContent_single_row_check" CHECK ("id" = 'home'),
    CONSTRAINT "HomeContent_content_check" CHECK (jsonb_typeof("content") = 'object')
);
