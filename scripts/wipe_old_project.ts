/**
 * DANGER — irreversibly deletes ALL rows from every forest.* table in the OLD
 * Supabase project (the one backed up in .env.local.bak-vknemthg). The new project
 * is a verified complete superset. Schema is left in place; only data is removed.
 *
 * Run explicitly (won't fire without the flag):
 *   pnpm tsx scripts/wipe_old_project.ts --yes-wipe-old
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";

function parseEnv(p: string) {
  const o: Record<string, string> = {};
  for (const l of readFileSync(p, "utf8").split("\n")) { const m = l.match(/^([A-Z0-9_]+)=(.*)$/); if (m) o[m[1]] = m[2]; }
  return o;
}

if (!process.argv.includes("--yes-wipe-old")) {
  console.error("Refusing: pass --yes-wipe-old to confirm the irreversible wipe.");
  process.exit(1);
}

const old = parseEnv(".env.local.bak-vknemthg");
const url = old.NEXT_PUBLIC_SUPABASE_URL;
// SAFETY: only ever run against the OLD project, never the new one.
if (!url.includes("vknemthgkkbseucxgmyc") || url.includes("fvdhmqukkhbfawmtilme")) {
  console.error("✗ Refusing: target is not the expected OLD project:", url); process.exit(1);
}
const db = createClient(url, old.SUPABASE_SERVICE_ROLE_KEY, { db: { schema: "forest" }, auth: { persistSession: false } });

// child → parent (FK-safe)
const ORDER = ["extraction_jobs", "tracker_status", "tracker_tasks", "sanction_rows", "sanction_letters",
  "vouchers", "voucher_counters", "works", "subprojects", "projects", "sor_rates", "users",
  "compartments", "circles", "beats", "ranges", "sub_divisions", "divisions"];

(async () => {
  console.log("WIPING old project:", url, "\n");
  for (const t of ORDER) {
    const { error } = await db.from(t).delete().neq("id", "00000000-0000-0000-0000-000000000000");
    const { count } = await db.from(t).select("*", { count: "exact", head: true });
    console.log(`${t.padEnd(17)} ${error ? "ERR " + error.message : "deleted → remaining " + count}`);
  }
  console.log("\nDone. Old project emptied.");
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
