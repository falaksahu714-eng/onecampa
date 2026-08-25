import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { SESSION_COOKIE, verifySession, type Session } from "@/lib/session";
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
 * The range_id a user is restricted to, or null if they see the whole division.
 * Makers/Checkers are scoped to their own range; DFO/Admin see everything.
 */
export function scopeRange(session: Session | null): string | null {
  if (!session) return null;
  if (session.role === "range_maker" || session.role === "range_checker") return session.range_id;
  return null;
}
