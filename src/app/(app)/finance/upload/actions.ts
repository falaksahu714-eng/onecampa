"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, requireActiveDivision } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import type { ExtractedProject } from "@/lib/gemini";

const CATS = new Set(["labour", "material", "composite"]);
export type ImportStatus = "fresh" | "revised";

/** Active (non-archived) projects in the current division — for the "which project does this revise?" picker. */
export async function listActiveProjects(): Promise<{ id: string; name: string; year: string | null }[]> {
  const s = await requireSession();
  const divisionId = await requireActiveDivision(s);
  const { data } = await db().from("projects")
    .select("id,name,year").eq("division_id", divisionId).eq("archived", false).order("name");
  return (data ?? []) as { id: string; name: string; year: string | null }[];
}

/** Import extracted projects into the current user's division.
 *  - 'fresh' (default): idempotent — skips a project if (division, name, year) already exists.
 *  - 'revised': always imports; the first new project links to `supersedesId` and that old project is archived. */
export async function importExtracted(
  projects: ExtractedProject[], sourcePdf?: string, importStatus: ImportStatus = "fresh", supersedesId?: string | null,
) {
  const s = await requireSession();
  if (!(s.role === "super_admin" || s.role === "admin" || s.role === "dfo" || s.role === "range_maker"))
    throw new Error("You cannot import projects.");
  const divisionId = await requireActiveDivision(s);
  const supabase = db();
  const revised = importStatus === "revised";
  let imported = 0, skipped = 0;
  let firstNewId: string | null = null;

  for (const p of projects || []) {
    const name = (p.name || "").trim();
    if (!name) continue;
    if (!revised) {
      const { data: exists } = await supabase.from("projects")
        .select("id").eq("division_id", divisionId).eq("name", name).eq("year", p.year || "").maybeSingle();
      if (exists) { skipped++; continue; }
    }

    const { data: proj, error: pErr } = await supabase.from("projects").insert({
      division_id: divisionId, range_id: s.role === "range_maker" ? s.range_id : null,
      name, scheme: p.scheme || null, year: p.year || null,
      kind: p.kind === "anr" || p.kind === "campa" ? p.kind : null,
      area_ha: p.area_ha ?? null, source_pdf: sourcePdf || null, created_by: s.sub,
      import_status: revised ? "revised" : "fresh",
    }).select("id").single();
    if (pErr || !proj) continue;
    if (!firstNewId) firstNewId = proj.id;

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
    await logAudit({ divisionId, session: s, action: "pdf_uploaded", entityType: "project", entityId: proj.id, entityName: name, metadata: { import_status: importStatus, source_pdf: sourcePdf || null } });
  }

  // Revised import supersedes a chosen existing project: link the new one and archive the old.
  if (revised && supersedesId && firstNewId) {
    await supabase.from("projects").update({ revised_from: supersedesId }).eq("id", firstNewId);
    const { data: oldp } = await supabase.from("projects").select("name").eq("id", supersedesId).eq("division_id", divisionId).maybeSingle();
    await supabase.from("projects").update({ archived: true }).eq("id", supersedesId).eq("division_id", divisionId);
    await logAudit({ divisionId, session: s, action: "project_superseded", entityType: "project", entityId: supersedesId, entityName: oldp?.name, metadata: { superseded_by: firstNewId } });
  }

  revalidatePath("/finance/projects");
  return { imported, skipped };
}
