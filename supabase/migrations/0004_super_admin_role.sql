-- Global super-admin role.
-- Adds a cross-division 'super_admin' to the role enum. A super_admin row has
-- division_id = null and range_id = null; the app grants it admin powers on the
-- division it is currently "operating on" (see src/lib/auth.ts activeDivisionId).
--
-- Apply this in the Supabase SQL editor BEFORE seeding a super_admin and BEFORE
-- deploying the app build that references the new role.

alter type forest.role_enum add value if not exists 'super_admin';
