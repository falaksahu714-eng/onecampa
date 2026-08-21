"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import { rupeesWords } from "@/lib/utils";
import type { Session } from "@/lib/session";
import type { VoucherParticular } from "@/lib/types";

function computeTotal(particulars: VoucherParticular[], labourAmount: number) {
  const part = particulars.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return part + (Number(labourAmount) || 0);
}

async function loadVoucher(id: string) {
  const { data, error } = await db().from("vouchers").select("*").eq("id", id).single();
  if (error || !data) throw new Error("Voucher not found.");
  return data;
}
function assertDivision(s: Session, v: { division_id: string }) {
  if (s.role !== "admin" && v.division_id !== s.division_id) throw new Error("Out of scope.");
}

// ---------- RAISE ----------
export async function raiseVoucher(payload: {
  project_id?: string | null; subproject_id?: string | null; work_id?: string | null; project_name?: string | null;
  head_of_service?: string | null; payee_name: string; payee_contact?: string | null;
  work_from?: string | null; work_to?: string | null;
  particulars: VoucherParticular[]; labour_mandays?: number | null; labour_rate?: number | null; labour_amount?: number | null;
  range_id?: string | null;
}) {
  const s = await requireSession();
  if (!(s.role === "range_maker" || s.role === "dfo" || s.role === "admin"))
    throw new Error("You cannot raise vouchers.");
  if (!payload.payee_name?.trim()) throw new Error("Payee is required.");

  const range_id = s.role === "range_maker" ? s.range_id : (payload.range_id ?? s.range_id);
  if (!range_id) throw new Error("A range is required to raise a voucher.");
  const year = (payload.work_from || new Date().toISOString()).slice(0, 4);

  const supabase = db();
  const { data: divRow } = await supabase.from("divisions").select("code").eq("id", s.division_id).maybeSingle();
  const prefix = `VCH-${(divRow?.code || "DIV").toUpperCase()}-${year}-`;

  // current max sequence for this division+year
  const { data: last } = await supabase
    .from("vouchers").select("challan_no").like("challan_no", `${prefix}%`)
    .order("challan_no", { ascending: false }).limit(1);
  let n = last?.[0] ? parseInt(String(last[0].challan_no).slice(prefix.length), 10) || 0 : 0;

  const total = computeTotal(payload.particulars || [], payload.labour_amount || 0);
  const base = {
    division_id: s.division_id, range_id,
    project_id: payload.project_id || null, subproject_id: payload.subproject_id || null, work_id: payload.work_id || null,
    project_name: payload.project_name || null, head_of_service: payload.head_of_service || null,
    payee_name: payload.payee_name.trim(), payee_contact: payload.payee_contact || null,
    work_from: payload.work_from || null, work_to: payload.work_to || null,
    particulars: payload.particulars || [],
    labour_mandays: payload.labour_mandays ?? null, labour_rate: payload.labour_rate ?? null, labour_amount: payload.labour_amount ?? null,
    total_amount: total, amount_words: rupeesWords(total),
    status: "raised" as const, raised_by: s.sub, raised_at: new Date().toISOString(),
  };

  // insert with retry to survive a concurrent challan_no collision (unique)
  for (let attempt = 0; attempt < 6; attempt++) {
    n += 1;
    const challan_no = prefix + String(n).padStart(4, "0");
    const { data, error } = await supabase.from("vouchers").insert({ ...base, challan_no }).select("id").single();
    if (!error) { revalidatePath("/finance/vouchers"); return data.id as string; }
    if (error.code !== "23505") throw new Error(error.message);
  }
  throw new Error("Could not allocate a voucher number, please retry.");
}

// ---------- EDIT (while raised) ----------
export async function editVoucher(id: string, payload: Parameters<typeof raiseVoucher>[0]) {
  const s = await requireSession();
  const v = await loadVoucher(id);
  assertDivision(s, v);
  if (v.status !== "raised") throw new Error("Only a raised voucher can be edited.");
  if (s.role === "range_maker" && v.range_id !== s.range_id) throw new Error("Not your range.");
  const total = computeTotal(payload.particulars || [], payload.labour_amount || 0);
  const { error } = await db().from("vouchers").update({
    project_id: payload.project_id || null, subproject_id: payload.subproject_id || null, work_id: payload.work_id || null,
    project_name: payload.project_name || null, head_of_service: payload.head_of_service || null,
    payee_name: payload.payee_name.trim(), payee_contact: payload.payee_contact || null,
    work_from: payload.work_from || null, work_to: payload.work_to || null,
    particulars: payload.particulars || [], labour_mandays: payload.labour_mandays ?? null,
    labour_rate: payload.labour_rate ?? null, labour_amount: payload.labour_amount ?? null,
    total_amount: total, amount_words: rupeesWords(total),
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/vouchers");
}

// ---------- CERTIFY (raised → certified) ----------
export async function certifyVoucher(id: string) {
  const s = await requireSession();
  const v = await loadVoucher(id);
  assertDivision(s, v);
  if (v.status !== "raised") throw new Error("Only a raised voucher can be certified.");
  const ok = s.role === "admin" || s.role === "dfo" || (s.role === "range_checker" && v.range_id === s.range_id);
  if (!ok) throw new Error("You cannot certify this voucher.");
  const { error } = await db().from("vouchers").update({
    status: "certified", certified_by: s.sub, certified_at: new Date().toISOString(), return_remark: null,
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/vouchers");
}

// ---------- PASS (certified → passed) ----------
export async function passVoucher(id: string) {
  const s = await requireSession();
  const v = await loadVoucher(id);
  assertDivision(s, v);
  if (v.status !== "certified") throw new Error("Only a certified voucher can be passed.");
  if (!(s.role === "admin" || s.role === "dfo")) throw new Error("Only the DFO can pass & disburse.");
  const { error } = await db().from("vouchers").update({
    status: "passed", passed_by: s.sub, passed_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/vouchers");
}

// ---------- RETURN (→ raised) ----------
export async function returnVoucher(id: string, remark: string) {
  const s = await requireSession();
  const v = await loadVoucher(id);
  assertDivision(s, v);
  const ok = s.role === "admin" || s.role === "dfo" || (s.role === "range_checker" && v.range_id === s.range_id);
  if (!ok) throw new Error("You cannot return this voucher.");
  const { error } = await db().from("vouchers").update({
    status: "raised", return_remark: remark || "Returned for correction",
    certified_by: null, certified_at: null, passed_by: null, passed_at: null,
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/vouchers");
}
