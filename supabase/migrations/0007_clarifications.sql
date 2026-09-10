-- Clarification threads ("pipeline chat"): officers raise a question about a specific
-- project (or a general/division-wide thread) and choose the audience who may see it.
-- Per-thread audience; replies inherit it. Visibility & write rules are enforced in the
-- app (service-role client), so RLS stays deny-by-default like every other table.
--
-- audience[] holds any of: 'dfo','range','admin','exec' (see src/lib/clarify.ts).
--   - creator always sees & posts
--   - the project's range officers (Maker/Checker) always see their project's threads
--   - 'exec' (CEO CAMPA / CCF) is READ-ONLY
--
-- Apply in the Supabase SQL editor. No enum changes, so it can run as a single block.

create table if not exists forest.clarifications (
  id          uuid primary key default gen_random_uuid(),
  division_id uuid not null references forest.divisions(id) on delete cascade,
  project_id  uuid references forest.projects(id) on delete cascade,   -- null = general (division-wide)
  range_id    uuid references forest.ranges(id),                        -- the project's range (owner scope)
  subject     text not null,
  audience    text[] not null default '{}',
  status      text not null default 'open' check (status in ('open','resolved')),
  created_by  uuid not null references forest.users(id),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create table if not exists forest.clarification_messages (
  id               uuid primary key default gen_random_uuid(),
  clarification_id uuid not null references forest.clarifications(id) on delete cascade,
  sender_id        uuid not null references forest.users(id),
  body             text not null,
  created_at       timestamptz not null default now()
);

create index if not exists idx_clar_division on forest.clarifications(division_id);
create index if not exists idx_clar_project  on forest.clarifications(project_id);
create index if not exists idx_clar_updated  on forest.clarifications(updated_at desc);
create index if not exists idx_clarmsg_thread on forest.clarification_messages(clarification_id);

-- deny-by-default (service-role client bypasses RLS; app is the only path)
alter table forest.clarifications enable row level security;
alter table forest.clarification_messages enable row level security;

-- explicit grants (default privileges usually cover this, but be safe)
grant all privileges on forest.clarifications to service_role;
grant all privileges on forest.clarification_messages to service_role;

notify pgrst, 'reload config';
