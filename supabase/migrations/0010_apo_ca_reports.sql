-- CAMPA report support.
--
-- 1. APO 2026-27 (ABSTRACT): each project is tagged with one of the ~17 standard CAMPA
--    "tables" (apo_table_no). The report groups projects by that number and rolls up their
--    works' physical quantity + amount. The head / CAMPA rule / NPV notes per table live in
--    a code catalog (src/lib/apo.ts), so only the table number is stored here.
--    campa_rule is an optional per-project override when a project needs a non-default rule.
--
-- 2. Compensatory-Afforestation (CA) land-diversion report: no existing table can source it,
--    so it gets its own division-scoped entry table whose columns mirror the printed format.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

alter table forest.projects
  add column if not exists apo_table_no int,
  add column if not exists campa_rule   text;

create table if not exists forest.ca_proposals (
  id                     uuid primary key default gen_random_uuid(),
  division_id            uuid not null references forest.divisions(id) on delete cascade,
  sno                    int,
  vidhan_sabha           text,
  division_name          text,
  range_name             text,
  pc_proposal            text,                 -- PC proposal details (name / details)
  area_ha                numeric,              -- CA area as per sanctioned project (Ha)
  loc_kml                text,                 -- location (KML file / compartment nos)
  prev_financial_lakh    numeric,              -- CA executed till previous years: financial
  prev_physical_ha       numeric,              -- CA executed till previous years: physical
  exec_loc               text,                 -- CA executed: location
  exec_physical_ha       numeric,
  exec_financial_lakh    numeric,
  prop_loc               text,                 -- CA proposed for current FY: location
  prop_physical_ha       numeric,
  prop_financial_lakh    numeric,
  remaining_physical_ha  numeric,              -- remaining CA: physical
  remaining_financial_lakh numeric,            -- remaining CA: financial
  interest_amount_lakh   numeric,              -- interest amount to offset incremental CA/PCA/ACA
  sort_order             int not null default 0,
  created_by             uuid references forest.users(id),
  created_at             timestamptz not null default now(),
  updated_at             timestamptz not null default now()
);

create index if not exists idx_ca_proposals_division on forest.ca_proposals(division_id);

-- deny-by-default (service-role client bypasses RLS; the app is the only path)
alter table forest.ca_proposals enable row level security;

grant all privileges on forest.ca_proposals to service_role;

notify pgrst, 'reload config';
