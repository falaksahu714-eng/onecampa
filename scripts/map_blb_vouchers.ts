/**
 * Map the imported Balodabazar vouchers to their APO project by work-type, preferring the
 * project in the voucher's range, and create a voucher_allocation so the amount rolls up
 * into that project's disbursed/budget. Idempotent (re-maps + rewrites each voucher's allocation).
 *
 *   pnpm tsx scripts/map_blb_vouchers.ts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});

// work-type tag for a PROJECT (from its name) — order matters (npv before plantation)
function projTag(name: string): string {
  if (/fire management|40% of interest|अग्नि/i.test(name)) return "fire";
  if (/कुओं|कुआं|ढंकना|ढकना|well/i.test(name)) return "well";
  if (/npv|नदीतट/i.test(name)) return "npv";
  if (/बांस|bamboo|rehabilitation/i.test(name)) return "bamboo";
  if (/चारागाह|wildlife habitat/i.test(name)) return "charagah";
  if (/वाहन|चालक|पी\.?ओ\.?एल|pol/i.test(name)) return "pol";
  if (/संवेदनशील|casual/i.test(name)) return "casual";
  if (/वृक्षारोपण|compensatory|afforestation|क्षतिपूर्ति|रोपण/i.test(name)) return "plantation";
  return "misc";
}
// work-type tag for a VOUCHER (from its narrative + head) — specific types before fire
function voucherTag(text: string): string {
  if (/कुओं|कुआं|कुऑ|ढंकना|ढकना|खुले कु/.test(text)) return "well";
  if (/गेबियन|नरवा|केलपानी|रपटा|नाला/.test(text)) return "npv";
  if (/बांस|bamboo/i.test(text)) return "bamboo";
  if (/चारागाह/.test(text)) return "charagah";
  if (/वाहन|चालक|पी\.?ओ\.?एल|डीजल|pol|पंचर|मोटर साय?कल/i.test(text)) return "pol";
  if (/वृक्षारोपण|पौधरोपण|क्षतिपूर्ति|रोपण|प्लांटेशन|नर्सरी|पौधा|पौध\s|plantation/i.test(text)) return "plantation";
  if (/संवेदनशील/.test(text)) return "casual";
  if (/अग्नि|फायर|fire/i.test(text)) return "fire";
  return "misc";
}

(async () => {
  const { data: div } = await db.from("divisions").select("id").eq("code", "BLB").single();
  if (!div) throw new Error("BLB division not found");
  const { data: projs } = await db.from("projects").select("id,name,range_id").eq("division_id", div.id).eq("source_pdf", "blb-apo-2025-26");
  const pids = (projs ?? []).map((p: any) => p.id);
  const { data: subs } = await db.from("subprojects").select("id,project_id").in("project_id", pids);
  const subByProj = new Map((subs ?? []).map((s: any) => [s.project_id, s.id]));
  const { data: bud } = await db.from("v_project_budget").select("project_id,sanctioned").in("project_id", pids);
  const sancByProj = new Map((bud ?? []).map((b: any) => [b.project_id, Number(b.sanctioned) || 0]));
  // candidates per tag
  const byTag = new Map<string, any[]>();
  for (const p of projs ?? []) {
    const tag = projTag(p.name);
    (byTag.get(tag) ?? byTag.set(tag, []).get(tag)!).push({ ...p, sub: subByProj.get(p.id), sanctioned: sancByProj.get(p.id) ?? 0 });
  }
  // prefer a project in the voucher's range; within the chosen pool, the largest (main) project
  const pick = (tag: string, vrange: string | null) => {
    const cands = byTag.get(tag) ?? [];
    if (!cands.length) return null;
    const inRange = cands.filter((c) => c.range_id && c.range_id === vrange);
    const pool = inRange.length ? inRange : cands;
    return [...pool].sort((a, b) => b.sanctioned - a.sanctioned)[0];
  };

  // all BLB vouchers (only the imported ones, not the KWD-style demos — these have no project yet)
  const { data: vs } = await db.from("vouchers").select("id,narrative,head_of_service,range_id,total_amount,project_name").eq("division_id", div.id);
  console.log(`Mapping ${vs?.length} vouchers across ${projs?.length} projects…\n`);

  const dist: Record<string, number> = {};
  const projCount: Record<string, number> = {};
  let mapped = 0, unmapped = 0;
  for (const v of vs ?? []) {
    const text = `${v.narrative || ""} ${v.head_of_service || ""}`;
    const tag = voucherTag(text);
    const proj = pick(tag, v.range_id) || pick("misc", v.range_id);
    dist[tag] = (dist[tag] || 0) + 1;
    if (!proj) { unmapped++; continue; }
    // rewrite this voucher's allocation + single-link fields
    await db.from("voucher_allocations").delete().eq("voucher_id", v.id);
    await db.from("voucher_allocations").insert({ voucher_id: v.id, project_id: proj.id, subproject_id: proj.sub ?? null, work_id: null, amount: Number(v.total_amount) || 0 });
    await db.from("vouchers").update({ project_id: proj.id, subproject_id: proj.sub ?? null, project_name: proj.name }).eq("id", v.id);
    projCount[proj.name] = (projCount[proj.name] || 0) + 1;
    mapped++;
  }

  console.log("By work-type:", Object.entries(dist).sort((a, b) => b[1] - a[1]).map(([k, n]) => `${k}:${n}`).join("  "));
  console.log("\nVouchers mapped per project:");
  for (const [name, n] of Object.entries(projCount).sort((a, b) => b[1] - a[1])) console.log(`  ${String(n).padStart(3)}  ${name.slice(0, 70)}`);
  console.log(`\nDone. ${mapped} vouchers mapped, ${unmapped} left unmapped.`);
  process.exit(0);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
