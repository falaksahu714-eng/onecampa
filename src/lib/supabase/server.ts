import { cookies } from "next/headers";
import { createServerClient } from "@supabase/ssr";

const SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest";

/**
 * RLS-scoped Supabase client for Server Components, Server Actions and Route Handlers.
 * Reads the user session from cookies, so every query runs as the signed-in user.
 */
export async function createClient() {
  const cookieStore = await cookies();
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      db: { schema: SCHEMA },
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            );
          } catch {
            // called from a Server Component — safe to ignore, middleware refreshes the session
          }
        },
      },
    }
  );
}
