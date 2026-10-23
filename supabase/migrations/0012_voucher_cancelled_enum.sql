-- Add a 'cancelled' voucher status. A cancelled voucher is a permanent termination
-- (distinct from 'returned', which bounces back to 'raised' for correction). A cancelled
-- voucher's amount is released from the budget — see 0013 for the budget views.
--
-- IMPORTANT: run this script ON ITS OWN, BEFORE 0013. Postgres forbids using a newly added
-- enum value in the same transaction that adds it, so the budget views that reference
-- 'cancelled' must be created in a separate, later transaction (0013).

alter type forest.voucher_status add value if not exists 'cancelled';
