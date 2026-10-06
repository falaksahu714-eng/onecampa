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
async function extractPdf(path: string, ranges?: string[]): Promise<ExtractedProject[]> {
  const t = Date.now();
  const r = await extractFromPdfBytes(readFileSync(path), ranges);
  process.stdout.write(`    extracted in ${((Date.now() - t) / 1000).toFixed(0)}s\n`);
  return r.projects;
}

async function insertProjects(
  projects: ExtractedProject[], divId: string, adminId: string | null, source: string, rangeByName: Map<string, string>
) {
  let imported = 0, workCount = 0;
  const stem = source.replace(/\.pdf$/i, "");
  let idx = 0;
  for (const p of projects) {
    const base = (p.name || "").trim(); if (!base) continue;
    idx++;
    // unique identifier = कक्ष क्रमांक + रकबा (area). Only use the कक्ष if the PDF
    // actually stated one (never the filename); else fall back to रकबा / a serial.
    const comp = (p.compartment || "").trim();
    const usableComp = comp && comp.toLowerCase() !== stem.toLowerCase() && !/docscanner|whatsapp|\.pdf/i.test(comp);
    const rakba = p.area_ha != null && p.area_ha > 0 ? `${p.area_ha} हे` : "";
    const idParts = [usableComp ? `कक्ष ${comp}` : "", rakba].filter(Boolean).join(" · ")
      || (projects.length > 1 ? `#${idx}` : "");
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
  // args: a folder (default), plus optional flags:
  //   --shard=i/n   process only every n-th file (for parallel workers)
  //   --all         also (re)process files already imported (default: skip them)
  const raw = process.argv.slice(2);
  const flags = raw.filter((a) => a.startsWith("--"));
  const positional = raw.filter((a) => !a.startsWith("--"));
  const shardFlag = flags.find((f) => f.startsWith("--shard="))?.split("=")[1];
  const skipDone = !flags.includes("--all");

  let folder: string, pdfs: string[];
  if (positional.length && positional.every((a) => a.toLowerCase().endsWith(".pdf"))) {
    folder = dirname(positional[0]);
    pdfs = positional.map((a) => basename(a));
  } else {
    folder = positional[0] || "/Users/vipinkumargautam/forest-dash/import";
    if (statSync(folder).isFile()) { pdfs = [basename(folder)]; folder = dirname(folder); }
    else pdfs = readdirSync(folder).filter((f) => f.toLowerCase().endsWith(".pdf")).sort();
  }
  const code = (flags.find((f) => f.startsWith("--division="))?.split("=")[1] || "KWD").toUpperCase();
  const { data: div } = await db.from("divisions").select("id").eq("code", code).single();
  if (!div) { console.error(`✗ Division ${code} not found — seed it first.`); process.exit(1); }
  const { data: admin } = await db.from("users").select("id").eq("role", "admin").eq("division_id", div.id).limit(1).maybeSingle();
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", div.id);
  const rangeByName = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));
  const rangeNames = (ranges ?? []).map((r: any) => r.name);

  // skip PDFs already imported (by source_pdf)
  if (skipDone) {
    const { data: done } = await db.from("projects").select("source_pdf");
    const doneSet = new Set((done ?? []).map((d: any) => d.source_pdf));
    pdfs = pdfs.filter((f) => !doneSet.has(f));
  }
  // shard for parallel workers: --shard=i/n → every n-th file
  if (shardFlag) {
    const [i, n] = shardFlag.split("/").map(Number);
    pdfs = pdfs.filter((_, idx) => idx % n === i);
  }
  console.log(`Importing ${pdfs.length} PDFs from ${folder}${shardFlag ? ` (shard ${shardFlag})` : ""}\n`);
  let totProj = 0, totWork = 0;
  for (const f of pdfs) {
    console.log(`▸ ${f}`);
    try {
      const projects = await extractPdf(join(folder, f), rangeNames);
      const { imported, workCount } = await insertProjects(projects, div.id, admin?.id ?? null, f, rangeByName);
      console.log(`  ✓ ${imported} projects, ${workCount} works\n`);
      totProj += imported; totWork += workCount;
    } catch (e: any) { console.warn(`  ✗ ${f}: ${e.message}\n`); }
  }
  console.log(`\nDONE. Imported ${totProj} projects, ${totWork} works from ${pdfs.length} PDFs.`);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
