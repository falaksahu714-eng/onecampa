/**
 * Batch-import a folder of coupe PDFs into forest.* using Gemini.
 * Page-splits each PDF (avoids timeouts, truncation, and the 20MB inline limit
 * for scanned PDFs), extracts each batch, merges, then inserts.
 *
 *   pnpm tsx scripts/batch_import.ts /path/to/folder
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, readdirSync } from "fs";
import { join } from "path";
import { config } from "dotenv"; config({ path: ".env.local" });
import { extractFromPdfBytes, type ExtractedProject } from "../src/lib/gemini";

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const CATS = new Set(["labour", "material", "composite"]);

/** Whole-PDF extraction (this offline script has no serverless timeout), which
 *  preserves the coupe→year→work hierarchy. Large scanned PDFs auto-use the File API. */
async function extractPdf(path: string): Promise<ExtractedProject[]> {
  const t = Date.now();
  const r = await extractFromPdfBytes(readFileSync(path));
  process.stdout.write(`    extracted in ${((Date.now() - t) / 1000).toFixed(0)}s\n`);
  return r.projects;
}

async function insertProjects(
  projects: ExtractedProject[], divId: string, adminId: string | null, source: string, rangeByName: Map<string, string>
) {
  let imported = 0, workCount = 0;
  const stem = source.replace(/\.pdf$/i, "");
  for (const p of projects) {
    const base = (p.name || "").trim(); if (!base) continue;
    // unique identifier = कक्ष क्रमांक (from PDF, else filename) + रकबा (area)
    const comp = (p.compartment || "").trim() || stem;
    const rakba = p.area_ha != null ? `${p.area_ha} हे` : "";
    const idParts = [comp ? `कक्ष ${comp}` : "", rakba].filter(Boolean).join(" · ");
    const name = idParts ? `${base} — ${idParts}` : base;
    const rangeId = p.range ? rangeByName.get(p.range.trim()) ?? null : null;
    // dedup by the unique (name, source_pdf)
    const { data: exists } = await db.from("projects").select("id").eq("division_id", divId).eq("name", name).eq("source_pdf", source).maybeSingle();
    if (exists) continue;
    const { data: proj, error } = await db.from("projects").insert({
      division_id: divId, range_id: rangeId, name, scheme: p.scheme || null, year: p.year || null,
      kind: p.kind === "campa" ? "campa" : "anr", area_ha: p.area_ha ?? null, source_pdf: source, created_by: adminId,
    }).select("id").single();
    if (error || !proj) { console.warn("    skip project", name, error?.message); continue; }
    for (const sp of p.subprojects || []) {
      const { data: sub } = await db.from("subprojects").insert({
        project_id: proj.id, division_id: divId, name: (sp.name || "Subproject").trim(), sanctioned: sp.sanctioned ?? null,
      }).select("id").single();
      if (!sub) continue;
      const works = (sp.works || []).filter((w) => w.name).map((w) => ({
        subproject_id: sub.id, project_id: proj.id, division_id: divId, name: w.name.trim(),
        category: CATS.has(w.category || "") ? w.category : "labour",
        amount: Number(w.amount) || 0, qty: w.qty ?? null, unit: w.unit || null, rate: w.rate ?? null,
      }));
      if (works.length) { await db.from("works").insert(works); workCount += works.length; }
    }
    imported++;
  }
  return { imported, workCount };
}

import { statSync } from "fs";
import { basename, dirname } from "path";

(async () => {
  // arg is either a folder (process all PDFs) or one/more explicit .pdf paths (for parallel workers)
  const args = process.argv.slice(2);
  let folder: string, pdfs: string[];
  if (args.length && args.every((a) => a.toLowerCase().endsWith(".pdf"))) {
    folder = dirname(args[0]);
    pdfs = args.map((a) => basename(a));
  } else {
    folder = args[0] || "/Users/vipinkumargautam/forest-dash/import";
    if (statSync(folder).isFile()) { pdfs = [basename(folder)]; folder = dirname(folder); }
    else pdfs = readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
  }
  const { data: div } = await db.from("divisions").select("id").eq("code", "KWD").single();
  const { data: admin } = await db.from("users").select("id").eq("role", "admin").limit(1).maybeSingle();
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", div!.id);
  const rangeByName = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));
  console.log(`Importing ${pdfs.length} PDFs from ${folder}\n`);
  let totProj = 0, totWork = 0;
  for (const f of pdfs) {
    console.log(`▸ ${f}`);
    try {
      const projects = await extractPdf(join(folder, f));
      const { imported, workCount } = await insertProjects(projects, div!.id, admin?.id ?? null, f, rangeByName);
      console.log(`  ✓ ${imported} projects, ${workCount} works\n`);
      totProj += imported; totWork += workCount;
    } catch (e: any) { console.warn(`  ✗ ${f}: ${e.message}\n`); }
  }
  console.log(`\nDONE. Imported ${totProj} projects, ${totWork} works from ${pdfs.length} PDFs.`);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
