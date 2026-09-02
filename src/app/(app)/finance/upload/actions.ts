"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, requireActiveDivision } from "@/lib/auth";
import type { ExtractedProject } from "@/lib/gemini";

const CATS = new Set(["labour", "material", "composite"]);

/** Idempotent import of extracted projects into the current user's division.
 *  Skips a project if one with the same (division, name, year) already exists. */
export async function importExtracted(projects: ExtractedProject[], sourcePdf?: string) {
  const s = await requireSession();
  if (!(s.role === "super_admin" || s.role === "admin" || s.role === "dfo" || s.role === "range_maker"))
    throw new Error("You cannot import projects.");
  const divisionId = await requireActiveDivision(s);
  const supabase = db();
  let imported = 0, skipped = 0;

  for (const p of projects || []) {
    const name = (p.name || "").trim();
    if (!name) continue;
    const { data: exists } = await supabase.from("projects")
      .select("id").eq("division_id", divisionId).eq("name", name).eq("year", p.year || "").maybeSingle();
    if (exists) { skipped++; continue; }

    const { data: proj, error: pErr } = await supabase.from("projects").insert({
      division_id: divisionId, range_id: s.role === "range_maker" ? s.range_id : null,
      name, scheme: p.scheme || null, year: p.year || null,
      kind: p.kind === "anr" || p.kind === "campa" ? p.kind : null,
      area_ha: p.area_ha ?? null, source_pdf: sourcePdf || null, created_by: s.sub,
    }).select("id").single();
    if (pErr || !proj) continue;

    for (const sp of p.subprojects || []) {
      const { data: sub } = await supabase.from("subprojects").insert({
        project_id: proj.id, division_id: divisionId,
        name: (sp.name || "Subproject").trim(), sanctioned: sp.sanctioned ?? null,
      }).select("id").single();
      if (!sub) continue;
      const works = (sp.works || []).filter((w) => w.name).map((w) => ({
        subproject_id: sub.id, project_id: proj.id, division_id: divisionId,
        name: w.name.trim(), category: CATS.has(w.category || "") ? w.category : "labour",
        amount: Number(w.amount) || 0, qty: w.qty ?? null, unit: w.unit || null, rate: w.rate ?? null,
      }));
      if (works.length) await supabase.from("works").insert(works);
    }
    imported++;
  }
  revalidatePath("/finance/projects");
  return { imported, skipped };
}
