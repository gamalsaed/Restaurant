-- Every account has exactly one role: admin, user or driver.
-- It is one block, so it saves everything or nothing. It never changes or deletes an account:
-- if any has another value, it stops and lists them, for a person to decide
DO $$
DECLARE
  invalid_count integer;
  invalid_accounts text;
BEGIN
  -- No role may change between the check and the constraint
  LOCK TABLE "user" IN ACCESS EXCLUSIVE MODE;

  SELECT count(*), string_agg(format('%s (%s)', "id", quote_nullable("role")), ', ' ORDER BY "id")
    INTO invalid_count, invalid_accounts
    FROM "user"
    WHERE "role" IS NULL OR "role" NOT IN ('admin', 'user', 'driver');

  IF invalid_count > 0 THEN
    RAISE EXCEPTION 'single_role: % account(s) do not have exactly one valid role: %',
      invalid_count, left(invalid_accounts, 2000)
      USING HINT = 'Set each one to admin, user or driver, then apply the migration again. Nothing was changed';
  END IF;

  ALTER TABLE "user" ALTER COLUMN "role" SET NOT NULL;
  ALTER TABLE "user" ADD CONSTRAINT "user_role_check" CHECK ("role" IN ('admin', 'user', 'driver'));
END $$;
