"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireRole, requireActiveDivision } from "@/lib/auth";
import type { CompartmentType } from "@/lib/types";

const TYPES = new Set<CompartmentType>(["RF", "PF", "OA"]);

export async function addBeat(rangeId: string, name: string) {
  const admin = await requireRole("admin");
  if (!name.trim()) throw new Error("Beat name required.");
  const { error } = await db().from("beats").insert({ range_id: rangeId, division_id: await requireActiveDivision(admin), name: name.trim() });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/areas");
}

export async function addCircle(beatId: string, name: string) {
  await requireRole("admin");
  if (!name.trim()) throw new Error("Circle name required.");
  const { error } = await db().from("circles").insert({ beat_id: beatId, name: name.trim() });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/areas");
}

export async function addCompartment(rangeId: string, circleId: string | null, number: string, ctype: string, areaHa: number | null) {
  const admin = await requireRole("admin");
  if (!number.trim()) throw new Error("Compartment number required.");
  const type = TYPES.has(ctype as CompartmentType) ? (ctype as CompartmentType) : "RF";
  const { error } = await db().from("compartments").insert({
    range_id: rangeId, division_id: await requireActiveDivision(admin), circle_id: circleId, number: number.trim(), ctype: type, area_ha: areaHa,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/admin/areas");
}

/** Bulk add compartments to a range. One per line: "RF 47" / "PF 312" / "OA OA/01". */
export async function bulkAddCompartments(rangeId: string, text: string) {
  const admin = await requireRole("admin");
  const divisionId = await requireActiveDivision(admin);
  const rows = text.split("\n").map((l) => l.trim()).filter(Boolean).map((line) => {
    const m = line.match(/^(RF|PF|OA)\s+(.+)$/i);
    const ctype = (m ? m[1].toUpperCase() : "RF") as CompartmentType;
    const number = m ? m[2].trim() : line;
    return { range_id: rangeId, division_id: divisionId, circle_id: null, number, ctype };
  });
  if (!rows.length) throw new Error("Nothing to add.");
  const { error } = await db().from("compartments").insert(rows);
  if (error) throw new Error(error.message);
  revalidatePath("/admin/areas");
  return rows.length;
}

export async function deleteBeat(id: string) { const a = await requireRole("admin"); await db().from("beats").delete().eq("id", id).eq("division_id", await requireActiveDivision(a)); revalidatePath("/admin/areas"); }
export async function deleteCircle(id: string) { await requireRole("admin"); await db().from("circles").delete().eq("id", id); revalidatePath("/admin/areas"); }
export async function deleteCompartment(id: string) { const a = await requireRole("admin"); await db().from("compartments").delete().eq("id", id).eq("division_id", await requireActiveDivision(a)); revalidatePath("/admin/areas"); }
