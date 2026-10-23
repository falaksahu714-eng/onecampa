"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireSession, requireActiveDivision, can } from "@/lib/auth";
import type { ActionResult } from "@/app/(app)/finance/vouchers/actions";

const str = (v: FormDataEntryValue | null) => { const t = String(v ?? "").trim(); return t || null; };

/** Full management — division admin or DFO. */
export async function saveVendor(fd: FormData) {
  const s = await requireRole("admin", "dfo");
  const divisionId = await requireActiveDivision(s);
  const id = str(fd.get("id"));
  const name = str(fd.get("name"));
  if (!name) throw new Error("Vendor name is required.");
  const vendorType = str(fd.get("vendor_type")) === "labour" ? "labour" : "vendor";
  const row = {
    division_id: divisionId, name, vendor_type: vendorType,
    contact_person: str(fd.get("contact_person")), phone: str(fd.get("phone")),
    address: str(fd.get("address")), pan: str(fd.get("pan")), gstin: str(fd.get("gstin")),
    bank_account: str(fd.get("bank_account")), bank_ifsc: str(fd.get("bank_ifsc")),
    job_card_no: str(fd.get("job_card_no")), aadhaar: str(fd.get("aadhaar")),
    guardian_name: str(fd.get("guardian_name")), village: str(fd.get("village")),
    notes: str(fd.get("notes")), is_active: fd.get("is_active") !== "off",
    updated_at: new Date().toISOString(),
  };
  const supabase = db();
  const { error } = id
    ? await supabase.from("vendors").update(row).eq("id", id).eq("division_id", divisionId)
    : await supabase.from("vendors").insert({ ...row, created_by: s.sub });
  if (error) throw new Error(error.code === "23505" ? "A vendor with this name already exists." : error.message);
  revalidatePath("/finance/vendors");
}

export async function deleteVendor(id: string) {
  const s = await requireRole("admin", "dfo");
  const { error } = await db().from("vendors").delete().eq("id", id).eq("division_id", await requireActiveDivision(s));
  if (error) throw new Error(error.message);
  revalidatePath("/finance/vendors");
}

/** Lightweight create used from the voucher builder so a Maker/DFO isn't blocked when the
 *  payee isn't in the list yet. Allowed for anyone who can raise vouchers. */
export async function createVendorInline(input: { name: string; phone?: string | null; contact_person?: string | null })
  : Promise<ActionResult<{ id: string; name: string; phone: string | null; contact_person: string | null }>> {
  const s = await requireSession();
  if (!can(s.role, "raise")) return { ok: false, error: "You cannot add vendors." };
  const name = input.name?.trim();
  if (!name) return { ok: false, error: "Vendor name is required." };
  let divisionId: string;
  try { divisionId = await requireActiveDivision(s); }
  catch { return { ok: false, error: "No active division selected." }; }

  const supabase = db();
  const row = {
    division_id: divisionId, name,
    phone: input.phone?.trim() || null, contact_person: input.contact_person?.trim() || null,
    created_by: s.sub,
  };
  const { data, error } = await supabase.from("vendors").insert(row).select("id,name,phone,contact_person").single();
  if (error) {
    // If it already exists, return the existing row instead of failing.
    if (error.code === "23505") {
      const { data: existing } = await supabase.from("vendors").select("id,name,phone,contact_person")
        .eq("division_id", divisionId).ilike("name", name).maybeSingle();
      if (existing) return { ok: true, data: existing as any };
    }
    return { ok: false, error: error.message };
  }
  revalidatePath("/finance/vendors");
  return { ok: true, data: data as any };
}
