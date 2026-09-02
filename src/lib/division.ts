import "server-only";
import { db } from "@/lib/db";
import { activeDivisionId } from "@/lib/auth";
import type { Session } from "@/lib/session";
import type { Division } from "@/lib/types";

/** Fetch a division row by id (name, name_hi, code), or null. */
export async function getDivision(id: string | null): Promise<Division | null> {
  if (!id) return null;
  const { data } = await db().from("divisions").select("id,name,name_hi,code").eq("id", id).maybeSingle();
  return (data as Division) ?? null;
}

/** The division a request operates on, as a full row (super_admin → active; others → own). */
export async function getActiveDivision(session: Session | null): Promise<Division | null> {
  return getDivision(await activeDivisionId(session));
}

/** "Kawardha Division" → "Kawardha" (English place, for building labels). */
export function placeEn(name: string | null | undefined): string {
  return (name ?? "").replace(/\s*Division$/i, "").trim();
}
/** "कवर्धा वनमंडल" → "कवर्धा" (Hindi place, for office titles). */
export function placeHi(nameHi: string | null | undefined): string {
  return (nameHi ?? "").replace(/\s*वनमंडल$/, "").trim();
}

/** "Kawardha Forest Division" — the formal English label used on print headers/dashboards. */
export function forestDivisionLabel(div: Division | null): string {
  const p = placeEn(div?.name);
  return p ? `${p} Forest Division` : "Forest Division";
}
/** Default sanction-letter office title, e.g. "कार्यालय वनमण्डलाधिकारी, कवर्धा". */
export function officeTitleHi(div: Division | null): string {
  const p = placeHi(div?.name_hi) || placeEn(div?.name);
  return p ? `कार्यालय वनमण्डलाधिकारी, ${p}` : "कार्यालय वनमण्डलाधिकारी";
}
/** Default signatory designation, e.g. "वनमण्डलाधिकारी, कवर्धा". */
export function signDesignationHi(div: Division | null): string {
  const p = placeHi(div?.name_hi) || placeEn(div?.name);
  return p ? `वनमण्डलाधिकारी, ${p}` : "वनमण्डलाधिकारी";
}
