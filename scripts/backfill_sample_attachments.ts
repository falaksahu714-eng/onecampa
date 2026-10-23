/**
 * Attach the scanned supporting documents (page 2) to the two Kawardha sample vouchers.
 * Idempotent — skips a voucher that already has attachments. Run after migration 0019.
 *   pnpm tsx scripts/backfill_sample_attachments.ts
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync } from "fs";
import { homedir } from "os";
import { join } from "path";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const DL = join(homedir(), "Downloads");
const BUCKET = "voucher-attachments";

// challan → list of local scan files (in ~/Downloads) to attach as page-2 supporting docs
const MAP: Record<string, string[]> = {
  "VCH-KWD-2026-0006": ["WhatsApp Image 2026-10-23 at 12.03.50 PM.jpeg", "WhatsApp Image 2026-10-23 at 12.03.50 PM (1).jpeg"],
  "VCH-KWD-2026-0007": ["WhatsApp Image 2026-10-23 at 11.50.50 AM.jpeg"],
};

(async () => {
  for (const [challan, files] of Object.entries(MAP)) {
    const { data: v } = await db.from("vouchers").select("id,attachments").eq("challan_no", challan).maybeSingle();
    if (!v) { console.log(`• ${challan}: voucher not found, skip`); continue; }
    if ((v.attachments ?? []).length) { console.log(`• ${challan}: already has attachments, skip`); continue; }
    const atts: any[] = [];
    for (const name of files) {
      const p = join(DL, name);
      if (!existsSync(p)) { console.log(`  ✗ missing file: ${name}`); continue; }
      const bytes = readFileSync(p);
      const path = `${v.id}/${Date.now()}-${name.replace(/[^\w.\-]+/g, "_")}`;
      const { error } = await db.storage.from(BUCKET).upload(path, bytes, { contentType: "image/jpeg", upsert: false });
      if (error) { console.log(`  ✗ upload ${name}: ${error.message}`); continue; }
      atts.push({ path, name, type: "image/jpeg", size: bytes.length, uploaded_at: new Date().toISOString() });
      console.log(`  ✓ uploaded ${name}`);
    }
    if (atts.length) {
      await db.from("vouchers").update({ attachments: atts }).eq("id", v.id);
      console.log(`✓ ${challan}: ${atts.length} attachment(s)`);
    }
  }
  process.exit(0);
})();
