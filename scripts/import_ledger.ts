/** One-off: extract a PDF with Gemini and import its projects into forest.* */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { config } from "dotenv"; config({ path: ".env.local" });
import { extractFromPdf } from "../src/lib/gemini";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const CATS = new Set(["labour", "material", "composite"]);

(async () => {
  const pdf = process.argv[2] || "/Users/vipinkumargautam/forest-dash/Forest Finacial Ledger ralated doc.pdf";
  console.log("Extracting", pdf, "…");
  const { projects } = await extractFromPdf(readFileSync(pdf).toString("base64"));
  console.log("Gemini →", projects.length, "projects");

  const { data: div } = await db.from("divisions").select("id").eq("code", "KWD").single();
  const { data: admin } = await db.from("users").select("id").eq("role", "admin").limit(1).maybeSingle();
  const source = pdf.split("/").pop();
  let imported = 0, skipped = 0, workCount = 0;

  for (const p of projects) {
    const name = (p.name || "").trim(); if (!name) continue;
    const { data: exists } = await db.from("projects").select("id").eq("division_id", div!.id).eq("name", name).eq("year", p.year || "").maybeSingle();
    if (exists) { skipped++; continue; }
    const { data: proj, error } = await db.from("projects").insert({
      division_id: div!.id, range_id: null, name, scheme: p.scheme || null, year: p.year || null,
      kind: p.kind === "anr" || p.kind === "campa" ? p.kind : "anr", area_ha: p.area_ha ?? null,
      source_pdf: source, created_by: admin?.id ?? null,
    }).select("id").single();
    if (error || !proj) { console.warn("skip project", name, error?.message); continue; }
    for (const sp of p.subprojects || []) {
      const { data: sub } = await db.from("subprojects").insert({
        project_id: proj.id, division_id: div!.id, name: (sp.name || "Subproject").trim(), sanctioned: sp.sanctioned ?? null,
      }).select("id").single();
      if (!sub) continue;
      const works = (sp.works || []).filter((w) => w.name).map((w) => ({
        subproject_id: sub.id, project_id: proj.id, division_id: div!.id, name: w.name.trim(),
        category: CATS.has(w.category || "") ? w.category : "labour",
        amount: Number(w.amount) || 0, qty: w.qty ?? null, unit: w.unit || null, rate: w.rate ?? null,
      }));
      if (works.length) { await db.from("works").insert(works); workCount += works.length; }
    }
    imported++;
    console.log("  ✓", name);
  }
  console.log(`\nImported ${imported} projects (${workCount} works), skipped ${skipped}.`);
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
