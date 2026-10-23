import { db } from "@/lib/db";
import { getSession, activeDivisionId, scopeRangeIds } from "@/lib/auth";
import { clarifyCanView, clarifyCanPost, clarifyCanCreate } from "@/lib/clarify";
import { ClarificationsClient, type ThreadVM } from "@/components/ClarificationsClient";

export const dynamic = "force-dynamic";

export default async function ClarificationsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const rangeScope = await scopeRangeIds(session);
  const me = session?.sub ?? "";
  const role = session?.role ?? "range_maker";

  // all threads in the operative division, then filter by per-thread visibility
  const { data: allThreads } = await supabase.from("clarifications")
    .select("id,subject,status,audience,project_id,range_id,created_by,created_at,updated_at")
    .eq("division_id", divisionId).order("updated_at", { ascending: false });

  const visible = (allThreads ?? []).filter((t: any) => clarifyCanView({
    role, rangeScope, isCreator: t.created_by === me,
    audience: t.audience || [], threadRangeId: t.range_id, threadProjectId: t.project_id,
  }));
  const threadIds = visible.map((t: any) => t.id);

  // messages for visible threads + names + project names + project picker (scoped)
  let projQ = supabase.from("projects").select("id,name").eq("division_id", divisionId).eq("archived", false).order("name");
  if (rangeScope) projQ = projQ.in("range_id", rangeScope);

  const [{ data: messages }, { data: projects }] = await Promise.all([
    threadIds.length ? supabase.from("clarification_messages").select("id,clarification_id,sender_id,body,created_at").in("clarification_id", threadIds).order("created_at", { ascending: true }) : Promise.resolve({ data: [] as any[] }),
    projQ,
  ]);

  const projName = new Map((projects ?? []).map((p: any) => [p.id, p.name]));
  // resolve user names for creators + senders
  const userIds = [...new Set([...visible.map((t: any) => t.created_by), ...(messages ?? []).map((m: any) => m.sender_id)])];
  const { data: users } = userIds.length ? await supabase.from("users").select("id,full_name").in("id", userIds) : { data: [] as any[] };
  const userName = new Map((users ?? []).map((u: any) => [u.id, u.full_name]));

  const msgsByThread = new Map<string, any[]>();
  for (const m of messages ?? []) { const a = msgsByThread.get(m.clarification_id) ?? []; a.push(m); msgsByThread.set(m.clarification_id, a); }

  const threads: ThreadVM[] = visible.map((t: any) => ({
    id: t.id, subject: t.subject, status: t.status, audience: t.audience || [],
    project_id: t.project_id, project_name: t.project_id ? projName.get(t.project_id) ?? "(project)" : null,
    created_by_name: userName.get(t.created_by) ?? "Unknown", created_at: t.created_at, updated_at: t.updated_at,
    canPost: clarifyCanPost(role, true), // already visible; exec → false
    messages: (msgsByThread.get(t.id) ?? []).map((m: any) => ({
      id: m.id, body: m.body, created_at: m.created_at,
      sender_name: userName.get(m.sender_id) ?? "Unknown", mine: m.sender_id === me,
    })),
  }));

  return (
    <ClarificationsClient
      threads={threads}
      projects={(projects ?? []) as { id: string; name: string }[]}
      canCreate={clarifyCanCreate(role)}
      preselectProject={sp.project ?? null}
      preselectSubject={sp.subject ?? null}
    />
  );
}
