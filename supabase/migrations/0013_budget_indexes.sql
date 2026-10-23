-- Exclude 'cancelled' (as well as 'returned') vouchers from disbursed, and add indexes that
-- speed the budget-view aggregations run on every projects/vouchers page load.
--
-- Run AFTER 0012 (the 'cancelled' enum value must already exist and be committed).

create or replace view forest.v_subproject_budget as
select
  sp.id as subproject_id,
  sp.project_id,
  coalesce(sp.sanctioned, (select coalesce(sum(w.amount),0) from forest.works w where w.subproject_id = sp.id)) as sanctioned,
  coalesce((select sum(v.total_amount) from forest.vouchers v
            where v.subproject_id = sp.id and v.status not in ('returned','cancelled')),0) as disbursed
from forest.subprojects sp;

create or replace view forest.v_project_budget as
select
  p.id as project_id,
  coalesce((select coalesce(sum(b.sanctioned), 0)
            from forest.v_subproject_budget b where b.project_id = p.id), 0) as sanctioned,
  coalesce((select coalesce(sum(b.disbursed), 0)
            from forest.v_subproject_budget b where b.project_id = p.id), 0)
  + coalesce((select sum(v.total_amount) from forest.vouchers v
              where v.project_id = p.id and v.subproject_id is null and v.status not in ('returned','cancelled')), 0) as disbursed
from forest.projects p;

-- indexes for the per-subproject / per-project voucher-sum aggregations and work rollups
create index if not exists idx_vouchers_subproject_status on forest.vouchers(subproject_id, status);
create index if not exists idx_vouchers_project_status    on forest.vouchers(project_id, status);
create index if not exists idx_works_subproject_amount    on forest.works(subproject_id);

notify pgrst, 'reload config';
