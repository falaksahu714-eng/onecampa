/**
 * Demo seed: replicate the two Kawardha sample vouchers (labour ₹22,010 and
 * first-aid material ₹2,89,411) into Surajpur (SUR) so the Surajpur admin login
 * can show them for demonstration. Copies content AND the bill attachments.
 *
 * Raised (Ranger-verified) by the Surajpur range_maker, pending SDO — same state
 * as the KWD demo, so the full certify → pass chain can be walked in SUR too.
 *
 * Re-runnable: deletes any earlier copy (by narrative signature) + its attachments first.
 *
 *   pnpm tsx scripts/seed_sur_demo_vouchers.ts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const BUCKET = "voucher-attachments";

async function copyAttachments(fromAtts: any[], toVoucherId: string) {
  const out: any[] = [];
  for (const a of fromAtts ?? []) {
    const { data: blob, error } = await db.storage.from(BUCKET).download(a.path);
    if (error || !blob) { console.warn("   ! could not download", a.path, error?.message); continue; }
    const buf = Buffer.from(await blob.arrayBuffer());
    const safe = String(a.name || "file").replace(/[^\w.\-]+/g, "_").slice(-80);
    const newPath = `${toVoucherId}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
    const up = await db.storage.from(BUCKET).upload(newPath, buf, { contentType: a.type || "application/octet-stream", upsert: true });
    if (up.error) { console.warn("   ! could not upload copy", up.error.message); continue; }
    out.push({ path: newPath, name: a.name, type: a.type, size: a.size ?? buf.length, uploaded_at: new Date().toISOString() });
  }
  return out;
}

(async () => {
  const { data: sur } = await db.from("divisions").select("id,code").eq("code", "SUR").maybeSingle();
  if (!sur) { console.error("✗ SUR division not found"); process.exit(1); }
  const { data: rng } = await db.from("ranges").select("id,name").eq("division_id", sur.id).eq("name", "Surajpur").maybeSingle();
  if (!rng) { console.error("✗ Surajpur range not found"); process.exit(1); }
  const { data: maker } = await db.from("users").select("id,full_name").eq("division_id", sur.id).eq("role", "range_maker").eq("range_id", rng.id).maybeSingle();
  const raised_by = maker?.id ?? null;

  // pull the two KWD samples to clone
  const { data: src } = await db.from("vouchers").select("*").in("challan_no", ["VCH-KWD-2026-0006", "VCH-KWD-2026-0007"]).order("challan_no");
  if (!src?.length) { console.error("✗ KWD sample vouchers not found"); process.exit(1); }

  const sigOf = (v: any) => (v.narrative || "").includes("GEETA AROGYA AGENCY") ? "GEETA AROGYA AGENCY" : "दमगढ़ नाला";

  // remove earlier SUR copies (+ their attachment files) so re-runs stay clean
  for (const v of src) {
    const sig = sigOf(v);
    const { data: old } = await db.from("vouchers").select("id,attachments").eq("division_id", sur.id).ilike("narrative", `%${sig}%`);
    for (const o of old ?? []) {
      const paths = (o.attachments ?? []).map((a: any) => a.path);
      if (paths.length) await db.storage.from(BUCKET).remove(paths);
      await db.from("vouchers").delete().eq("id", o.id);
    }
  }

  // next challan in the VCH-SUR-2026- sequence (after cleanup)
  const prefix = "VCH-SUR-2026-";
  const { data: last } = await db.from("vouchers").select("challan_no").like("challan_no", `${prefix}%`).order("challan_no", { ascending: false }).limit(1);
  let n = last?.[0] ? parseInt(String(last[0].challan_no).slice(prefix.length), 10) || 0 : 0;

  const now = new Date().toISOString();
  for (const v of src) {
    n += 1;
    const challan_no = prefix + String(n).padStart(4, "0");
    // create the voucher first (need its id to key the copied attachments)
    const { data: ins, error } = await db.from("vouchers").insert({
      challan_no, division_id: sur.id, range_id: rng.id,
      project_id: null, subproject_id: null, work_id: null, project_name: null,
      head_of_service: v.head_of_service, narrative: v.narrative,
      payee_name: null, payee_contact: null, particulars: [],
      labour_mandays: null, labour_rate: null, labour_amount: null,
      gst_rate: null, gst_amount: null, tds_rate: null, tds_amount: null,
      total_amount: v.total_amount, net_payable: v.net_payable ?? v.total_amount, amount_words: v.amount_words,
      work_from: v.work_from, work_to: v.work_to,
      status: "raised", raised_by, raised_at: now, certified_by: null, certified_at: null, passed_by: null, passed_at: null,
      created_at: now, attachments: [],
    }).select("id").single();
    if (error) { console.error(`✗ ${challan_no}: ${error.message}`); continue; }

    const atts = await copyAttachments(v.attachments ?? [], ins.id);
    if (atts.length) await db.from("vouchers").update({ attachments: atts }).eq("id", ins.id);
    console.log(`✓ ${challan_no} — ₹${v.total_amount} · ${sigOf(v)} · ${atts.length} attachment(s) · raised by ${maker?.full_name ?? "—"}`);
  }
  process.exit(0);
})();
