-- Clarifications gain an 'answered' state: open (awaiting the audience) → answered
-- (audience responded, back to the author) → resolved. Relax the status CHECK.
--
-- Apply in the Supabase SQL editor.

alter table forest.clarifications drop constraint if exists clarifications_status_check;
alter table forest.clarifications add constraint clarifications_status_check
  check (status in ('open','answered','resolved'));

notify pgrst, 'reload config';
