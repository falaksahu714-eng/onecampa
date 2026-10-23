"use server";

import { revalidatePath } from "next/cache";
import { db } from "@/lib/db";
import { requireSession, requireActiveDivision, activeDivisionId, scopeRangeIds } from "@/lib/auth";
import { clarifyCanCreate, clarifyCanView, clarifyCanPost } from "@/lib/clarify";

export type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

const VALID_AUD = ["dfo", "range", "admin", "exec"];

export async function createClarification(payload: {
  project_id: string | null; subject: string; audience: string[]; body: string;
}): Promise<Result<string>> {
  const s = await requireSession();
  if (!clarifyCanCreate(s.role)) return { ok: false, error: "Read-only accounts cannot start clarifications." };
  const subject = payload.subject?.trim();
  const body = payload.body?.trim();
  if (!subject) return { ok: false, error: "Subject is required." };
  if (!body) return { ok: false, error: "Message is required." };
  const audience = [...new Set((payload.audience || []).filter((a) => VALID_AUD.includes(a)))];
  if (!audience.length) return { ok: false, error: "Choose at least one audience." };

  let divisionId: string;
  try { divisionId = await requireActiveDivision(s); }
  catch { return { ok: false, error: "No active division selected." }; }

  const supabase = db();
  let range_id: string | null = null;
  if (payload.project_id) {
    const { data: proj } = await supabase.from("projects").select("id,division_id,range_id").eq("id", payload.project_id).maybeSingle();
    if (!proj || proj.division_id !== divisionId) return { ok: false, error: "Project not found in this division." };
    range_id = proj.range_id ?? null;
    const rids = await scopeRangeIds(s);
    if (rids && range_id && !rids.includes(range_id)) return { ok: false, error: "That project is outside your range." };
  }

  const { data: thread, error } = await supabase.from("clarifications").insert({
    division_id: divisionId, project_id: payload.project_id || null, range_id,
    subject, audience, created_by: s.sub,
  }).select("id").single();
  if (error || !thread) return { ok: false, error: error?.message || "Could not create the clarification." };

  const { error: mErr } = await supabase.from("clarification_messages").insert({
    clarification_id: thread.id, sender_id: s.sub, body,
  });
  if (mErr) return { ok: false, error: mErr.message };
  revalidatePath("/clarifications");
  return { ok: true, data: thread.id };
}

export async function postReply(threadId: string, body: string): Promise<Result> {
  const s = await requireSession();
  const text = body?.trim();
  if (!text) return { ok: false, error: "Message is required." };

  const supabase = db();
  const { data: t } = await supabase.from("clarifications").select("*").eq("id", threadId).maybeSingle();
  if (!t) return { ok: false, error: "Thread not found." };
  if (t.division_id !== (await activeDivisionId(s)) && s.role !== "super_admin") return { ok: false, error: "Out of scope." };

  const rangeScope = await scopeRangeIds(s);
  const canView = clarifyCanView({
    role: s.role, rangeScope, isCreator: t.created_by === s.sub,
    audience: t.audience || [], threadRangeId: t.range_id, threadProjectId: t.project_id,
  });
  if (!clarifyCanPost(s.role, canView)) return { ok: false, error: "You cannot post to this thread." };

  const { error } = await supabase.from("clarification_messages").insert({ clarification_id: threadId, sender_id: s.sub, body: text });
  if (error) return { ok: false, error: error.message };
  // lifecycle: a reply from the audience marks it 'answered' (back to the author); the
  // author replying puts it back to 'open' (awaiting the audience). Resolved stays resolved.
  const nextStatus = t.status === "resolved" ? "resolved" : (t.created_by === s.sub ? "open" : "answered");
  await supabase.from("clarifications").update({ status: nextStatus, updated_at: new Date().toISOString() }).eq("id", threadId);
  revalidatePath("/clarifications");
  return { ok: true };
}

export async function setResolved(threadId: string, resolved: boolean): Promise<Result> {
  const s = await requireSession();
  const supabase = db();
  const { data: t } = await supabase.from("clarifications").select("id,created_by").eq("id", threadId).maybeSingle();
  if (!t) return { ok: false, error: "Thread not found." };
  const canManage = t.created_by === s.sub || s.role === "admin" || s.role === "super_admin" || s.role === "dfo";
  if (!canManage) return { ok: false, error: "Only the author, DFO or admin can change status." };
  const { error } = await supabase.from("clarifications")
    .update({ status: resolved ? "resolved" : "open", updated_at: new Date().toISOString() }).eq("id", threadId);
  if (error) return { ok: false, error: error.message };
  revalidatePath("/clarifications");
  return { ok: true };
}
