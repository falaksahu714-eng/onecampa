"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, requireActiveDivision, isExec } from "@/lib/auth";
import type { TrackStatus } from "@/lib/types";

/** CAMPA executives are read-only everywhere, including the work tracker. */
function assertCanTrack(role: import("@/lib/types").Role) {
  if (isExec(role)) throw new Error("This account is read-only.");
}

export async function setWorkStatus(input: {
  work_key: string; work_id?: string | null; task_id?: string | null;
  project_name?: string | null; subproject_name?: string | null; work_name?: string | null;
  status: TrackStatus; percent: number; reason?: string | null;
}) {
  const s = await requireSession(); // any authenticated user in the division can track
  assertCanTrack(s.role);
  const divisionId = await requireActiveDivision(s);
  const { error } = await db().from("tracker_status").upsert({
    division_id: divisionId, range_id: s.range_id,
    work_key: input.work_key, work_id: input.work_id ?? null, task_id: input.task_id ?? null,
    project_name: input.project_name ?? null, subproject_name: input.subproject_name ?? null, work_name: input.work_name ?? null,
    status: input.status, percent: Math.max(0, Math.min(100, Math.round(input.percent || 0))),
    reason: input.reason ?? null, updated_by: s.sub, updated_at: new Date().toISOString(),
  }, { onConflict: "work_key" });
  if (error) throw new Error(error.message);
  revalidatePath("/operation/tracker");
  revalidatePath("/operation/dashboard");
}

export async function addTask(project_id: string, name: string) {
  const s = await requireSession();
  assertCanTrack(s.role);
  if (!name.trim()) throw new Error("Task name required.");
  const divisionId = await requireActiveDivision(s);
  const { error } = await db().from("tracker_tasks").insert({
    project_id, division_id: divisionId, range_id: s.range_id, name: name.trim(), created_by: s.sub,
  });
  if (error) throw new Error(error.message);
  revalidatePath("/operation/tracker");
}

export async function deleteTask(id: string) {
  const s = await requireSession();
  assertCanTrack(s.role);
  const divisionId = await requireActiveDivision(s);
  await db().from("tracker_status").delete().eq("work_key", "task:" + id).eq("division_id", divisionId);
  const { error } = await db().from("tracker_tasks").delete().eq("id", id).eq("division_id", divisionId);
  if (error) throw new Error(error.message);
  revalidatePath("/operation/tracker");
}
