import { cache } from "react";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, cookieOptions, verifySession, type Session } from "@/lib/session";
import { db } from "@/lib/db";
import type { Role } from "@/lib/types";

/** Cookie holding the division a super_admin / executive is currently viewing. */
export const ACTIVE_DIVISION_COOKIE = "ff_active_division";

/** CAMPA executives (CEO CAMPA, CCF) — cross-division but strictly read-only. */
export function isExec(role: Role): boolean {
  return role === "ceo_campa" || role === "ccf";
}
/** Roles that view every division and pick the active one via cookie (no fixed division). */
export function isGlobalDivisionRole(role: Role): boolean {
  return role === "super_admin" || isExec(role);
}

/** Current session from the signed cookie, or null. Request-cached so repeated
 *  getSession() calls within one request verify the JWT only once. */
export const getSession = cache(async (): Promise<Session | null> => {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return verifySession(token);
});

/** Require a session; redirect to /login otherwise. */
export async function requireSession(): Promise<Session> {
  const s = await getSession();
  if (!s) redirect("/login");
  return s;
}

/**
 * Require one of the given roles; bounce to the app home otherwise.
 * A super_admin is a universal pass — it satisfies any role requirement.
 */
export async function requireRole(...roles: Role[]): Promise<Session> {
  const s = await requireSession();
  if (!(roles.includes(s.role) || s.role === "super_admin")) redirect("/finance/dashboard");
  return s;
}

/** Approval-chain permission gate (mirrors katghora can()). */
export function can(role: Role, action: "raise" | "certify" | "pass" | "track"): boolean {
  if (role === "super_admin" || role === "admin") return true;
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
export const scopeRangeIds = cache(async (session: Session | null): Promise<string[] | null> => {
  if (!session) return [];
  if (session.role === "super_admin" || session.role === "admin" || session.role === "dfo" || isExec(session.role)) return null;
  if (session.role === "range_maker") return session.range_id ? [session.range_id] : [];
  // range_checker → ALL ranges in their sub-division. One query (all ranges in the division),
  // then filter by the checker's own sub-division — avoids the previous two-round-trip lookup.
  if (session.role === "range_checker") {
    if (!session.range_id) return [];
    const { data: ranges } = await db().from("ranges").select("id,sub_division_id").eq("division_id", session.division_id ?? "");
    const mine = (ranges ?? []).find((r: any) => r.id === session.range_id);
    if (!mine?.sub_division_id) return [session.range_id];
    return (ranges ?? []).filter((r: any) => r.sub_division_id === mine.sub_division_id).map((r: any) => r.id);
  }
  return [];
});

/**
 * The division a request operates against.
 * - Every role except super_admin → their own `division_id` (behaviour identical to before).
 * - super_admin → the `ff_active_division` cookie, or `null` if none is selected.
 * Callers MUST treat `null` as "no access" (reads match zero rows via `?? ""`, writes must throw).
 */
export async function activeDivisionId(session: Session | null): Promise<string | null> {
  if (!session) return null;
  if (!isGlobalDivisionRole(session.role)) return session.division_id;
  const store = await cookies();
  return store.get(ACTIVE_DIVISION_COOKIE)?.value ?? null;
}

/** Active division for WRITE paths — never lets a null division reach an insert/update. */
export async function requireActiveDivision(session: Session): Promise<string> {
  const id = await activeDivisionId(session);
  if (!id) throw new Error("No active division selected.");
  return id;
}

/** Set the active division for a super_admin / executive. Validates the id exists. */
export async function setActiveDivision(divisionId: string): Promise<void> {
  await requireRole("super_admin", "ceo_campa", "ccf");
  const { data } = await db().from("divisions").select("id").eq("id", divisionId).maybeSingle();
  if (!data) throw new Error("Unknown division.");
  const store = await cookies();
  store.set(ACTIVE_DIVISION_COOKIE, divisionId, cookieOptions);
}
