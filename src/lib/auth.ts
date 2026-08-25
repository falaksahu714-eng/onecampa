import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession, type Session } from "@/lib/session";
import { db } from "@/lib/db";
import type { Role } from "@/lib/types";

/** Current session from the signed cookie, or null. */
export async function getSession(): Promise<Session | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token);
}

/** Require a session; redirect to /login otherwise. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/** Require one of the given roles; bounce to the app home otherwise. */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const s = await requireSession();
  if (!roles.includes(s.role)) redirect("/finance/dashboard");
  return s;
}

/** Approval-chain permission gate (mirrors katghora can()). */
export function can(role: Role, action: "raise" | "certify" | "pass" | "track"): boolean {
  if (role === "admin") return true;
  if (action === "raise") return role === "range_maker" || role === "dfo";
  if (action === "certify") return role === "range_checker" || role === "dfo";
  if (action === "pass") return role === "dfo";
  if (action === "track") return true;
  return false;
}

// back-compat alias used by the app layout
export const requireProfile = requireSession;

/**
 * The set of range_ids a user may access, or null = the whole division.
 * - DFO / Admin        → null (all ranges)
 * - Maker (RFO)        → their single range
 * - Checker (SDO)      → ALL ranges in their sub-division (an SDO oversees 2-3 ranges)
 */
export async function scopeRangeIds(session: Session | null): Promise<string[] | null> {
  if (!session) return [];
  if (session.role === "admin" || session.role === "dfo") return null;
  if (session.role === "range_maker") return session.range_id ? [session.range_id] : [];
  // range_checker → sub-division's ranges
  if (session.role === "range_checker") {
    if (!session.range_id) return [];
    const supabase = db();
    const { data: r } = await supabase.from("ranges").select("sub_division_id").eq("id", session.range_id).maybeSingle();
    if (!r?.sub_division_id) return [session.range_id];
    const { data: rs } = await supabase.from("ranges").select("id").eq("sub_division_id", r.sub_division_id);
    return (rs ?? []).map((x: any) => x.id);
  }
  return [];
}
