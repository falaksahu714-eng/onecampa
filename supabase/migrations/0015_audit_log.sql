-- Activity / audit log. Records project edits, PDF uploads (fresh/revised + supersede) and
-- every voucher action, with actor + before/after changes, scoped per division.
--
-- Apply in the Supabase SQL editor. No enum changes, so it runs as a single block.

create table if not exists forest.audit_log (
  id          uuid primary key default gen_random_uuid(),
  division_id uuid not null references forest.divisions(id) on delete cascade,
  actor_id    uuid references forest.users(id) on delete set null,
  actor_name  text,
  action      text not null,          -- e.g. project_updated, pdf_uploaded, voucher_cancelled
  entity_type text not null,          -- project | subproject | work | voucher | pdf_import
  entity_id   uuid,
  entity_name text,                   -- human label (project/voucher name or challan_no)
  changes     jsonb,                  -- { old: {...}, new: {...} } for updates
  metadata    jsonb,                  -- { import_status, source_pdf, supersedes, reason, ... }
  created_at  timestamptz not null default now()
);

create index if not exists idx_audit_log_division_created on forest.audit_log(division_id, created_at desc);
create index if not exists idx_audit_log_entity on forest.audit_log(entity_type, entity_id);

-- deny-by-default (service-role client bypasses RLS; the app is the only path)
alter table forest.audit_log enable row level security;

grant all privileges on forest.audit_log to service_role;

notify pgrst, 'reload config';
