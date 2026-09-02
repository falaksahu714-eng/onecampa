"use server";

import { cookies } from "next/headers";
import bcrypt from "bcryptjs";
import { db } from "@/lib/db";
import { signSession, SESSION_COOKIE, cookieOptions } from "@/lib/session";
import { ACTIVE_DIVISION_COOKIE } from "@/lib/auth";

export interface LoginState { error?: string }

export async function login(_prev: LoginState, formData: FormData): Promise<LoginState> {
  // Identifier is a mobile number (primary) or an email (still supported).
  const identifier = String(formData.get("identifier") ?? formData.get("email") ?? "").trim();
  const password = String(formData.get("password") || "");
  if (!identifier || !password) return { error: "Enter your mobile number (or email) and password." };

  const supabase = db();
  const base = supabase
    .from("users")
    .select("id, full_name, email, role, division_id, range_id, is_active, must_change_password, password_hash");
  // '@' → treat as email; otherwise match the last 10 digits of the phone.
  const query = identifier.includes("@")
    ? base.eq("email", identifier.toLowerCase())
    : base.eq("phone", identifier.replace(/\D/g, "").slice(-10));
  const { data: rows, error } = await query.limit(1);
  const user = rows?.[0];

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
