"use server";

import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";

export interface SetPwState { error?: string; ok?: boolean }

export async function setPassword(_prev: SetPwState, formData: FormData): Promise<SetPwState> {
  const session = await getSession();
  if (!session) return { error: "Not signed in." };
  const pw = String(formData.get("password") || "");
  const pw2 = String(formData.get("confirm") || "");
  if (pw.length < 8) return { error: "Password must be at least 8 characters." };
  if (pw !== pw2) return { error: "Passwords do not match." };

  const hash = await bcrypt.hash(pw, 10);
  const { error } = await db()
    .from("users")
    .update({ password_hash: hash, must_change_password: false })
    .eq("id", session.sub);
  if (error) return { error: "Could not update password." };
  return { ok: true };
}
