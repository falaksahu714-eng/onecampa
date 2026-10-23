-- Vendors/payees master gains a type so individual labourers can be registered alongside
-- firms/vendors. For 'labour' we capture MGNREGA/labour job-card no., Aadhaar, guardian and
-- village; for 'vendor' the existing PAN/GSTIN/bank fields apply.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

alter table forest.vendors
  add column if not exists vendor_type   text check (vendor_type in ('vendor','labour')) default 'vendor',
  add column if not exists job_card_no   text,
  add column if not exists aadhaar       text,
  add column if not exists guardian_name text,
  add column if not exists village       text;

notify pgrst, 'reload config';
