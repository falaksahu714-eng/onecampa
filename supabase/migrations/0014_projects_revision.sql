-- Fresh / Revised project uploads. A "revised" import links to the project it supersedes
-- (revised_from) and archives the old one, so superseded projects drop out of active views
-- but stay queryable for the audit log.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

alter table forest.projects
  add column if not exists import_status text check (import_status in ('fresh','revised')) default 'fresh',
  add column if not exists revised_from  uuid references forest.projects(id) on delete set null,
  add column if not exists archived      boolean not null default false;

create index if not exists idx_projects_div_archived on forest.projects(division_id, archived);

notify pgrst, 'reload config';
