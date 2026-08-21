"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";

const str = (v: FormDataEntryValue | null) => { const t = String(v ?? "").trim(); return t || null; };
const num = (v: FormDataEntryValue | null) => { const n = parseFloat(String(v ?? "")); return Number.isFinite(n) ? n : null; };

export async function saveSor(fd: FormData) {
  const admin = await requireRole("admin");
  const id = str(fd.get("id"));
  const row = {
    division_id: admin.division_id,
    sor_no: str(fd.get("sor_no")), description: str(fd.get("description")), description_hi: str(fd.get("description_hi")),
    unit: str(fd.get("unit")), rate: num(fd.get("rate")), effective_year: str(fd.get("effective_year")),
    active: fd.get("active") !== "off",
  };
  if (!row.description) throw new Error("Description is required.");
  const supabase = db();
  const { error } = id
    ? await supabase.from("sor_rates").update(row).eq("id", id)
    : await supabase.from("sor_rates").insert(row);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/sor");
}

export async function deleteSor(id: string) {
  await requireRole("admin");
  const { error } = await db().from("sor_rates").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/sor");
}
