/**
 * Delete a whole division and all its data from forest.* (current project).
 * Nearly every child table references divisions(id) ON DELETE CASCADE, so deleting
 * the division row removes its ranges/projects/works/vouchers/users/etc. The two
 * non-cascade references (profiles, extraction_jobs) are cleared first.
 *
 *   pnpm tsx scripts/wipe_division.ts --code=BAS --yes
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const code = (process.argv.find((a) => a.startsWith("--code="))?.split("=")[1] || "").toUpperCase();
if (!code) { console.error("✗ pass --code=XXX"); process.exit(1); }
if (!process.argv.includes("--yes")) { console.error(`Refusing: pass --yes to confirm deleting division ${code}.`); process.exit(1); }

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});

(async () => {
  const { data: div, error } = await db.from("divisions").select("id,name,code").eq("code", code).maybeSingle();
  if (error) { console.error("✗", error.message); process.exit(1); }
  if (!div) { console.log(`Division ${code} not found — nothing to do.`); return; }
  console.log(`Deleting division ${div.name} (${div.code}) id=${div.id} …`);

  // non-cascade division refs — clear first (usually 0 rows for a demo division)
  for (const t of ["profiles", "extraction_jobs"]) {
    const { error: e } = await db.from(t).delete().eq("division_id", div.id);
    console.log(`  ${t}: ${e ? "skip (" + e.message + ")" : "cleared"}`);
  }

  const { error: delErr } = await db.from("divisions").delete().eq("id", div.id);
  if (delErr) { console.error("✗ division delete failed:", delErr.message); process.exit(1); }

  const { count } = await db.from("divisions").select("*", { count: "exact", head: true }).eq("code", code);
  console.log(`✓ Division ${code} removed (cascade). Remaining with code ${code}: ${count}`);
  const { data: left } = await db.from("divisions").select("name,code").order("name");
  console.log("Remaining divisions:", (left ?? []).map((d: any) => d.code).join(", "));
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
