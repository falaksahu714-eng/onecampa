-- FULL MIGRATION (fresh install). Run once, then expose schema 'forest' in Settings → API.

-- ============================================================
-- Forest Finance — production schema (Kawardha first, multi-division ready)
-- Schema: forest   (must be added to Settings → API → Exposed schemas)
-- ============================================================
create schema if not exists forest;
set search_path = forest, public;

create extension if not exists pgcrypto;  -- gen_random_uuid()

-- ---------- enums ----------
do $$ begin
  create type forest.role_enum        as enum ('admin','dfo','range_maker','range_checker','super_admin','ceo_campa','ccf');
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
create index if not exists idx_vouchers_subproject on forest.vouchers(subproject_id);
create index if not exists idx_vouchers_project    on forest.vouchers(project_id);
create index if not exists idx_works_subproject    on forest.works(subproject_id);
create index if not exists idx_works_project       on forest.works(project_id);
create index if not exists idx_subprojects_project on forest.subprojects(project_id);
create index if not exists idx_projects_div_range  on forest.projects(division_id, range_id);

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
  coalesce((select coalesce(sum(b.sanctioned), 0)
            from forest.v_subproject_budget b where b.project_id = p.id), 0) as sanctioned,
  coalesce((select coalesce(sum(b.disbursed), 0)
            from forest.v_subproject_budget b where b.project_id = p.id), 0)
  + coalesce((select sum(v.total_amount) from forest.vouchers v
              where v.project_id = p.id and v.subproject_id is null and v.status <> 'returned'), 0) as disbursed
from forest.projects p;


-- ============================================================
-- Forest Finance — RLS helpers, policies, approval RPCs, public status RPC
-- ============================================================
set search_path = forest, public;

-- ---------- helper functions (SECURITY DEFINER, read profile) ----------
create or replace function forest.auth_role() returns forest.role_enum
  language sql stable security definer set search_path = forest, public as
$$ select role from forest.profiles where id = auth.uid() $$;

create or replace function forest.auth_division() returns uuid
  language sql stable security definer set search_path = forest, public as
$$ select division_id from forest.profiles where id = auth.uid() $$;

create or replace function forest.auth_range() returns uuid
  language sql stable security definer set search_path = forest, public as
$$ select range_id from forest.profiles where id = auth.uid() $$;

create or replace function forest.is_admin() returns boolean
  language sql stable security definer set search_path = forest, public as
$$ select coalesce(forest.auth_role() = 'admin', false) $$;

-- ---------- enable RLS everywhere ----------
do $$
declare t text;
begin
  for t in select unnest(array[
    'divisions','sub_divisions','ranges','beats','circles','compartments','sor_rates',
    'profiles','projects','subprojects','works','vouchers','voucher_counters',
    'sanction_letters','sanction_rows','tracker_tasks','tracker_status','extraction_jobs'
  ]) loop
    execute format('alter table forest.%I enable row level security', t);
  end loop;
end $$;

-- ---------- profiles ----------
drop policy if exists profiles_sel on forest.profiles;
create policy profiles_sel on forest.profiles for select using (
  id = auth.uid() or forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists profiles_upd_self on forest.profiles;
create policy profiles_upd_self on forest.profiles for update using (id = auth.uid());
drop policy if exists profiles_admin_all on forest.profiles;
create policy profiles_admin_all on forest.profiles for all using (forest.is_admin()) with check (forest.is_admin());
-- NOTE: role/scope columns are admin-only — guarded by trigger below.

create or replace function forest.guard_profile_privilege()
returns trigger language plpgsql security definer set search_path = forest, public as $$
begin
  -- auth.uid() is null for service-role / seed / SECURITY DEFINER paths → allow those
  if auth.uid() is not null and not forest.is_admin() then
    if new.role <> old.role or new.division_id is distinct from old.division_id
       or new.range_id is distinct from old.range_id or new.is_active <> old.is_active then
      raise exception 'Only an admin can change role/scope/active';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_profile on forest.profiles;
create trigger guard_profile before update on forest.profiles
  for each row execute function forest.guard_profile_privilege();

-- ---------- org / reference tables: division-wide read, admin write ----------
-- circles is handled separately (it has no division_id column).
do $$
declare t text;
begin
  for t in select unnest(array['divisions','sub_divisions','ranges','beats','compartments','sor_rates']) loop
    execute format('drop policy if exists %I_sel on forest.%I', t, t);
    -- divisions has no division_id column of its own → compare id
    if t = 'divisions' then
      execute format($p$create policy %I_sel on forest.%I for select using (forest.is_admin() or id = forest.auth_division())$p$, t, t);
    else
      execute format($p$create policy %I_sel on forest.%I for select using (forest.is_admin() or division_id = forest.auth_division())$p$, t, t);
    end if;
    execute format('drop policy if exists %I_admin on forest.%I', t, t);
    execute format($p$create policy %I_admin on forest.%I for all using (forest.is_admin()) with check (forest.is_admin())$p$, t, t);
  end loop;
end $$;

-- circles (no division_id): read if its beat is in the user's division; admin writes.
drop policy if exists circles_sel on forest.circles;
create policy circles_sel on forest.circles for select using (
  forest.is_admin() or exists (
    select 1 from forest.beats b where b.id = circles.beat_id and b.division_id = forest.auth_division()
  )
);
drop policy if exists circles_admin on forest.circles;
create policy circles_admin on forest.circles for all using (forest.is_admin()) with check (forest.is_admin());

-- ---------- projects / subprojects / works ----------
-- SELECT: division-wide. WRITE: DFO/admin anywhere in division, maker only own range.
drop policy if exists projects_sel on forest.projects;
create policy projects_sel on forest.projects for select using (
  forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists projects_write on forest.projects;
create policy projects_write on forest.projects for all using (
  forest.is_admin()
  or (division_id = forest.auth_division() and (forest.auth_role() = 'dfo' or range_id = forest.auth_range()))
) with check (
  forest.is_admin()
  or (division_id = forest.auth_division() and (forest.auth_role() = 'dfo' or range_id = forest.auth_range()))
);

drop policy if exists subprojects_sel on forest.subprojects;
create policy subprojects_sel on forest.subprojects for select using (
  forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists subprojects_write on forest.subprojects;
create policy subprojects_write on forest.subprojects for all using (
  forest.is_admin() or division_id = forest.auth_division()
) with check (
  forest.is_admin() or division_id = forest.auth_division()
);

drop policy if exists works_sel on forest.works;
create policy works_sel on forest.works for select using (
  forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists works_write on forest.works;
create policy works_write on forest.works for all using (
  forest.is_admin() or division_id = forest.auth_division()
) with check (
  forest.is_admin() or division_id = forest.auth_division()
);

-- ---------- vouchers: division-wide read; writes only via RPCs ----------
drop policy if exists vouchers_sel on forest.vouchers;
create policy vouchers_sel on forest.vouchers for select using (
  forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists vouchers_admin on forest.vouchers;
create policy vouchers_admin on forest.vouchers for all using (forest.is_admin()) with check (forest.is_admin());
-- (no INSERT/UPDATE policy for non-admins → the SECURITY DEFINER RPCs below are the only write path)

-- voucher_counters: no direct access (RPC only)
drop policy if exists counters_admin on forest.voucher_counters;
create policy counters_admin on forest.voucher_counters for all using (forest.is_admin()) with check (forest.is_admin());

-- ---------- sanctions: division read; write dfo/admin ----------
drop policy if exists sanctions_sel on forest.sanction_letters;
create policy sanctions_sel on forest.sanction_letters for select using (
  forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists sanctions_write on forest.sanction_letters;
create policy sanctions_write on forest.sanction_letters for all using (
  forest.is_admin() or (division_id = forest.auth_division() and forest.auth_role() = 'dfo')
) with check (
  forest.is_admin() or (division_id = forest.auth_division() and forest.auth_role() = 'dfo')
);
drop policy if exists sanction_rows_all on forest.sanction_rows;
create policy sanction_rows_all on forest.sanction_rows for all using (
  exists (select 1 from forest.sanction_letters s where s.id = sanction_rows.sanction_id
          and (forest.is_admin() or s.division_id = forest.auth_division()))
) with check (
  exists (select 1 from forest.sanction_letters s where s.id = sanction_rows.sanction_id
          and (forest.is_admin() or (s.division_id = forest.auth_division() and forest.auth_role() = 'dfo')))
);

-- ---------- tracker: division read; any profile in division writes ----------
drop policy if exists tracker_tasks_all on forest.tracker_tasks;
create policy tracker_tasks_all on forest.tracker_tasks for all using (
  forest.is_admin() or division_id = forest.auth_division()
) with check (
  forest.is_admin() or division_id = forest.auth_division()
);
drop policy if exists tracker_status_all on forest.tracker_status;
create policy tracker_status_all on forest.tracker_status for all using (
  forest.is_admin() or division_id = forest.auth_division()
) with check (
  forest.is_admin() or division_id = forest.auth_division()
);

-- ---------- extraction jobs: own or admin ----------
drop policy if exists jobs_all on forest.extraction_jobs;
create policy jobs_all on forest.extraction_jobs for all using (
  forest.is_admin() or created_by = auth.uid()
) with check (
  forest.is_admin() or created_by = auth.uid()
);

-- ============================================================
-- Approval-chain RPCs (SECURITY DEFINER; the only voucher write path for officers)
-- ============================================================

-- next challan number for a division+year: VCH-<CODE>-<YEAR>-NNNN
create or replace function forest.next_challan_no(p_division uuid, p_year text)
returns text language plpgsql security definer set search_path = forest, public as $$
declare n int; code text;
begin
  insert into forest.voucher_counters(division_id, year, last_no)
  values (p_division, p_year, 1)
  on conflict (division_id, year) do update set last_no = forest.voucher_counters.last_no + 1
  returning last_no into n;
  select coalesce(code, 'DIV') into code from forest.divisions where id = p_division;
  return 'VCH-' || upper(coalesce(code,'DIV')) || '-' || p_year || '-' || lpad(n::text, 4, '0');
end $$;

-- RAISE
create or replace function forest.raise_voucher(payload jsonb)
returns forest.vouchers language plpgsql security definer set search_path = forest, public as $$
declare
  me forest.profiles; v forest.vouchers; yr text; cn text; rng uuid;
begin
  select * into me from forest.profiles where id = auth.uid();
  if me is null then raise exception 'No profile'; end if;
  if me.role not in ('range_maker','dfo','admin') then raise exception 'Not permitted to raise'; end if;

  rng := coalesce((payload->>'range_id')::uuid, me.range_id);
  if me.role = 'range_maker' and rng is distinct from me.range_id then
    raise exception 'Makers can only raise for their own range';
  end if;

  yr := coalesce(payload->>'year', to_char(now(),'YYYY'));
  cn := forest.next_challan_no(me.division_id, yr);

  insert into forest.vouchers(
    challan_no, division_id, range_id, project_id, subproject_id, work_id, project_name,
    head_of_service, payee_name, payee_contact, work_from, work_to, particulars,
    labour_mandays, labour_rate, labour_amount, total_amount, amount_words,
    status, raised_by, raised_at
  ) values (
    cn, me.division_id, rng,
    nullif(payload->>'project_id','')::uuid, nullif(payload->>'subproject_id','')::uuid, nullif(payload->>'work_id','')::uuid,
    payload->>'project_name', payload->>'head_of_service', payload->>'payee_name', payload->>'payee_contact',
    nullif(payload->>'work_from','')::date, nullif(payload->>'work_to','')::date,
    coalesce(payload->'particulars','[]'::jsonb),
    nullif(payload->>'labour_mandays','')::numeric, nullif(payload->>'labour_rate','')::numeric, nullif(payload->>'labour_amount','')::numeric,
    coalesce((payload->>'total_amount')::numeric,0), payload->>'amount_words',
    'raised', auth.uid(), now()
  ) returning * into v;
  return v;
end $$;

-- EDIT (while raised, by the raising range's maker or dfo/admin)
create or replace function forest.edit_voucher(p_id uuid, payload jsonb)
returns forest.vouchers language plpgsql security definer set search_path = forest, public as $$
declare me forest.profiles; v forest.vouchers;
begin
  select * into me from forest.profiles where id = auth.uid();
  select * into v from forest.vouchers where id = p_id;
  if v is null then raise exception 'Voucher not found'; end if;
  if v.division_id <> me.division_id and not forest.is_admin() then raise exception 'Out of scope'; end if;
  if v.status <> 'raised' then raise exception 'Only a raised voucher can be edited'; end if;
  if me.role = 'range_maker' and v.range_id is distinct from me.range_id then raise exception 'Not your range'; end if;

  update forest.vouchers set
    project_id = nullif(payload->>'project_id','')::uuid,
    subproject_id = nullif(payload->>'subproject_id','')::uuid,
    work_id = nullif(payload->>'work_id','')::uuid,
    project_name = payload->>'project_name',
    head_of_service = payload->>'head_of_service',
    payee_name = coalesce(payload->>'payee_name', payee_name),
    payee_contact = payload->>'payee_contact',
    work_from = nullif(payload->>'work_from','')::date,
    work_to = nullif(payload->>'work_to','')::date,
    particulars = coalesce(payload->'particulars', particulars),
    labour_mandays = nullif(payload->>'labour_mandays','')::numeric,
    labour_rate = nullif(payload->>'labour_rate','')::numeric,
    labour_amount = nullif(payload->>'labour_amount','')::numeric,
    total_amount = coalesce((payload->>'total_amount')::numeric, total_amount),
    amount_words = payload->>'amount_words'
  where id = p_id returning * into v;
  return v;
end $$;

-- CERTIFY (raised → certified; range_checker of that range, or dfo)
create or replace function forest.certify_voucher(p_id uuid)
returns forest.vouchers language plpgsql security definer set search_path = forest, public as $$
declare me forest.profiles; v forest.vouchers;
begin
  select * into me from forest.profiles where id = auth.uid();
  select * into v from forest.vouchers where id = p_id;
  if v is null then raise exception 'Voucher not found'; end if;
  if v.status <> 'raised' then raise exception 'Only a raised voucher can be certified'; end if;
  if not (forest.is_admin()
          or (me.role = 'dfo' and me.division_id = v.division_id)
          or (me.role = 'range_checker' and me.range_id = v.range_id)) then
    raise exception 'Not permitted to certify';
  end if;
  update forest.vouchers set status='certified', certified_by=auth.uid(), certified_at=now(), return_remark=null
    where id = p_id returning * into v;
  return v;
end $$;

-- PASS (certified → passed; dfo of division)
create or replace function forest.pass_voucher(p_id uuid)
returns forest.vouchers language plpgsql security definer set search_path = forest, public as $$
declare me forest.profiles; v forest.vouchers;
begin
  select * into me from forest.profiles where id = auth.uid();
  select * into v from forest.vouchers where id = p_id;
  if v is null then raise exception 'Voucher not found'; end if;
  if v.status <> 'certified' then raise exception 'Only a certified voucher can be passed'; end if;
  if not (forest.is_admin() or (me.role='dfo' and me.division_id = v.division_id)) then
    raise exception 'Only the DFO can pass & disburse';
  end if;
  update forest.vouchers set status='passed', passed_by=auth.uid(), passed_at=now()
    where id = p_id returning * into v;
  return v;
end $$;

-- RETURN (any active → returned/raised; dfo or admin)
create or replace function forest.return_voucher(p_id uuid, remark text)
returns forest.vouchers language plpgsql security definer set search_path = forest, public as $$
declare me forest.profiles; v forest.vouchers;
begin
  select * into me from forest.profiles where id = auth.uid();
  select * into v from forest.vouchers where id = p_id;
  if v is null then raise exception 'Voucher not found'; end if;
  if not (forest.is_admin()
          or (me.role='dfo' and me.division_id = v.division_id)
          or (me.role='range_checker' and me.range_id = v.range_id)) then
    raise exception 'Not permitted to return';
  end if;
  update forest.vouchers set status='raised', return_remark=remark,
    certified_by=null, certified_at=null, passed_by=null, passed_at=null
    where id = p_id returning * into v;
  return v;
end $$;

grant execute on function forest.raise_voucher(jsonb), forest.edit_voucher(uuid,jsonb),
  forest.certify_voucher(uuid), forest.pass_voucher(uuid), forest.return_voucher(uuid,text)
  to authenticated;

-- ============================================================
-- Public voucher status RPC (safe fields only; granted to anon)
-- ============================================================
create or replace function forest.voucher_status(p_id uuid)
returns jsonb language plpgsql security definer set search_path = forest, public as $$
declare v forest.vouchers; rn text; safe_particulars jsonb;
begin
  select * into v from forest.vouchers where id = p_id;
  if v is null then return null; end if;
  select name into rn from forest.ranges where id = v.range_id;
  select coalesce(jsonb_agg(jsonb_build_object('desc', p->>'desc', 'qty', p->'qty', 'amount', p->'amount')), '[]'::jsonb)
    into safe_particulars from jsonb_array_elements(v.particulars) p;
  return jsonb_build_object(
    'challan_no', v.challan_no,
    'payee_name', v.payee_name,
    'head_of_service', v.head_of_service,
    'range_name', rn,
    'total_amount', v.total_amount,
    'amount_words', v.amount_words,
    'status', v.status,
    'return_remark', v.return_remark,
    'particulars', safe_particulars,
    'raised_at', v.raised_at,
    'certified_at', v.certified_at,
    'passed_at', v.passed_at
  );
end $$;

grant execute on function forest.voucher_status(uuid) to anon, authenticated;
grant usage on schema forest to anon, authenticated;


-- ============================================================
-- Forest Finance — switch to a self-contained forest.users table
-- (no Supabase Auth / auth.users / profiles). Authorization is enforced
-- server-side in the Next.js app using a service-role client.
-- Run AFTER 0001 + 0002.
-- ============================================================
set search_path = forest, public;

-- 1. combined user + role table -------------------------------------------
create table if not exists forest.users (
  id                   uuid primary key default gen_random_uuid(),
  full_name            text not null default '',
  email                text unique not null,
  phone                text,
  password_hash        text not null,
  role                 forest.role_enum not null default 'range_maker',
  division_id          uuid references forest.divisions(id),
  range_id             uuid references forest.ranges(id),
  is_active            boolean not null default true,
  must_change_password boolean not null default true,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now()
);
create index if not exists idx_users_email on forest.users(lower(email));

-- 2. remove the Supabase-Auth trigger + profiles machinery ------------------
drop trigger if exists on_auth_user_created on auth.users;
drop function if exists forest.handle_new_user();

-- approval RPCs + public status RPC (logic moves to server actions)
drop function if exists forest.raise_voucher(jsonb);
drop function if exists forest.edit_voucher(uuid, jsonb);
drop function if exists forest.certify_voucher(uuid);
drop function if exists forest.pass_voucher(uuid);
drop function if exists forest.return_voucher(uuid, text);
drop function if exists forest.voucher_status(uuid);

-- helper fns — CASCADE also drops every RLS policy that referenced them
drop function if exists forest.is_admin() cascade;
drop function if exists forest.auth_role() cascade;
drop function if exists forest.auth_division() cascade;
drop function if exists forest.auth_range() cascade;

-- profiles + its guard
drop trigger if exists guard_profile on forest.profiles;
drop function if exists forest.guard_profile_privilege();
drop table if exists forest.profiles cascade;

-- any leftover auth.uid()-based policies
drop policy if exists jobs_all on forest.extraction_jobs;

-- 3. drop every FK from forest.* that pointed at auth.* ----------------------
--    (created_by / raised_by / certified_by / passed_by / updated_by columns
--     stay as plain uuid, now referencing forest.users at the app layer)
do $$
declare r record;
begin
  for r in
    select c.conrelid::regclass as tbl, c.conname
    from pg_constraint c
    join pg_namespace n on n.oid = c.connamespace
    join pg_class cf on cf.oid = c.confrelid
    join pg_namespace nf on nf.oid = cf.relnamespace
    where c.contype = 'f' and n.nspname = 'forest' and nf.nspname = 'auth'
  loop
    execute format('alter table %s drop constraint %I', r.tbl, r.conname);
  end loop;
end $$;

-- 4. RLS stays ENABLED with no policies → denies anon/authenticated.
--    The app only ever reads/writes via the service-role client (bypasses RLS),
--    so this is deny-by-default for any direct API access. next_challan_no()
--    from 0002 is retained (no auth dependency) for atomic challan numbering.

-- 5. unique division code (seed upserts on it) -----------------------------
do $$ begin
  alter table forest.divisions add constraint divisions_code_key unique (code);
exception when duplicate_table or duplicate_object then null; end $$;

-- convenience: keep updated_at fresh on users
create or replace function forest.touch_updated_at()
returns trigger language plpgsql as $$
begin new.updated_at = now(); return new; end $$;
drop trigger if exists users_touch on forest.users;
create trigger users_touch before update on forest.users
  for each row execute function forest.touch_updated_at();

-- ===== 0004: super_admin role =====
-- Global super-admin role.
-- Adds a cross-division 'super_admin' to the role enum. A super_admin row has
-- division_id = null and range_id = null; the app grants it admin powers on the
-- division it is currently "operating on" (see src/lib/auth.ts activeDivisionId).
--
-- Apply this in the Supabase SQL editor BEFORE seeding a super_admin and BEFORE
-- deploying the app build that references the new role.

alter type forest.role_enum add value if not exists 'super_admin';

-- ===== Expose the `forest` schema to PostgREST (so the API can see it) =====
-- Preserves the project's existing exposed schemas and adds `forest`.
alter role authenticator set pgrst.db_schemas = 'public, graphql_public, ca_ledger, forest';
notify pgrst, 'reload config';
