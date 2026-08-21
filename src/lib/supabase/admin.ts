import { createClient as createSupabaseClient } from "@supabase/supabase-js";

const SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest";

/**
 * Service-role Supabase client — bypasses RLS. SERVER-ONLY.
 * Use for admin user creation (auth.admin.createUser), seeding, and trusted
 * server-side writes. Never import this into a Client Component.
 */
export function createAdminClient() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createSupabaseClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    key,
    {
      db: { schema: SCHEMA },
      auth: { autoRefreshToken: false, persistSession: false },
    }
  );
}
