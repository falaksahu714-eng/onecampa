import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Profile, Role } from "@/lib/types";

/** Return the signed-in user's profile, or null if not authenticated. */
export async function getProfile(): Promise<Profile | null> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, email, phone, role, division_id, range_id, is_active")
    .eq("id", user.id)
    .single();
  return (data as Profile) ?? null;
}

/** Require a signed-in, active profile; redirect to /login otherwise. */
export async function requireProfile(): Promise<Profile> {
  const profile = await getProfile();
  if (!profile) redirect("/login");
  if (!profile.is_active) redirect("/login?error=inactive");
  return profile;
}

/** Require one of the given roles; redirect to the app home otherwise. */
export async function requireRole(...roles: Role[]): Promise<Profile> {
  const profile = await requireProfile();
  if (!roles.includes(profile.role)) redirect("/finance/dashboard");
  return profile;
}

/** Mirrors katghora can(action) — permission gate for the approval chain. */
export function can(role: Role, action: "raise" | "certify" | "pass" | "track"): boolean {
  if (role === "admin") return true;
  if (action === "raise") return role === "range_maker" || role === "dfo";
  if (action === "certify") return role === "range_checker" || role === "dfo";
  if (action === "pass") return role === "dfo";
  if (action === "track") return true;
  return false;
}
