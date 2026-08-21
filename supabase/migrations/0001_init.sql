-- ============================================================
-- Forest Finance — production schema (Kawardha first, multi-division ready)
-- Schema: forest   (must be added to Settings → API → Exposed schemas)
-- ============================================================
create schema if not exists forest;
set search_path = forest, public;

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ---------- enums ----------
do $$ begin
  create type forest.role_enum        as enum ('admin','dfo','range_maker','range_checker');
  create type forest.voucher_status   as enum ('raised','certified','passed','returned');
  create type forest.work_category    as enum ('labour','material','composite');
  create type forest.track_status     as enum ('not_started','in_progress','on_hold','delayed','completed');
  create type forest.compartment_type as enum ('RF','PF','OA');
  create type forest.job_status       as enum ('queued','running','partial','done','error');
exception when duplicate_object then null; end $$;

-- ---------- org hierarchy ----------
create table if not exists forest.divisions (
  id         uuid primary key default gen_random_uuid(),
  name       text not null,
  name_hi    text,
  code       text,
  created_at timestamptz not null default now()
);

create table if not exists forest.sub_divisions (
  id          uuid primary key default gen_random_uuid(),
  division_id uuid not null references forest.divisions(id) on delete cascade,
  name        text not null,
  name_hi     text,
  created_at  timestamptz not null default now()
);

create table if not exists forest.ranges (
  id              uuid primary key default gen_random_uuid(),
  sub_division_id uuid not null references forest.sub_divisions(id) on delete cascade,
  division_id     uuid not null references forest.divisions(id) on delete cascade,
  name            text not null,
  name_hi         text,
  code            text,
  created_at      timestamptz not null default now()
);

create table if not exists forest.beats (          -- उप परिक्षेत्र
  id          uuid primary key default gen_random_uuid(),
  range_id    uuid not null references forest.ranges(id) on delete cascade,
  division_id uuid not null references forest.divisions(id) on delete cascade,
  name        text not null,
  name_hi     text
);

create table if not exists forest.circles (        -- परिसर
  id      uuid primary key default gen_random_uuid(),
  beat_id uuid not null references forest.beats(id) on delete cascade,
  name    text not null,
  name_hi text
);

create table if not exists forest.compartments (   -- वनकक्ष
  id          uuid primary key default gen_random_uuid(),
  circle_id   uuid references forest.circles(id) on delete cascade,
  range_id    uuid not null references forest.ranges(id) on delete cascade,
  division_id uuid not null references forest.divisions(id) on delete cascade,
  number      text not null,
  ctype       forest.compartment_type not null default 'RF',
  area_ha     numeric,
  name_hi     text
);

create table if not exists forest.sor_rates (
  id             uuid primary key default gen_random_uuid(),
  division_id    uuid not null references forest.divisions(id) on delete cascade,
  sor_no         text,
  description    text not null,
  description_hi text,
  unit           text,
  rate           numeric,
  effective_year text,
  active         boolean not null default true,
  created_at     timestamptz not null default now()
);

-- ---------- profiles (1:1 auth.users) ----------
create table if not exists forest.profiles (
  id          uuid primary key references auth.users(id) on delete cascade,
  full_name   text not null default '',
  email       text,
  phone       text,
  role        forest.role_enum not null default 'range_maker',
  division_id uuid references forest.divisions(id),
  range_id    uuid references forest.ranges(id),
  is_active   boolean not null default true,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- fill profile from auth metadata on user creation
create or replace function forest.handle_new_user()
returns trigger language plpgsql security definer set search_path = forest, public as $$
begin
  insert into forest.profiles (id, full_name, email, phone, role, division_id, range_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', ''),
    new.email,
    new.raw_user_meta_data->>'phone',
    coalesce((new.raw_user_meta_data->>'role')::forest.role_enum, 'range_maker'),
    nullif(new.raw_user_meta_data->>'division_id','')::uuid,
    nullif(new.raw_user_meta_data->>'range_id','')::uuid
  )
  on conflict (id) do update set
    full_name   = excluded.full_name,
    email       = excluded.email,
    phone       = excluded.phone,
    role        = excluded.role,
    division_id = excluded.division_id,
    range_id    = excluded.range_id;
  return new;
end $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function forest.handle_new_user();

-- ---------- projects → subprojects → works ----------
create table if not exists forest.projects (
  id            uuid primary key default gen_random_uuid(),
  division_id   uuid not null references forest.divisions(id) on delete cascade,
  range_id      uuid references forest.ranges(id),
  name          text not null,
  name_hi       text,
  scheme        text,
  kind          text check (kind in ('anr','campa')),
  year          text,
  area_ha       numeric,
  wage_rate     numeric,
  description   text,
  source_pdf    text,
  source_job_id uuid,
  created_by    uuid references auth.users(id),
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

create table if not exists forest.subprojects (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references forest.projects(id) on delete cascade,
  division_id uuid not null references forest.divisions(id) on delete cascade,
  name        text not null,
  name_hi     text,
  sanctioned  numeric,
  description text,
  sort_order  int default 0
);

create table if not exists forest.works (
  id            uuid primary key default gen_random_uuid(),
  subproject_id uuid not null references forest.subprojects(id) on delete cascade,
  project_id    uuid not null references forest.projects(id) on delete cascade,
  division_id   uuid not null references forest.divisions(id) on delete cascade,
  name          text not null,
  name_hi       text,
  category      forest.work_category not null default 'labour',
  amount        numeric not null default 0,
  qty           numeric,
  unit          text,
  rate          numeric,
  sor_no        text,
  sort_order    int default 0
);

-- ---------- vouchers (IX-59) ----------
create table if not exists forest.voucher_counters (
  division_id uuid not null references forest.divisions(id) on delete cascade,
  year        text not null,
  last_no     int  not null default 0,
  primary key (division_id, year)
);

create table if not exists forest.vouchers (
  id             uuid primary key default gen_random_uuid(),
  challan_no     text unique not null,
  division_id    uuid not null references forest.divisions(id) on delete cascade,
  range_id       uuid not null references forest.ranges(id),
  project_id     uuid references forest.projects(id) on delete set null,
  subproject_id  uuid references forest.subprojects(id) on delete set null,
  work_id        uuid references forest.works(id) on delete set null,
  project_name   text,
  head_of_service text,
  payee_name     text not null,
  payee_contact  text,
  work_from      date,
  work_to        date,
  particulars    jsonb not null default '[]',
  labour_mandays numeric,
  labour_rate    numeric,
  labour_amount  numeric,
  total_amount   numeric not null default 0,
  amount_words   text,
  status         forest.voucher_status not null default 'raised',
  raised_by      uuid references auth.users(id),
  raised_at      timestamptz default now(),
  certified_by   uuid references auth.users(id),
  certified_at   timestamptz,
  passed_by      uuid references auth.users(id),
  passed_at      timestamptz,
  return_remark  text,
  created_at     timestamptz not null default now()
);
create index if not exists idx_vouchers_division on forest.vouchers(division_id);
create index if not exists idx_vouchers_range    on forest.vouchers(range_id);
create index if not exists idx_vouchers_status   on forest.vouchers(status);

-- ---------- sanction letters ----------
create table if not exists forest.sanction_letters (
  id             uuid primary key default gen_random_uuid(),
  division_id    uuid not null references forest.divisions(id) on delete cascade,
  range_id       uuid references forest.ranges(id),
  project_id     uuid references forest.projects(id) on delete set null,
  letter_no      text,
  place          text,
  date           date,
  ceo_letter_no  text,
  ceo_date       date,
  apo_year       text,
  scheme         text,
  dfo_order_no   text,
  dfo_order_date date,
  head_line      text,
  subhead_line   text,
  office         jsonb default '{}',
  sign           jsonb default '{}',
  conditions     text[] default '{}',
  copies         text[] default '{}',
  created_by     uuid references auth.users(id),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table if not exists forest.sanction_rows (
  id          uuid primary key default gen_random_uuid(),
  sanction_id uuid not null references forest.sanction_letters(id) on delete cascade,
  sort_order  int default 0,
  project     text,
  work_desc   text,
  site        text,
  area_ha     numeric,
  amount_lakh numeric
);

-- ---------- work tracker ----------
create table if not exists forest.tracker_tasks (
  id          uuid primary key default gen_random_uuid(),
  project_id  uuid not null references forest.projects(id) on delete cascade,
  division_id uuid not null references forest.divisions(id) on delete cascade,
  range_id    uuid references forest.ranges(id),
  name        text not null,
  created_by  uuid references auth.users(id),
  created_at  timestamptz not null default now()
);

create table if not exists forest.tracker_status (
  id               uuid primary key default gen_random_uuid(),
  division_id      uuid not null references forest.divisions(id) on delete cascade,
  range_id         uuid references forest.ranges(id),
  work_key         text unique not null,
  work_id          uuid references forest.works(id) on delete cascade,
  task_id          uuid references forest.tracker_tasks(id) on delete cascade,
  project_name     text,
  subproject_name  text,
  work_name        text,
  status           forest.track_status not null default 'not_started',
  percent          int not null default 0 check (percent between 0 and 100),
  reason           text,
  updated_by       uuid references auth.users(id),
  updated_at       timestamptz not null default now()
);

-- ---------- extraction jobs ----------
create table if not exists forest.extraction_jobs (
  id                  uuid primary key default gen_random_uuid(),
  division_id         uuid references forest.divisions(id),
  range_id            uuid references forest.ranges(id),
  created_by          uuid references auth.users(id),
  file_name           text,
  file_path           text,
  page_count          int,
  status              forest.job_status not null default 'queued',
  progress            int not null default 0,
  batch_total         int,
  batch_done          int default 0,
  provider            text,
  model               text,
  raw_result          jsonb,
  parsed              jsonb,
  error               text,
  imported_project_ids uuid[] default '{}',
  created_at          timestamptz not null default now(),
  updated_at          timestamptz not null default now()
);

-- ---------- budget rollup views ----------
create or replace view forest.v_subproject_budget as
select
  sp.id as subproject_id,
  sp.project_id,
  coalesce(sp.sanctioned, (select coalesce(sum(w.amount),0) from forest.works w where w.subproject_id = sp.id)) as sanctioned,
  coalesce((select sum(v.total_amount) from forest.vouchers v
            where v.subproject_id = sp.id and v.status <> 'returned'),0) as disbursed
from forest.subprojects sp;

create or replace view forest.v_project_budget as
select
  p.id as project_id,
  coalesce(sum(b.sanctioned),0) as sanctioned,
  coalesce(sum(b.disbursed),0)  as disbursed
from forest.projects p
left join forest.v_subproject_budget b on b.project_id = p.id
group by p.id;
