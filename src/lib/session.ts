import { SignJWT, jwtVerify } from "jose";
import type { Role } from "@/lib/types";

export interface Session {
  sub: string; // forest.users.id
  name: string;
  email: string;
  role: Role;
  division_id: string | null;
  range_id: string | null;
  must_change_password?: boolean;
}

export const SESSION_COOKIE = "ff_session";
const MAX_AGE = 60 * 60 * 12; // 12h

function secret() {
  const s = process.env.SESSION_SECRET;
  if (!s) throw new Error("SESSION_SECRET is not set");
  return new TextEncoder().encode(s);
}

export async function signSession(payload: Session): Promise<string> {
  return new SignJWT({ ...payload })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime(`${MAX_AGE}s`)
    .sign(secret());
}

export async function verifySession(token: string): Promise<Session | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as Session;
  } catch {
    return null;
  }
}

export const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production" && (process.env.NEXT_PUBLIC_SITE_URL?.startsWith("https://") ?? true),
  path: "/",
  maxAge: MAX_AGE,
};
