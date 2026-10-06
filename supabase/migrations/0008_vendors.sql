-- Vendors / payees master list (division-scoped). Lets officers pick a payee from a
-- dropdown when raising an IX-59 voucher instead of retyping the name every time.
-- The voucher still stores payee_name/payee_contact text (copied from the chosen vendor),
-- so this table is a convenience master — no FK is added to vouchers.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

create table if not exists forest.vendors (
  id             uuid primary key default gen_random_uuid(),
  division_id    uuid not null references forest.divisions(id) on delete cascade,
  name           text not null,                 -- payee / firm name (what prints on the voucher)
  contact_person text,
  phone          text,
  address        text,
  pan            text,
  gstin          text,
  bank_account   text,
  bank_ifsc      text,
  notes          text,
  is_active      boolean not null default true,
  created_by     uuid references forest.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

-- one vendor name per division (case-insensitive) so the dropdown stays clean
create unique index if not exists uq_vendors_division_name on forest.vendors (division_id, lower(name));
create index if not exists idx_vendors_division on forest.vendors(division_id);

-- deny-by-default (service-role client bypasses RLS; the app is the only path)
alter table forest.vendors enable row level security;

-- explicit grant (default privileges usually cover this, but be safe)
grant all privileges on forest.vendors to service_role;

notify pgrst, 'reload config';
