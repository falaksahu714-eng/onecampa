"use server";

import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { signSession, SESSION_COOKIE, cookieOptions } from "@/lib/session";
import { ACTIVE_DIVISION_COOKIE } from "@/lib/auth";

export interface LoginState { error?: string }

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  const email = String(formData.get("email") || "").trim().toLowerCase();
  const password = String(formData.get("password") || "");
  if (!email || !password) return { error: "Enter email and password." };

  const supabase = db();
  const { data: user, error } = await supabase
    .from("users")
    .select("id, full_name, email, role, division_id, range_id, is_active, must_change_password, password_hash")
    .eq("email", email)
    .maybeSingle();

  if (error) return { error: "Server error. Try again." };
  if (!user || !user.is_active) return { error: "Invalid credentials or inactive account." };

  const ok = await bcrypt.compare(password, user.password_hash);
  if (!ok) return { error: "Invalid credentials." };

  const token = await signSession({
    sub: user.id,
    name: user.full_name,
    email: user.email,
    role: user.role,
    division_id: user.division_id,
    range_id: user.range_id,
    must_change_password: user.must_change_password,
  });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, cookieOptions);
  // A super_admin always starts at the division picker — drop any stale selection.
  store.delete(ACTIVE_DIVISION_COOKIE);
  return {};
}
