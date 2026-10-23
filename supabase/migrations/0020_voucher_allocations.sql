-- Multi-project vouchers: one voucher can be split/allocated across several projects,
-- subprojects or works. Disbursed/budget is now computed from these allocation rows.
-- Backfills one allocation per existing linked voucher so nothing changes for single-project ones.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

create table if not exists forest.voucher_allocations (
  id            uuid primary key default gen_random_uuid(),
  voucher_id    uuid not null references forest.vouchers(id) on delete cascade,
  project_id    uuid references forest.projects(id) on delete set null,
  subproject_id uuid references forest.subprojects(id) on delete set null,
  work_id       uuid references forest.works(id) on delete set null,
  amount        numeric not null check (amount >= 0),
  created_at    timestamptz not null default now()
);
create index if not exists idx_valloc_voucher    on forest.voucher_allocations(voucher_id);
create index if not exists idx_valloc_project     on forest.voucher_allocations(project_id);
create index if not exists idx_valloc_subproject  on forest.voucher_allocations(subproject_id);
create index if not exists idx_valloc_work        on forest.voucher_allocations(work_id);

alter table forest.voucher_allocations enable row level security;
grant all privileges on forest.voucher_allocations to service_role;

-- backfill: one allocation per already-linked voucher (= its full total)
insert into forest.voucher_allocations (voucher_id, project_id, subproject_id, work_id, amount)
select v.id, v.project_id, v.subproject_id, v.work_id, coalesce(v.total_amount, 0)
from forest.vouchers v
where (v.project_id is not null or v.subproject_id is not null or v.work_id is not null)
  and not exists (select 1 from forest.voucher_allocations a where a.voucher_id = v.id);

-- recompute the budget views from allocations (excluding returned/cancelled vouchers)
create or replace view forest.v_subproject_budget as
select
  sp.id as subproject_id,
  sp.project_id,
  coalesce(sp.sanctioned, (select coalesce(sum(w.amount),0) from forest.works w where w.subproject_id = sp.id)) as sanctioned,
  coalesce((select sum(a.amount) from forest.voucher_allocations a
            join forest.vouchers v on v.id = a.voucher_id
            where a.subproject_id = sp.id and v.status not in ('returned','cancelled')),0) as disbursed
from forest.subprojects sp;

create or replace view forest.v_project_budget as
select
  p.id as project_id,
  coalesce((select coalesce(sum(b.sanctioned), 0)
            from forest.v_subproject_budget b where b.project_id = p.id), 0) as sanctioned,
  coalesce((select coalesce(sum(b.disbursed), 0)
            from forest.v_subproject_budget b where b.project_id = p.id), 0)
  + coalesce((select sum(a.amount) from forest.voucher_allocations a
              join forest.vouchers v on v.id = a.voucher_id
              where a.project_id = p.id and a.subproject_id is null and v.status not in ('returned','cancelled')), 0) as disbursed
from forest.projects p;

notify pgrst, 'reload config';
