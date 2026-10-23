"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, activeDivisionId, requireActiveDivision } from "@/lib/auth";
import { logAudit } from "@/lib/audit";
import type { Session } from "@/lib/session";

export type ActionResult = { ok: true } | { ok: false; error: string };

function canEdit(s: Session) {
  return s.role === "super_admin" || s.role === "admin" || s.role === "dfo" || s.role === "range_maker";
}
const num = (v: FormDataEntryValue | null) => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const str = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t || null;
};

/** Wrap an action body: enforce edit permission, catch errors → {ok,error}. */
async function withGuard(fn: (s: Session) => Promise<void>): Promise<ActionResult> {
  try {
    const s = await requireSession();
    if (!canEdit(s)) return { ok: false, error: "You do not have permission to edit projects." };
    await fn(s);
    revalidatePath("/finance/projects");
    return { ok: true };
  } catch (e: any) {
    return { ok: false, error: e?.message || "Something went wrong." };
  }
}

/**
 * Ownership gate for by-id project edits:
 * - Everyone: the project must belong to the ACTIVE division (blocks cross-division edits by id).
 * - A Maker may only touch projects in their own range (DFO/Admin/super_admin: any in the division).
 */
async function assertRange(s: Session, projectId: string | null) {
  if (!projectId) return;
  const { data } = await db().from("projects").select("range_id, division_id").eq("id", projectId).maybeSingle();
  if (!data) throw new Error("Project not found.");
  if (data.division_id !== (await activeDivisionId(s))) throw new Error("This project is outside your division.");
  if (s.role === "range_maker" && data.range_id !== s.range_id) throw new Error("This project is outside your range.");
}
async function projectOfSub(id: string): Promise<string | null> {
  const { data } = await db().from("subprojects").select("project_id").eq("id", id).maybeSingle();
  return data?.project_id ?? null;
}
async function projectOfWork(id: string): Promise<string | null> {
  const { data } = await db().from("works").select("project_id").eq("id", id).maybeSingle();
  return data?.project_id ?? null;
}

// ---------- projects ----------
export async function createProject(fd: FormData): Promise<ActionResult> {
  return withGuard(async (s) => {
    const name = str(fd.get("name"));
    if (!name) throw new Error("Project name is required.");
    const divId = await requireActiveDivision(s);
    const scheme = str(fd.get("scheme")), year = str(fd.get("year")), kind = (str(fd.get("kind")) as "anr" | "campa" | null) ?? null;
    const { data: proj, error } = await db().from("projects").insert({
      division_id: divId,
      range_id: s.role === "range_maker" ? s.range_id : (str(fd.get("range_id")) ?? s.range_id),
      name, scheme, year, kind,
      area_ha: num(fd.get("area_ha")), description: str(fd.get("description")), created_by: s.sub,
    }).select("id").single();
    if (error) throw new Error(error.message);
    await logAudit({ divisionId: divId, session: s, action: "project_created", entityType: "project", entityId: proj?.id, entityName: name, metadata: { scheme, year, kind } });
  });
}

export async function updateProject(fd: FormData): Promise<ActionResult> {
  return withGuard(async (s) => {
    const id = str(fd.get("id")); if (!id) throw new Error("Missing project id.");
    await assertRange(s, id);
    const { data: old } = await db().from("projects").select("name,scheme,year,kind,area_ha,description,division_id").eq("id", id).maybeSingle();
    const next = {
      name: str(fd.get("name")), scheme: str(fd.get("scheme")), year: str(fd.get("year")),
      kind: (str(fd.get("kind")) as "anr" | "campa" | null) ?? null,
      area_ha: num(fd.get("area_ha")), description: str(fd.get("description")),
    };
    const { error } = await db().from("projects").update({ ...next, updated_at: new Date().toISOString() }).eq("id", id);
    if (error) throw new Error(error.message);
    await logAudit({ divisionId: old?.division_id ?? (await activeDivisionId(s)) ?? "", session: s, action: "project_updated", entityType: "project", entityId: id, entityName: next.name ?? old?.name, changes: { old, new: next } });
  });
}

export async function deleteProject(id: string): Promise<ActionResult> {
  return withGuard(async (s) => {
    await assertRange(s, id);
    const { data: old } = await db().from("projects").select("name,division_id").eq("id", id).maybeSingle();
    const { error } = await db().from("projects").delete().eq("id", id);
    if (error) throw new Error(error.message);
    await logAudit({ divisionId: old?.division_id ?? (await activeDivisionId(s)) ?? "", session: s, action: "project_deleted", entityType: "project", entityId: id, entityName: old?.name });
  });
}

// ---------- subprojects ----------
export async function createSubproject(fd: FormData): Promise<ActionResult> {
  return withGuard(async (s) => {
    const project_id = str(fd.get("project_id")); const name = str(fd.get("name"));
    if (!project_id || !name) throw new Error("Subproject needs a project and a name.");
    await assertRange(s, project_id);
    const { error } = await db().from("subprojects").insert({
      project_id, division_id: await requireActiveDivision(s), name,
      sanctioned: num(fd.get("sanctioned")), description: str(fd.get("description")),
    });
    if (error) throw new Error(error.message);
  });
}

export async function updateSubproject(fd: FormData): Promise<ActionResult> {
  return withGuard(async (s) => {
    const id = str(fd.get("id")); if (!id) throw new Error("Missing subproject id.");
    await assertRange(s, await projectOfSub(id));
    const { data: old } = await db().from("subprojects").select("name,sanctioned,division_id").eq("id", id).maybeSingle();
    const next = { name: str(fd.get("name")), sanctioned: num(fd.get("sanctioned")), description: str(fd.get("description")) };
    const { error } = await db().from("subprojects").update(next).eq("id", id);
    if (error) throw new Error(error.message);
    await logAudit({ divisionId: old?.division_id ?? "", session: s, action: "subproject_updated", entityType: "subproject", entityId: id, entityName: next.name ?? old?.name, changes: { old: { name: old?.name, sanctioned: old?.sanctioned }, new: { name: next.name, sanctioned: next.sanctioned } } });
  });
}

export async function deleteSubproject(id: string): Promise<ActionResult> {
  return withGuard(async (s) => {
    await assertRange(s, await projectOfSub(id));
    const { error } = await db().from("subprojects").delete().eq("id", id);
    if (error) throw new Error(error.message);
  });
}

// ---------- works ----------
export async function createWork(fd: FormData): Promise<ActionResult> {
  return withGuard(async (s) => {
    const subproject_id = str(fd.get("subproject_id")); const project_id = str(fd.get("project_id")); const name = str(fd.get("name"));
    if (!subproject_id || !project_id || !name) throw new Error("Work needs a subproject and a name.");
    await assertRange(s, project_id);
    const { error } = await db().from("works").insert({
      subproject_id, project_id, division_id: await requireActiveDivision(s), name,
      category: (str(fd.get("category")) as "labour" | "material" | "composite") ?? "labour",
      amount: num(fd.get("amount")) ?? 0, qty: num(fd.get("qty")), unit: str(fd.get("unit")), rate: num(fd.get("rate")), sor_no: str(fd.get("sor_no")),
    });
    if (error) throw new Error(error.message);
  });
}

export async function updateWork(fd: FormData): Promise<ActionResult> {
  return withGuard(async (s) => {
    const id = str(fd.get("id")); if (!id) throw new Error("Missing work id.");
    await assertRange(s, await projectOfWork(id));
    const { data: old } = await db().from("works").select("name,amount,division_id").eq("id", id).maybeSingle();
    const next = {
      name: str(fd.get("name")),
      category: (str(fd.get("category")) as "labour" | "material" | "composite") ?? "labour",
      amount: num(fd.get("amount")) ?? 0, qty: num(fd.get("qty")), unit: str(fd.get("unit")), rate: num(fd.get("rate")), sor_no: str(fd.get("sor_no")),
    };
    const { error } = await db().from("works").update(next).eq("id", id);
    if (error) throw new Error(error.message);
    await logAudit({ divisionId: old?.division_id ?? "", session: s, action: "work_updated", entityType: "work", entityId: id, entityName: next.name ?? old?.name, changes: { old: { name: old?.name, amount: old?.amount }, new: { name: next.name, amount: next.amount } } });
  });
}

export async function deleteWork(id: string): Promise<ActionResult> {
  return withGuard(async (s) => {
    await assertRange(s, await projectOfWork(id));
    const { error } = await db().from("works").delete().eq("id", id);
    if (error) throw new Error(error.message);
  });
}
