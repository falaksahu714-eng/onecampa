/** End-to-end auth verification against the live seeded DB + running server. */
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import { SignJWT } from "jose";
import { config } from "dotenv";
config({ path: ".env.local" });

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const db = createClient(url, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const secret = new TextEncoder().encode(process.env.SESSION_SECRET!);
const BASE = "http://127.0.0.1:3000";
const TEMP = "Forest@2026";

async function sign(u: any) {
  return new SignJWT({ sub: u.id, name: u.full_name, email: u.email, role: u.role, division_id: u.division_id, range_id: u.range_id })
    .setProtectedHeader({ alg: "HS256" }).setIssuedAt().setExpirationTime("12h").sign(secret);
}
async function code(path: string, cookie?: string) {
  const r = await fetch(BASE + path, { headers: cookie ? { cookie } : {}, redirect: "manual" });
  return { status: r.status, loc: r.headers.get("location") };
}

(async () => {
  let pass = 0, fail = 0;
  const ok = (c: boolean, m: string) => { console.log((c ? "✓" : "✗") + " " + m); c ? pass++ : fail++; };

  // 1. data + password integrity
  const { data: admin } = await db.from("users").select("*").eq("email", "pchandel111@gmail.com").single();
  const { data: dfo } = await db.from("users").select("*").eq("email", "dfokabirdham@gmail.com").single();
  const { data: maker } = await db.from("users").select("*").eq("email", "devbatikorram380@gmail.com").single();
  ok(!!admin && admin.role === "admin" && !!admin.division_id, "admin Praful Chandel exists, role=admin, has division");
  ok(!!dfo && dfo.role === "dfo", "DFO Nikhil Agrawal exists, role=dfo");
  ok(!!maker && maker.role === "range_maker" && !!maker.range_id, "maker Debati Korram has range_id");
  ok(await bcrypt.compare(TEMP, admin.password_hash), "admin temp password verifies via bcrypt");
  ok(!(await bcrypt.compare("wrongpass", admin.password_hash)), "wrong password rejected");

  const { count: userCount } = await db.from("users").select("id", { count: "exact", head: true });
  const { count: rangeCount } = await db.from("ranges").select("id", { count: "exact", head: true });
  ok(userCount === 20, `20 officers seeded (got ${userCount})`);
  ok(rangeCount === 9, `9 ranges seeded (got ${rangeCount})`);

  // 2. middleware gating (no cookie)
  ok((await code("/finance/dashboard")).status === 307, "unauth /finance/dashboard → redirect");
  ok((await code("/admin/users")).status === 307, "unauth /admin/users → redirect");

  // 3. session cookie lets protected routes through
  const adminCookie = "ff_session=" + (await sign(admin));
  const makerCookie = "ff_session=" + (await sign(maker));
  ok((await code("/finance/dashboard", adminCookie)).status === 200, "admin cookie → dashboard 200");
  ok((await code("/admin/users", adminCookie)).status === 200, "admin cookie → /admin/users 200");
  const makerAdmin = await code("/admin/users", makerCookie);
  ok(makerAdmin.status === 307 && (makerAdmin.loc || "").includes("/finance/dashboard"), "maker cookie → /admin blocked (redirect to dashboard)");
  ok((await code("/finance/dashboard", makerCookie)).status === 200, "maker cookie → dashboard 200");

  console.log(`\n${pass} passed, ${fail} failed`);
  process.exit(fail ? 1 : 0);
})();
