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
