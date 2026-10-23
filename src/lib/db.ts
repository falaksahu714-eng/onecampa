import { createClient } from "@supabase/supabase-js";

const SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest";

function make() {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!key) throw new Error("SUPABASE_SERVICE_ROLE_KEY is not set");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    db: { schema: SCHEMA },
    auth: { autoRefreshToken: false, persistSession: false },
  });
}

// Reuse one service-role client for the whole server process instead of creating a
// fresh client (and connection-pool entry) on every db() call. The service-role client
// is stateless, so a module-level singleton is safe and avoids per-request overhead.
let _client: ReturnType<typeof make> | undefined;

/**
 * Service-role Supabase client (bypasses RLS). SERVER-ONLY.
 * This is the single data client for the app — all reads/writes go through
 * the server layer, where authorization (role + scope) is enforced in code.
 * Never import into a Client Component.
 */
export function db() {
  return (_client ??= make());
}
