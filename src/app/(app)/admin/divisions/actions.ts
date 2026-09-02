"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireRole, setActiveDivision } from "@/lib/auth";
import type { Role } from "@/lib/types";

const DEFAULT_TEMP = "Forest@2026";
const OFFICER_ROLES: Role[] = ["dfo", "range_maker", "range_checker"];

export interface OnboardSubDivision { name: string; ranges: string[] }
export interface OnboardOfficer { full_name: string; email: string; phone?: string; role: Role; range?: string }
export interface OnboardPayload {
  name: string; name_hi?: string; code: string;
  subDivisions: OnboardSubDivision[];
  officers: OnboardOfficer[];
  tempPassword?: string;
}
export type OnboardResult =
  | { ok: true; divisionId: string; ranges: number; officers: number }
  | { ok: false; error: string };

/** Super-admin: create a new division with its sub-divisions, ranges and officers. */
export async function onboardDivision(payload: OnboardPayload): Promise<OnboardResult> {
  try {
    await requireRole("super_admin");
    const name = payload.name?.trim();
    const code = payload.code?.trim().toUpperCase();
    if (!name) return { ok: false, error: "Division name is required." };
    if (!code || !/^[A-Z0-9]{2,8}$/.test(code)) return { ok: false, error: "Code must be 2–8 letters/digits." };

    const supabase = db();
    const { data: clash } = await supabase.from("divisions").select("id").eq("code", code).maybeSingle();
    if (clash) return { ok: false, error: `A division with code ${code} already exists.` };

    const { data: div, error: dErr } = await supabase.from("divisions")
      .insert({ name, name_hi: payload.name_hi?.trim() || null, code }).select("id").single();
    if (dErr || !div) return { ok: false, error: "Could not create division: " + (dErr?.message ?? "unknown") };

    // sub-divisions → ranges
    const rangeIdByName = new Map<string, string>();
    let rangeCount = 0;
    for (const sd of payload.subDivisions || []) {
      const sdName = sd.name?.trim();
      if (!sdName) continue;
      const { data: sub } = await supabase.from("sub_divisions")
        .insert({ division_id: div.id, name: sdName }).select("id").single();
      if (!sub) continue;
      for (const rawRange of sd.ranges || []) {
        const rn = rawRange.trim();
        if (!rn) continue;
        const rCode = rn.replace(/ Range$/i, "").replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase();
        const { data: rng } = await supabase.from("ranges")
          .insert({ division_id: div.id, sub_division_id: sub.id, name: rn, code: rCode }).select("id").single();
        if (rng) { rangeIdByName.set(rn.toLowerCase(), rng.id); rangeCount++; }
      }
    }

    // officers
    const hash = await bcrypt.hash(payload.tempPassword?.trim() || DEFAULT_TEMP, 10);
    let officerCount = 0;
    for (const o of payload.officers || []) {
      const full_name = o.full_name?.trim();
      const email = o.email?.trim().toLowerCase();
      if (!full_name || !email) continue;
      if (!OFFICER_ROLES.includes(o.role)) return { ok: false, error: `Invalid role for ${full_name}.` };
      const isRangeRole = o.role === "range_maker" || o.role === "range_checker";
      const range_id = isRangeRole ? rangeIdByName.get((o.range ?? "").trim().toLowerCase()) ?? null : null;
      if (isRangeRole && !range_id) return { ok: false, error: `${full_name}: range "${o.range}" not found among the ranges you entered.` };
      const { error } = await supabase.from("users").insert({
        full_name, email, phone: o.phone?.trim() || null,
        role: o.role, division_id: div.id, range_id,
        password_hash: hash, must_change_password: true, is_active: true,
      });
      if (error) {
        if (error.code === "23505") return { ok: false, error: `Email ${email} is already in use.` };
        return { ok: false, error: `Could not create ${full_name}: ${error.message}` };
      }
      officerCount++;
    }

    // land the super-admin inside the division they just created
    await setActiveDivision(div.id);
    revalidatePath("/", "layout");
    revalidatePath("/admin/divisions");
    return { ok: true, divisionId: div.id, ranges: rangeCount, officers: officerCount };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Onboarding failed." };
  }
}
