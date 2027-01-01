-- The line a dispatched delivery trip writes in each order's history. It only adds a value.
-- Apply it before the code that comes with it. The code from before it can't read these lines,
-- so don't go back to it once a trip has left
ALTER TYPE "OrderAction" ADD VALUE 'DISPATCHED';
