-- Four more roles for the restaurant's staff. "admin" stays as it is and is the owner.
-- It only allows more values, so no account changes, and the code from before it keeps working.
-- One statement: the column is never without a check
ALTER TABLE "user"
  DROP CONSTRAINT "user_role_check",
  ADD CONSTRAINT "user_role_check"
    CHECK ("role" IN ('admin', 'user', 'driver', 'manager', 'cashier', 'menu_manager', 'accountant'));
