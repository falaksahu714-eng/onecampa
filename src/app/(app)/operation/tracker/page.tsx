import { db } from "@/lib/db";
import { getSession, scopeRangeIds, activeDivisionId, isExec } from "@/lib/auth";
import { TrackerClient, type TrackerProject } from "@/components/TrackerClient";

export const dynamic = "force-dynamic";

export default async function TrackerPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const rids = await scopeRangeIds(session); // range roles → own range(s)

  let projQ = supabase.from("projects").select("id,name").eq("division_id", divisionId).eq("archived", false).order("created_at");
  if (rids) projQ = projQ.in("range_id", rids);
  const { data: projects } = await projQ;
  const pids = (projects ?? []).map((p: any) => p.id);

  const [{ data: subprojects }, { data: works }, { data: tasks }, { data: statuses }] =
    await Promise.all([
      pids.length ? supabase.from("subprojects").select("id,project_id,name").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
      pids.length ? supabase.from("works").select("id,subproject_id,project_id,name").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
      pids.length ? supabase.from("tracker_tasks").select("id,project_id,name").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
      supabase.from("tracker_status").select("work_key,status,percent,reason,updated_at").eq("division_id", divisionId),
    ]);

  const st = new Map((statuses ?? []).map((s: any) => [s.work_key, s]));
  const worksBySub = new Map<string, any[]>();
  for (const w of works ?? []) {
    const a = worksBySub.get(w.subproject_id) ?? [];
    a.push({ ...w, st: st.get(w.id) ?? null });
    worksBySub.set(w.subproject_id, a);
  }
  const subsByProj = new Map<string, any[]>();
  for (const sp of subprojects ?? []) {
    const a = subsByProj.get(sp.project_id) ?? [];
    a.push({ id: sp.id, name: sp.name, works: worksBySub.get(sp.id) ?? [] });
    subsByProj.set(sp.project_id, a);
  }
  const tasksByProj = new Map<string, any[]>();
  for (const t of tasks ?? []) {
    const a = tasksByProj.get(t.project_id) ?? [];
    a.push({ ...t, st: st.get("task:" + t.id) ?? null });
    tasksByProj.set(t.project_id, a);
  }

  const tree: TrackerProject[] = (projects ?? []).map((p: any) => ({
    id: p.id, name: p.name,
    subprojects: subsByProj.get(p.id) ?? [],
    tasks: tasksByProj.get(p.id) ?? [],
  }));

  return <TrackerClient projects={tree} readOnly={session ? isExec(session.role) : false} />;
}
