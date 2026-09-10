"use server";

import { revalidatePath } from "next/cache";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { requireRole, requireActiveDivision, isExec } from "@/lib/auth";
import type { Role } from "@/lib/types";

const DEFAULT_TEMP = "Forest@2026";
const str = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t || null;
};
const ROLES: Role[] = ["admin", "dfo", "range_maker", "range_checker", "ceo_campa", "ccf"];
function roleOf(v: FormDataEntryValue | null): Role {
  const r = String(v ?? "");
  return (ROLES as string[]).includes(r) ? (r as Role) : "range_maker";
}
/** range-scoped roles must carry a range; division-scoped roles must not */
function scopeFor(role: Role, rangeId: string | null) {
  return role === "range_maker" || role === "range_checker" ? rangeId : null;
}

export async function createUser(fd: FormData) {
  const admin = await requireRole("admin");
  const full_name = str(fd.get("full_name"));
  const email = str(fd.get("email"))?.toLowerCase() ?? null;
  const role = roleOf(fd.get("role"));
  const range_id = scopeFor(role, str(fd.get("range_id")));
  if (!full_name || !email) throw new Error("Name and email are required.");
  if ((role === "range_maker" || role === "range_checker") && !range_id)
    throw new Error("A Maker/Checker must be assigned to a range.");

  const tempPw = str(fd.get("password")) || DEFAULT_TEMP;
  const password_hash = await bcrypt.hash(tempPw, 10);

  if (role === "super_admin") throw new Error("Super-admins cannot be created here.");
  // CAMPA executives (CEO CAMPA / CCF) are cross-division read-only → no fixed division.
  const division_id = isExec(role) ? null : await requireActiveDivision(admin);
  const { error } = await db().from("users").insert({
    full_name, email, phone: str(fd.get("phone")),
    role, division_id, range_id,
    password_hash, must_change_password: true, is_active: true,
  });
  if (error) {
    if (error.code === "23505") throw new Error("A user with this email already exists.");
    throw new Error(error.message);
  }
  revalidatePath("/admin/users");
}

export async function updateUser(fd: FormData) {
  const admin = await requireRole("admin");
  const divisionId = await requireActiveDivision(admin);
  const id = str(fd.get("id"));
  if (!id) throw new Error("Missing user id.");
  const role = roleOf(fd.get("role"));
  const range_id = scopeFor(role, str(fd.get("range_id")));
  if ((role === "range_maker" || role === "range_checker") && !range_id)
    throw new Error("A Maker/Checker must be assigned to a range.");
  const { error } = await db().from("users").update({
    full_name: str(fd.get("full_name")), phone: str(fd.get("phone")),
    role, range_id, is_active: fd.get("is_active") === "on",
  }).eq("id", id).eq("division_id", divisionId);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/users");
}

export async function setActive(id: string, active: boolean) {
  const admin = await requireRole("admin");
  const divisionId = await requireActiveDivision(admin);
  const { error } = await db().from("users").update({ is_active: active }).eq("id", id).eq("division_id", divisionId);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/users");
}

export async function resetPassword(id: string, tempPw?: string) {
  const admin = await requireRole("admin");
  const divisionId = await requireActiveDivision(admin);
  const pw = (tempPw && tempPw.trim()) || DEFAULT_TEMP;
  const password_hash = await bcrypt.hash(pw, 10);
  const { error } = await db().from("users")
    .update({ password_hash, must_change_password: true }).eq("id", id).eq("division_id", divisionId);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/users");
  return pw;
}
