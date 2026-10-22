-- APO Form-VII (New Form 7) — monthly progress data entry.
--
-- The row template (Tables 1-15 → heads → works, with total rows) is fixed and lives in
-- code (src/lib/apoForm7.ts). This stores only the editable values, one row per
-- (division, APO year, work-row key). apo_form7_meta holds the report month per div/year.
-- Totals (Sub Total / Table Total / Grand Total) are auto-computed from these, never stored.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

create table if not exists forest.apo_form7_entries (
  id             uuid primary key default gen_random_uuid(),
  division_id    uuid not null references forest.divisions(id) on delete cascade,
  year           text not null,                 -- APO year, e.g. '2026-27'
  row_key        text not null,                 -- work-row key from the code catalog (e.g. 'w1_1')
  fca_project    text,                          -- Name of FCA Project (col 5)
  type_works     text,                          -- Type of works / Plantations (col 6)
  sites          text,                          -- Name of Sites (col 7)
  sanction_order text,                          -- Sanctioned Order No./Date (col 8)
  physical       text,                          -- Physical (col 9) — kept as text (mixed units)
  financial_lakh numeric,                        -- Financial in lakh (col 10)
  exp_upto       numeric,                        -- Upto last month expenditure, ₹ (col 11)
  exp_current    numeric,                        -- Current month expenditure, ₹ (col 12)
  progress       text,                          -- कार्य की प्रगति (col 14)
  updated_by     uuid references forest.users(id),
  updated_at     timestamptz not null default now(),
  unique (division_id, year, row_key)
);
create index if not exists idx_apo_form7_entries_div_year on forest.apo_form7_entries(division_id, year);

create table if not exists forest.apo_form7_meta (
  division_id uuid not null references forest.divisions(id) on delete cascade,
  year        text not null,
  month       text,
  updated_at  timestamptz not null default now(),
  primary key (division_id, year)
);

-- deny-by-default (service-role client bypasses RLS; the app is the only path)
alter table forest.apo_form7_entries enable row level security;
alter table forest.apo_form7_meta    enable row level security;

grant all privileges on forest.apo_form7_entries to service_role;
grant all privileges on forest.apo_form7_meta    to service_role;

notify pgrst, 'reload config';
