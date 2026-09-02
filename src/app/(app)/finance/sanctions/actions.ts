"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, requireActiveDivision } from "@/lib/auth";

export interface SanctionRowInput { project?: string; work_desc?: string; site?: string; area_ha?: number | null; amount_lakh?: number | null; }
export interface SanctionInput {
  id?: string;
  letter_no?: string | null; place?: string | null; date?: string | null;
  ceo_letter_no?: string | null; ceo_date?: string | null; apo_year?: string | null; scheme?: string | null;
  dfo_order_no?: string | null; dfo_order_date?: string | null; head_line?: string | null; subhead_line?: string | null;
  office?: Record<string, string>; sign?: Record<string, string>;
  conditions?: string[]; copies?: string[];
  rows: SanctionRowInput[];
}

async function guardDfo() {
  const s = await requireSession();
  if (!(s.role === "admin" || s.role === "dfo")) throw new Error("Only the DFO can issue sanction letters.");
  return s;
}

export async function saveSanction(input: SanctionInput) {
  const s = await guardDfo();
  const divisionId = await requireActiveDivision(s);
  const supabase = db();
  const letter = {
    division_id: divisionId, range_id: s.range_id,
    letter_no: input.letter_no || null, place: input.place || null, date: input.date || null,
    ceo_letter_no: input.ceo_letter_no || null, ceo_date: input.ceo_date || null,
    apo_year: input.apo_year || null, scheme: input.scheme || null,
    dfo_order_no: input.dfo_order_no || null, dfo_order_date: input.dfo_order_date || null,
    head_line: input.head_line || null, subhead_line: input.subhead_line || null,
    office: input.office || {}, sign: input.sign || {},
    conditions: input.conditions || [], copies: input.copies || [],
    created_by: s.sub, updated_at: new Date().toISOString(),
  };

  let sanctionId = input.id;
  if (sanctionId) {
    const { error } = await supabase.from("sanction_letters").update(letter).eq("id", sanctionId).eq("division_id", divisionId);
    if (error) throw new Error(error.message);
    await supabase.from("sanction_rows").delete().eq("sanction_id", sanctionId);
  } else {
    const { data, error } = await supabase.from("sanction_letters").insert(letter).select("id").single();
    if (error) throw new Error(error.message);
    sanctionId = data.id;
  }
  const rows = (input.rows || []).filter((r) => r.work_desc || r.project || r.amount_lakh).map((r, i) => ({
    sanction_id: sanctionId, sort_order: i,
    project: r.project || null, work_desc: r.work_desc || null, site: r.site || null,
    area_ha: r.area_ha ?? null, amount_lakh: r.amount_lakh ?? null,
  }));
  if (rows.length) {
    const { error } = await supabase.from("sanction_rows").insert(rows);
    if (error) throw new Error(error.message);
  }
  revalidatePath("/finance/sanctions");
  return sanctionId as string;
}

export async function deleteSanction(id: string) {
  const s = await guardDfo();
  const { error } = await db().from("sanction_letters").delete().eq("id", id).eq("division_id", await requireActiveDivision(s));
  if (error) throw new Error(error.message);
  revalidatePath("/finance/sanctions");
}
