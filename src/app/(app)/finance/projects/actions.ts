"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";
import type { Session } from "@/lib/session";

function canEdit(s: Session) {
  return s.role === "admin" || s.role === "dfo" || s.role === "range_maker";
}
async function guard() {
  const s = await requireSession();
  if (!canEdit(s)) throw new Error("You do not have permission to edit projects.");
  return s;
}
const num = (v: FormDataEntryValue | null) => {
  const n = parseFloat(String(v ?? "").replace(/,/g, ""));
  return Number.isFinite(n) ? n : null;
};
const str = (v: FormDataEntryValue | null) => {
  const t = String(v ?? "").trim();
  return t || null;
};

// ---------- projects ----------
export async function createProject(fd: FormData) {
  const s = await guard();
  const name = str(fd.get("name"));
  if (!name) throw new Error("Project name is required.");
  const row = {
    division_id: s.division_id,
    range_id: s.role === "range_maker" ? s.range_id : (str(fd.get("range_id")) ?? s.range_id),
    name,
    scheme: str(fd.get("scheme")),
    year: str(fd.get("year")),
    kind: (str(fd.get("kind")) as "anr" | "campa" | null) ?? null,
    area_ha: num(fd.get("area_ha")),
    description: str(fd.get("description")),
    created_by: s.sub,
  };
  const { error } = await db().from("projects").insert(row);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

export async function updateProject(fd: FormData) {
  await guard();
  const id = str(fd.get("id"));
  if (!id) throw new Error("Missing project id.");
  const patch = {
    name: str(fd.get("name")),
    scheme: str(fd.get("scheme")),
    year: str(fd.get("year")),
    kind: (str(fd.get("kind")) as "anr" | "campa" | null) ?? null,
    area_ha: num(fd.get("area_ha")),
    description: str(fd.get("description")),
    updated_at: new Date().toISOString(),
  };
  const { error } = await db().from("projects").update(patch).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

export async function deleteProject(id: string) {
  await guard();
  const { error } = await db().from("projects").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

// ---------- subprojects ----------
export async function createSubproject(fd: FormData) {
  const s = await guard();
  const project_id = str(fd.get("project_id"));
  const name = str(fd.get("name"));
  if (!project_id || !name) throw new Error("Subproject needs a project and a name.");
  const { error } = await db().from("subprojects").insert({
    project_id, division_id: s.division_id, name,
    sanctioned: num(fd.get("sanctioned")), description: str(fd.get("description")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

export async function updateSubproject(fd: FormData) {
  await guard();
  const id = str(fd.get("id"));
  if (!id) throw new Error("Missing subproject id.");
  const { error } = await db().from("subprojects").update({
    name: str(fd.get("name")), sanctioned: num(fd.get("sanctioned")), description: str(fd.get("description")),
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

export async function deleteSubproject(id: string) {
  await guard();
  const { error } = await db().from("subprojects").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

// ---------- works ----------
export async function createWork(fd: FormData) {
  const s = await guard();
  const subproject_id = str(fd.get("subproject_id"));
  const project_id = str(fd.get("project_id"));
  const name = str(fd.get("name"));
  if (!subproject_id || !project_id || !name) throw new Error("Work needs a subproject and a name.");
  const { error } = await db().from("works").insert({
    subproject_id, project_id, division_id: s.division_id, name,
    category: (str(fd.get("category")) as "labour" | "material" | "composite") ?? "labour",
    amount: num(fd.get("amount")) ?? 0,
    qty: num(fd.get("qty")), unit: str(fd.get("unit")), rate: num(fd.get("rate")), sor_no: str(fd.get("sor_no")),
  });
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

export async function updateWork(fd: FormData) {
  await guard();
  const id = str(fd.get("id"));
  if (!id) throw new Error("Missing work id.");
  const { error } = await db().from("works").update({
    name: str(fd.get("name")),
    category: (str(fd.get("category")) as "labour" | "material" | "composite") ?? "labour",
    amount: num(fd.get("amount")) ?? 0,
    qty: num(fd.get("qty")), unit: str(fd.get("unit")), rate: num(fd.get("rate")), sor_no: str(fd.get("sor_no")),
  }).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}

export async function deleteWork(id: string) {
  await guard();
  const { error } = await db().from("works").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/finance/projects");
}
