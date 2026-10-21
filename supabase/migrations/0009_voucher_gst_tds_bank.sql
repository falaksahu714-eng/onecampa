-- Voucher GST/TDS deductions + bank-payment status (IX-59 enhancements).
--
-- GST & TDS: the voucher now records editable rates and amounts, with a derived
-- net_payable = total_amount - gst_amount - tds_amount (both treated as deductions).
-- Bank payment: once a voucher is "passed" (disbursed in the system), the DFO can
-- separately flag whether it has actually been paid out via the bank, with a UTR/ref.
--
-- All columns are nullable / defaulted, so existing vouchers keep working untouched.
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

alter table forest.vouchers
  add column if not exists gst_rate     numeric,
  add column if not exists gst_amount   numeric,
  add column if not exists tds_rate     numeric,
  add column if not exists tds_amount   numeric,
  add column if not exists net_payable  numeric,
  add column if not exists bank_paid    boolean not null default false,
  add column if not exists bank_paid_at timestamptz,
  add column if not exists bank_ref     text,
  add column if not exists bank_paid_by uuid references forest.users(id);

create index if not exists idx_vouchers_bank_paid on forest.vouchers(division_id, bank_paid);

grant all privileges on forest.vouchers to service_role;

notify pgrst, 'reload config';
