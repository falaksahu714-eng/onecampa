-- Executive read-only roles + budget-view fix + performance indexes.
--
-- 1) Two new cross-division, READ-ONLY roles for CAMPA leadership:
--      ceo_campa  — CEO, CAMPA
--      ccf        — Chief Conservator of Forests (head of CAMPA)
--    Like super_admin, their rows have division_id = null / range_id = null; the app
--    lets them view (never edit) every division and switch the active division via the
--    ff_active_division cookie (see src/lib/auth.ts isExec / activeDivisionId).
--
-- 2) Bug fix: vouchers linked to a project directly ("— whole project —", i.e.
--    subproject_id IS NULL) were never counted as "disbursed", so the amount released
--    never showed on the project. v_project_budget now also adds those.
--
-- 3) Indexes backing the correlated sub-queries in the budget views (were table scans).
--
-- Apply in the Supabase SQL editor BEFORE deploying the build that references these roles.
-- NOTE: `alter type ... add value` must be committed before the value is used, so run the
-- two ALTER TYPE statements on their own first, then the rest.

alter type forest.role_enum add value if not exists 'ceo_campa';
alter type forest.role_enum add value if not exists 'ccf';

-- ---------- budget rollup view: also count project-level (subproject-less) vouchers ----------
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

-- ---------- performance indexes for the budget-view sub-queries ----------
create index if not exists idx_vouchers_subproject on forest.vouchers(subproject_id);
create index if not exists idx_vouchers_project    on forest.vouchers(project_id);
create index if not exists idx_works_subproject    on forest.works(subproject_id);
create index if not exists idx_works_project       on forest.works(project_id);
create index if not exists idx_subprojects_project on forest.subprojects(project_id);
create index if not exists idx_projects_div_range  on forest.projects(division_id, range_id);
