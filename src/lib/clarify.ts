import type { Role, ClarificationAudience } from "@/lib/types";

/** Audiences a thread-starter can address, in display order. */
export const CLARIFY_AUDIENCES: { value: ClarificationAudience; label: string }[] = [
  { value: "dfo", label: "DFO" },
  { value: "range", label: "Range officers (RFO/SDO)" },
  { value: "admin", label: "Admin" },
  { value: "exec", label: "CEO CAMPA / CCF (read-only)" },
];

/** CAMPA executives are read-only and cannot start or reply to clarifications. */
export function clarifyCanCreate(role: Role): boolean {
  return role !== "ceo_campa" && role !== "ccf";
}

/**
 * Can this user SEE a thread?  creator & super_admin always; the owning range officers
 * always see their project's threads; otherwise the thread's audience must include the
 * user's role bucket. `rangeScope` is scopeRangeIds() for the user (null = all ranges).
 */
export function clarifyCanView(opts: {
  role: Role;
  rangeScope: string[] | null;
  isCreator: boolean;
  audience: string[];
  threadRangeId: string | null;
  threadProjectId: string | null;
}): boolean {
  const { role, rangeScope, isCreator, audience, threadRangeId, threadProjectId } = opts;
  if (isCreator || role === "super_admin") return true;

  const inScope = rangeScope === null || (threadRangeId ? rangeScope.includes(threadRangeId) : false);
  const isRangeRole = role === "range_maker" || role === "range_checker";

  // owner: range officers always see their own project's threads
  if (threadProjectId && isRangeRole && inScope) return true;

  if (audience.includes("admin") && role === "admin") return true;
  if (audience.includes("dfo") && role === "dfo") return true;
  if (audience.includes("exec") && (role === "ceo_campa" || role === "ccf")) return true;
  if (audience.includes("range") && isRangeRole) return threadRangeId === null ? true : inScope;
  return false;
}

/** Can post a reply — must be able to view AND not be a read-only executive. */
export function clarifyCanPost(role: Role, canView: boolean): boolean {
  return canView && clarifyCanCreate(role);
}
