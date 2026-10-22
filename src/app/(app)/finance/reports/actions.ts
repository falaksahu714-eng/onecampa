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

// ---------- APO Form-VII (monthly progress) ----------
export interface F7EntryPatch {
  fca_project?: string | null; type_works?: string | null; sites?: string | null; sanction_order?: string | null;
  physical?: string | null; financial_lakh?: number | null; exp_upto?: number | null; exp_current?: number | null;
  progress?: string | null;
}

export async function saveF7Entry(year: string, rowKey: string, patch: F7EntryPatch): Promise<ActionResult> {
  const s = await requireSession();
  if (!canEdit(s)) return { ok: false, error: "Only the DFO/Admin can edit Form-VII." };
  const divId = await activeDivisionId(s);
  if (!divId) return { ok: false, error: "No active division selected." };
  const { error } = await db().from("apo_form7_entries").upsert({
    division_id: divId, year, row_key: rowKey,
    fca_project: patch.fca_project ?? null, type_works: patch.type_works ?? null, sites: patch.sites ?? null,
    sanction_order: patch.sanction_order ?? null, physical: patch.physical ?? null,
    financial_lakh: patch.financial_lakh ?? null, exp_upto: patch.exp_upto ?? null, exp_current: patch.exp_current ?? null,
    progress: patch.progress ?? null, updated_by: s.sub, updated_at: new Date().toISOString(),
  }, { onConflict: "division_id,year,row_key" });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/finance/reports/form7");
  return { ok: true };
}

export async function setF7Month(year: string, month: string | null): Promise<ActionResult> {
  const s = await requireSession();
  if (!canEdit(s)) return { ok: false, error: "Only the DFO/Admin can edit Form-VII." };
  const divId = await activeDivisionId(s);
  if (!divId) return { ok: false, error: "No active division selected." };
  const { error } = await db().from("apo_form7_meta").upsert({
    division_id: divId, year, month: month?.trim() || null, updated_at: new Date().toISOString(),
  }, { onConflict: "division_id,year" });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/finance/reports/form7");
  return { ok: true };
}

/** Bulk import a filled Form-VII Excel (same template layout). Work rows are matched positionally. */
export async function importF7Excel(fd: FormData): Promise<ActionResult<number>> {
  const s = await requireSession();
  if (!canEdit(s)) return { ok: false, error: "Only the DFO/Admin can import Form-VII." };
  const divId = await activeDivisionId(s);
  if (!divId) return { ok: false, error: "No active division selected." };
  const year = String(fd.get("year") || "").trim() || "2026-27";
  const file = fd.get("file");
  if (!(file instanceof File)) return { ok: false, error: "No file uploaded." };

  const XLSX = await import("xlsx");
  const { APO_F7_WORK_KEYS } = await import("@/lib/apoForm7");

  let grid: any[][];
  try {
    const wb = XLSX.read(Buffer.from(await file.arrayBuffer()), { type: "buffer" });
    const ws = wb.Sheets[wb.SheetNames[0]];
    grid = XLSX.utils.sheet_to_json(ws, { header: 1, raw: true, defval: null }) as any[][];
  } catch (e: any) {
    return { ok: false, error: `Could not read the Excel file: ${e?.message || e}` };
  }

  const txt = (v: any) => (v == null ? "" : String(v).replace(/\s+/g, " ").trim());
  const numOf = (v: any) => {
    if (v == null) return null;
    const t = String(v).replace(/,/g, "").trim();
    if (!t || t === "-") return null;
    const n = parseFloat(t);
    return Number.isFinite(n) ? n : null;
  };
  // Replicate the catalog's row classification to collect work rows in sheet order.
  const isWorkRow = (A: string, B: string, C: string, D: string): boolean => {
    const joined = `${A} ${B} ${C} ${D}`.replace(/\s+/g, " ").trim();
    if (!joined) return false;
    if (/^Table/.test(A) && /\d/.test(A)) return false;
    if (/Grand Total/.test(A)) return false;
    if (/^\(\d+\)$/.test(A)) return false;
    if (/Total of Mandatory/.test(joined)) return false;
    if (/Total of\s*Table/i.test(joined)) return false;
    if (/^Sub Total/.test(D)) return false;
    if (D === "Total") return false;
    return true;
  };

  // Only scan the table region: after the first "Table …" header and before "Grand Total".
  const workRows: any[][] = [];
  let started = false;
  for (const row of grid) {
    if (!row) continue;
    const A = txt(row[0]), B = txt(row[1]), C = txt(row[2]), D = txt(row[3]);
    if (/^Table/.test(A) && /\d/.test(A)) started = true;
    if (/Grand Total/.test(A)) break;
    if (started && isWorkRow(A, B, C, D)) workRows.push(row);
  }
  if (workRows.length === 0) return { ok: false, error: "No work rows found — is this the Form-VII template?" };

  const n = Math.min(workRows.length, APO_F7_WORK_KEYS.length);
  const now = new Date().toISOString();
  const payload = [];
  for (let i = 0; i < n; i++) {
    const r = workRows[i];
    payload.push({
      division_id: divId, year, row_key: APO_F7_WORK_KEYS[i],
      fca_project: txt(r[4]) || null, type_works: txt(r[5]) || null, sites: txt(r[6]) || null,
      sanction_order: txt(r[7]) || null, physical: txt(r[8]) || null,
      financial_lakh: numOf(r[9]), exp_upto: numOf(r[10]), exp_current: numOf(r[11]),
      progress: txt(r[13]) || null, updated_by: s.sub, updated_at: now,
    });
  }
  const { error } = await db().from("apo_form7_entries").upsert(payload, { onConflict: "division_id,year,row_key" });
  if (error) return { ok: false, error: error.message };
  revalidatePath("/finance/reports/form7");
  return { ok: true, data: n };
}
