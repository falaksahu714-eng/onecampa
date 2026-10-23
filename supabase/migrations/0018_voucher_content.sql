-- Voucher "content" rework: the payee/details now live inside the voucher content (narrative),
-- matching how IX-59 vouchers are actually written. Head of Service is re-used from the project
-- (the head_of_service column already exists). payee_name becomes optional.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

alter table forest.vouchers add column if not exists narrative text;
alter table forest.vouchers alter column payee_name drop not null;

notify pgrst, 'reload config';
