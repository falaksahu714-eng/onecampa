-- Grant the Supabase service_role full access to the forest schema.
-- The app + all scripts use the service-role client (bypasses RLS); without these
-- grants PostgREST returns 42501 "permission denied for schema forest".
grant usage on schema forest to service_role;
grant all privileges on all tables    in schema forest to service_role;
grant all privileges on all sequences in schema forest to service_role;
grant all privileges on all routines  in schema forest to service_role;
alter default privileges in schema forest grant all on tables    to service_role;
alter default privileges in schema forest grant all on sequences to service_role;
alter default privileges in schema forest grant all on routines  to service_role;
notify pgrst, 'reload config';
