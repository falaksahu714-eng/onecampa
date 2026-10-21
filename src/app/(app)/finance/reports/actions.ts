"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, activeDivisionId } from "@/lib/auth";
import type { Session } from "@/lib/session";

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

function canEdit(s: Session) {
  return s.role === "super_admin" || s.role === "admin" || s.role === "dfo";
}

// ---------- APO abstract: tag a project with a CAMPA table number ----------
export async function setProjectApoTable(projectId: string, apoTableNo: number | null): Promise<ActionResult> {
  const s = await requireSession();
  if (!canEdit(s)) return { ok: false, error: "Only the DFO/Admin can tag projects." };
  const divId = await activeDivisionId(s);
  const { data: proj } = await db().from("projects").select("division_id").eq("id", projectId).maybeSingle();
  if (!proj) return { ok: false, error: "Project not found." };
  if (s.role !== "admin" && s.role !== "super_admin" && proj.division_id !== divId)
    return { ok: false, error: "This project is outside your division." };
  const { error } = await db().from("projects")
    .update({ apo_table_no: apoTableNo && apoTableNo >= 1 && apoTableNo <= 17 ? apoTableNo : null })
    .eq("id", projectId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/finance/reports/apo");
  revalidatePath("/finance/projects");
  return { ok: true };
}

// ---------- CA land-diversion report rows ----------
export interface CaRowInput {
  id?: string | null;
  sno?: number | null; vidhan_sabha?: string | null; division_name?: string | null; range_name?: string | null;
  pc_proposal?: string | null; area_ha?: number | null; loc_kml?: string | null;
  prev_financial_lakh?: number | null; prev_physical_ha?: number | null;
  exec_loc?: string | null; exec_physical_ha?: number | null; exec_financial_lakh?: number | null;
  prop_loc?: string | null; prop_physical_ha?: number | null; prop_financial_lakh?: number | null;
  remaining_physical_ha?: number | null; remaining_financial_lakh?: number | null;
  interest_amount_lakh?: number | null; sort_order?: number | null;
}

export async function saveCaRow(input: CaRowInput): Promise<ActionResult<string>> {
  const s = await requireSession();
  if (!canEdit(s)) return { ok: false, error: "Only the DFO/Admin can edit this report." };
  const divId = await activeDivisionId(s);
  if (!divId) return { ok: false, error: "No active division selected." };
  const row = {
    division_id: divId,
    sno: input.sno ?? null, vidhan_sabha: input.vidhan_sabha ?? null,
    division_name: input.division_name ?? null, range_name: input.range_name ?? null,
    pc_proposal: input.pc_proposal ?? null, area_ha: input.area_ha ?? null, loc_kml: input.loc_kml ?? null,
    prev_financial_lakh: input.prev_financial_lakh ?? null, prev_physical_ha: input.prev_physical_ha ?? null,
    exec_loc: input.exec_loc ?? null, exec_physical_ha: input.exec_physical_ha ?? null, exec_financial_lakh: input.exec_financial_lakh ?? null,
    prop_loc: input.prop_loc ?? null, prop_physical_ha: input.prop_physical_ha ?? null, prop_financial_lakh: input.prop_financial_lakh ?? null,
    remaining_physical_ha: input.remaining_physical_ha ?? null, remaining_financial_lakh: input.remaining_financial_lakh ?? null,
    interest_amount_lakh: input.interest_amount_lakh ?? null, sort_order: input.sort_order ?? 0,
    updated_at: new Date().toISOString(),
  };
  if (input.id) {
    const { error } = await db().from("ca_proposals").update(row).eq("id", input.id).eq("division_id", divId);
    if (error) return { ok: false, error: error.message };
    revalidatePath("/finance/reports/ca");
    return { ok: true, data: input.id };
  }
  const { data, error } = await db().from("ca_proposals").insert({ ...row, created_by: s.sub }).select("id").single();
  if (error) return { ok: false, error: error.message };
  revalidatePath("/finance/reports/ca");
  return { ok: true, data: data.id };
}

export async function deleteCaRow(id: string): Promise<ActionResult> {
  const s = await requireSession();
  if (!canEdit(s)) return { ok: false, error: "Only the DFO/Admin can edit this report." };
  const divId = await activeDivisionId(s);
  const { error } = await db().from("ca_proposals").delete().eq("id", id).eq("division_id", divId ?? "");
  if (error) return { ok: false, error: error.message };
  revalidatePath("/finance/reports/ca");
  return { ok: true };
}
