"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, scopeRangeIds, activeDivisionId, requireActiveDivision } from "@/lib/auth";
import { rupeesWords } from "@/lib/utils";
import { logAudit } from "@/lib/audit";
import type { Session } from "@/lib/session";
import type { VoucherParticular } from "@/lib/types";

/** true if the session may act on a voucher in this range (checker → sub-division). */
async function rangeInScope(s: Session, rangeId: string): Promise<boolean> {
  const ids = await scopeRangeIds(s);
  return ids === null || ids.includes(rangeId);
}

export type ActionResult<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

/** A voucher change moves money, so refresh the views that show disbursed/released figures.
 *  (The cross-division exec dashboard refreshes on navigation — kept out of the hot path.) */
function revalidateFinance() {
  revalidatePath("/finance/vouchers");
  revalidatePath("/finance/projects");
  revalidatePath("/finance/dashboard");
}

function computeTotal(particulars: VoucherParticular[], labourAmount: number) {
  const part = particulars.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  return part + (Number(labourAmount) || 0);
}
async function loadVoucher(id: string) {
  const { data } = await db().from("vouchers").select("*").eq("id", id).single();
  return data;
}
/** A voucher is out of scope unless it belongs to the caller's operative division. */
async function outOfScope(s: Session, v: { division_id: string }): Promise<boolean> {
  if (s.role === "super_admin") return v.division_id !== (await activeDivisionId(s));
  return s.role !== "admin" && v.division_id !== s.division_id;
}

export interface VoucherPayload {
  project_id?: string | null; subproject_id?: string | null; work_id?: string | null; project_name?: string | null;
  head_of_service?: string | null; narrative?: string | null;
  payee_name?: string | null; payee_contact?: string | null;
  work_from?: string | null; work_to?: string | null;
  particulars: VoucherParticular[]; labour_mandays?: number | null; labour_rate?: number | null; labour_amount?: number | null;
  gst_rate?: number | null; gst_amount?: number | null; tds_rate?: number | null; tds_amount?: number | null;
  total_amount?: number | null;
  range_id?: string | null;
  allocations?: { project_id?: string | null; subproject_id?: string | null; work_id?: string | null; amount: number }[];
}

/** Rewrite a voucher's project allocations (a voucher may be split across projects).
 *  Falls back to a single allocation from the legacy single link when none are given. */
async function writeAllocations(voucherId: string, payload: VoucherPayload, total: number) {
  const supabase = db();
  await supabase.from("voucher_allocations").delete().eq("voucher_id", voucherId);
  let rows = (payload.allocations ?? [])
    .filter((a) => (a.project_id || a.subproject_id || a.work_id) && Number(a.amount) > 0)
    .map((a) => ({ voucher_id: voucherId, project_id: a.project_id || null, subproject_id: a.subproject_id || null, work_id: a.work_id || null, amount: Number(a.amount) || 0 }));
  if (!rows.length && (payload.project_id || payload.subproject_id || payload.work_id)) {
    rows = [{ voucher_id: voucherId, project_id: payload.project_id || null, subproject_id: payload.subproject_id || null, work_id: payload.work_id || null, amount: total }];
  }
  if (rows.length) await supabase.from("voucher_allocations").insert(rows);
}

/** Net payable after GST/TDS deductions (both treated as deductions from the gross total). */
function computeNet(total: number, gstAmount?: number | null, tdsAmount?: number | null) {
  return total - (Number(gstAmount) || 0) - (Number(tdsAmount) || 0);
}

// ---------- RAISE ----------
export async function raiseVoucher(payload: VoucherPayload): Promise<ActionResult<string>> {
  const s = await requireSession();
  if (!(s.role === "range_maker" || s.role === "dfo" || s.role === "admin" || s.role === "super_admin"))
    return { ok: false, error: "You cannot raise vouchers." };

  let activeDiv: string;
  try { activeDiv = await requireActiveDivision(s); }
  catch { return { ok: false, error: "No active division selected." }; }

  const range_id = s.role === "range_maker" ? s.range_id : (payload.range_id ?? s.range_id);
  if (!range_id) return { ok: false, error: "Select a range for this voucher." };
  const year = (payload.work_from || new Date().toISOString()).slice(0, 4);

  const supabase = db();
  const { data: divRow } = await supabase.from("divisions").select("code").eq("id", activeDiv).maybeSingle();
  const prefix = `VCH-${(divRow?.code || "DIV").toUpperCase()}-${year}-`;
  const { data: last } = await supabase.from("vouchers").select("challan_no").like("challan_no", `${prefix}%`)
    .order("challan_no", { ascending: false }).limit(1);
  let n = last?.[0] ? parseInt(String(last[0].challan_no).slice(prefix.length), 10) || 0 : 0;

  const total = payload.total_amount ?? computeTotal(payload.particulars || [], payload.labour_amount || 0);
  const base = {
    division_id: activeDiv, range_id,
    project_id: payload.project_id || null, subproject_id: payload.subproject_id || null, work_id: payload.work_id || null,
    project_name: payload.project_name || null,
    head_of_service: payload.head_of_service || null, narrative: payload.narrative || null,
    payee_name: payload.payee_name?.trim() || null, payee_contact: payload.payee_contact || null,
    work_from: payload.work_from || null, work_to: payload.work_to || null,
    particulars: payload.particulars || [],
    labour_mandays: payload.labour_mandays ?? null, labour_rate: payload.labour_rate ?? null, labour_amount: payload.labour_amount ?? null,
    gst_rate: payload.gst_rate ?? null, gst_amount: payload.gst_amount ?? null,
    tds_rate: payload.tds_rate ?? null, tds_amount: payload.tds_amount ?? null,
    net_payable: computeNet(total, payload.gst_amount, payload.tds_amount),
    total_amount: total, amount_words: rupeesWords(total),
    status: "raised" as const, raised_by: s.sub, raised_at: new Date().toISOString(),
  };
  for (let attempt = 0; attempt < 6; attempt++) {
    n += 1;
    const challan_no = prefix + String(n).padStart(4, "0");
    const { data, error } = await supabase.from("vouchers").insert({ ...base, challan_no }).select("id").single();
    if (!error) {
      await writeAllocations(data.id, payload, total);
      revalidateFinance();
      await logAudit({ divisionId: activeDiv, session: s, action: "voucher_raised", entityType: "voucher", entityId: data.id, entityName: challan_no, metadata: { total } });
      return { ok: true, data: data.id };
    }
    if (error.code !== "23505") return { ok: false, error: error.message };
  }
  return { ok: false, error: "Could not allocate a voucher number, please retry." };
}

// ---------- EDIT ----------
export async function editVoucher(id: string, payload: VoucherPayload): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  if (v.status !== "raised") return { ok: false, error: "Only a raised voucher can be edited." };
  if (s.role === "range_maker" && v.range_id !== s.range_id) return { ok: false, error: "Not your range." };
  const total = payload.total_amount ?? computeTotal(payload.particulars || [], payload.labour_amount || 0);
  const { error } = await db().from("vouchers").update({
    project_id: payload.project_id || null, subproject_id: payload.subproject_id || null, work_id: payload.work_id || null,
    project_name: payload.project_name || null,
    head_of_service: payload.head_of_service || null, narrative: payload.narrative || null,
    payee_name: payload.payee_name?.trim() || null, payee_contact: payload.payee_contact || null,
    work_from: payload.work_from || null, work_to: payload.work_to || null,
    particulars: payload.particulars || [], labour_mandays: payload.labour_mandays ?? null,
    labour_rate: payload.labour_rate ?? null, labour_amount: payload.labour_amount ?? null,
    gst_rate: payload.gst_rate ?? null, gst_amount: payload.gst_amount ?? null,
    tds_rate: payload.tds_rate ?? null, tds_amount: payload.tds_amount ?? null,
    net_payable: computeNet(total, payload.gst_amount, payload.tds_amount),
    total_amount: total, amount_words: rupeesWords(total),
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  await writeAllocations(id, payload, total);
  revalidateFinance();
  return { ok: true };
}

// ---------- CERTIFY ----------
export async function certifyVoucher(id: string): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  if (v.status !== "raised") return { ok: false, error: "Only a raised voucher can be certified." };
  const certOk = (s.role === "super_admin" || s.role === "admin" || s.role === "dfo" || s.role === "range_checker") && await rangeInScope(s, v.range_id);
  if (!certOk) return { ok: false, error: "You cannot certify this voucher." };
  const { error } = await db().from("vouchers").update({
    status: "certified", certified_by: s.sub, certified_at: new Date().toISOString(), return_remark: null,
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidateFinance();
  await logAudit({ divisionId: v.division_id, session: s, action: "voucher_certified", entityType: "voucher", entityId: id, entityName: v.challan_no });
  return { ok: true };
}

// ---------- PASS ----------
export async function passVoucher(id: string): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  if (v.status !== "certified") return { ok: false, error: "Only a certified voucher can be passed." };
  if (!(s.role === "super_admin" || s.role === "admin" || s.role === "dfo")) return { ok: false, error: "Only the DFO can pass & disburse." };
  const { error } = await db().from("vouchers").update({
    status: "passed", passed_by: s.sub, passed_at: new Date().toISOString(),
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidateFinance();
  await logAudit({ divisionId: v.division_id, session: s, action: "voucher_passed", entityType: "voucher", entityId: id, entityName: v.challan_no, metadata: { total: v.total_amount } });
  return { ok: true };
}

// ---------- RETURN ----------
export async function returnVoucher(id: string, remark: string): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  const retOk = (s.role === "super_admin" || s.role === "admin" || s.role === "dfo" || s.role === "range_checker") && await rangeInScope(s, v.range_id);
  if (!retOk) return { ok: false, error: "You cannot return this voucher." };
  const { error } = await db().from("vouchers").update({
    status: "raised", return_remark: remark || "Returned for correction",
    certified_by: null, certified_at: null, passed_by: null, passed_at: null,
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidateFinance();
  await logAudit({ divisionId: v.division_id, session: s, action: "voucher_returned", entityType: "voucher", entityId: id, entityName: v.challan_no, metadata: { reason: remark || null } });
  return { ok: true };
}

// ---------- CANCEL (admin only; any stage; releases the disbursed amount) ----------
export async function cancelVoucher(id: string, reason: string): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  if (!(s.role === "super_admin" || s.role === "admin")) return { ok: false, error: "Only an admin can cancel a voucher." };
  if (v.status === "cancelled") return { ok: false, error: "This voucher is already cancelled." };
  const { error } = await db().from("vouchers").update({
    status: "cancelled", return_remark: reason?.trim() || "Cancelled",
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidateFinance();
  await logAudit({ divisionId: v.division_id, session: s, action: "voucher_cancelled", entityType: "voucher", entityId: id, entityName: v.challan_no, metadata: { reason: reason || null, released: v.total_amount, from_status: v.status } });
  return { ok: true };
}

// ---------- BANK PAYMENT (after a voucher is passed/disbursed) ----------
export async function markVoucherPaid(id: string, ref: string | null, paidDate: string | null): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  if (v.status !== "passed") return { ok: false, error: "Only a passed voucher can be marked paid." };
  if (!(s.role === "super_admin" || s.role === "admin" || s.role === "dfo")) return { ok: false, error: "Only the DFO can mark a voucher paid." };
  const paidAt = paidDate ? new Date(paidDate).toISOString() : new Date().toISOString();
  const { error } = await db().from("vouchers").update({
    bank_paid: true, bank_ref: ref?.trim() || null, bank_paid_at: paidAt, bank_paid_by: s.sub,
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidateFinance();
  await logAudit({ divisionId: v.division_id, session: s, action: "voucher_bank_paid", entityType: "voucher", entityId: id, entityName: v.challan_no, metadata: { ref: ref || null } });
  return { ok: true };
}

export async function unmarkVoucherPaid(id: string): Promise<ActionResult> {
  const s = await requireSession();
  const v = await loadVoucher(id);
  if (!v) return { ok: false, error: "Voucher not found." };
  if (await outOfScope(s, v)) return { ok: false, error: "Out of scope." };
  if (!(s.role === "super_admin" || s.role === "admin" || s.role === "dfo")) return { ok: false, error: "Only the DFO can change bank-payment status." };
  const { error } = await db().from("vouchers").update({
    bank_paid: false, bank_ref: null, bank_paid_at: null, bank_paid_by: null,
  }).eq("id", id);
  if (error) return { ok: false, error: error.message };
  revalidateFinance();
  return { ok: true };
}
