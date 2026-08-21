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
