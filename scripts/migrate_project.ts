/**
 * Copy ALL forest.* data from the current (SOURCE) Supabase project to a DEST project.
 * IDs are preserved so every foreign key lines up. Idempotent (upsert on id).
 *
 * SOURCE = the project in .env.local (NEXT_PUBLIC_SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY).
 * DEST   = passed via env: MIGRATE_DEST_URL + MIGRATE_DEST_KEY.
 *
 *   MIGRATE_DEST_URL=https://xxx.supabase.co MIGRATE_DEST_KEY=<service> \
 *     pnpm tsx scripts/migrate_project.ts
 *
 * The DEST project must already have the `forest` schema (run APPLY_ALL.sql + 0004
 * in its SQL editor) and expose the `forest` schema in API settings.
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest";
const srcUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const srcKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const dstUrl = process.env.MIGRATE_DEST_URL!;
const dstKey = process.env.MIGRATE_DEST_KEY!;
if (!srcUrl || !srcKey || !dstUrl || !dstKey) {
  console.error("✗ Need SOURCE (.env.local) + MIGRATE_DEST_URL + MIGRATE_DEST_KEY");
  process.exit(1);
}
if (dstUrl === srcUrl) { console.error("✗ DEST equals SOURCE — refusing."); process.exit(1); }

const src = createClient(srcUrl, srcKey, { db: { schema: SCHEMA }, auth: { persistSession: false } });
const dst = createClient(dstUrl, dstKey, { db: { schema: SCHEMA }, auth: { persistSession: false } });

// Parent → child (FK-safe) order.
const TABLES = [
  "divisions", "sub_divisions", "ranges", "beats", "circles", "compartments",
  "sor_rates", "users",
  "projects", "subprojects", "works",
  "voucher_counters", "vouchers",
  "sanction_letters", "sanction_rows",
  "tracker_tasks", "tracker_status",
  "extraction_jobs",
];

const PAGE = 1000;   // read page size
const CHUNK = 500;   // write chunk size

async function copyTable(table: string) {
  let from = 0, total = 0;
  for (;;) {
    const { data, error } = await src.from(table).select("*").range(from, from + PAGE - 1);
    if (error) { console.warn(`  ✗ read ${table}: ${error.message}`); return; }
    if (!data || data.length === 0) break;
    for (let i = 0; i < data.length; i += CHUNK) {
      const chunk = data.slice(i, i + CHUNK);
      const { error: wErr } = await dst.from(table).upsert(chunk, { onConflict: "id" });
      if (wErr) { console.warn(`  ✗ write ${table} [${from + i}]: ${wErr.message}`); return; }
    }
    total += data.length;
    if (data.length < PAGE) break;
    from += PAGE;
  }
  // verify count on dest
  const { count } = await dst.from(table).select("*", { count: "exact", head: true });
  console.log(`  ✓ ${table.padEnd(18)} copied ${total} → dest now has ${count}`);
}

(async () => {
  console.log(`Migrating\n  from ${srcUrl}\n  to   ${dstUrl}\n`);
  for (const t of TABLES) await copyTable(t);
  console.log("\nDone. Verify counts above match the source.");
})();
