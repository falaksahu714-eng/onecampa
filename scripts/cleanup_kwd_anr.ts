/**
 * One-off: remove non-CAMPA (kind='anr') projects from the Kawardha (KWD) division.
 * Subprojects and works cascade-delete; vouchers (none reference these) are set-null.
 *
 *   pnpm tsx scripts/cleanup_kwd_anr.ts            # dry-run: list what would be deleted
 *   pnpm tsx scripts/cleanup_kwd_anr.ts --commit   # actually delete
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const COMMIT = process.argv.includes("--commit");

(async () => {
  const { data: div } = await db.from("divisions").select("id,code,name").eq("code", "KWD").maybeSingle();
  if (!div) { console.error("✗ KWD division not found"); process.exit(1); }
  console.log(`Division: ${div.name} (${div.code})`);

  const { data: anr } = await db.from("projects")
    .select("id,name,kind,scheme,source_pdf").eq("division_id", div.id).neq("kind", "campa");
  const targets = (anr ?? []).filter((p: any) => p.kind !== "campa"); // kind='anr' or null
  if (!targets.length) { console.log("Nothing to delete — no non-CAMPA projects in KWD."); process.exit(0); }

  console.log(`\nNon-CAMPA projects to delete (${targets.length}):`);
  for (const p of targets) console.log(`  · ${p.name}  [kind=${p.kind ?? "null"}]  ${p.source_pdf ?? ""}`);

  if (!COMMIT) { console.log("\nDry-run only. Re-run with --commit to delete."); process.exit(0); }

  const ids = targets.map((p: any) => p.id);
  const { error } = await db.from("projects").delete().in("id", ids);
  if (error) { console.error("✗ delete failed:", error.message); process.exit(1); }

  // best-effort audit entries
  for (const p of targets) {
    await db.from("audit_log").insert({
      division_id: div.id, actor_id: null, actor_name: "cleanup-script",
      action: "project_deleted", entity_type: "project", entity_id: p.id, entity_name: p.name,
      metadata: { reason: "non-CAMPA cleanup", kind: p.kind },
    });
  }
  console.log(`\n✅ Deleted ${ids.length} non-CAMPA project(s) from KWD.`);
  const { count } = await db.from("projects").select("id", { count: "exact", head: true }).eq("division_id", div.id);
  console.log(`Remaining projects in KWD: ${count}`);
  process.exit(0);
})();
