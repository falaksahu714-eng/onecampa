import { db } from "@/lib/db";
import { getSession, scopeRangeIds, activeDivisionId, isGlobalDivisionRole } from "@/lib/auth";
import { ProjectsClient, type ProjectNode } from "@/components/ProjectsClient";

export const dynamic = "force-dynamic";

export default async function ProjectsPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const canSwitchDivision = !!session && isGlobalDivisionRole(session.role);
  const showAll = sp.all === "1" && canSwitchDivision;

  // range roles see only their own range; DFO/Admin see the whole division;
  // global roles in "All divisions" mode see every division at once.
  const rids = await scopeRangeIds(session);
  let projQ = supabase.from("projects").select("*").eq("archived", false).order("created_at", { ascending: true });
  if (!showAll) projQ = projQ.eq("division_id", divisionId);
  if (rids) projQ = projQ.in("range_id", rids);
  const { data: projects } = await projQ;
  const pids = (projects ?? []).map((p: any) => p.id);

  const [{ data: subprojects }, { data: works }, { data: pBud }, { data: spBud }, { data: ranges }, { data: vouchers }, { data: divisions }] =
    await Promise.all([
      pids.length ? supabase.from("subprojects").select("*").in("project_id", pids).order("sort_order", { ascending: true }) : Promise.resolve({ data: [] as any[] }),
      pids.length ? supabase.from("works").select("*").in("project_id", pids).order("sort_order", { ascending: true }) : Promise.resolve({ data: [] as any[] }),
      pids.length ? supabase.from("v_project_budget").select("*").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
      pids.length ? supabase.from("v_subproject_budget").select("*").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
      showAll ? supabase.from("ranges").select("id,name,division_id") : supabase.from("ranges").select("id,name").eq("division_id", divisionId),
      pids.length ? supabase.from("voucher_allocations").select("work_id,amount,voucher:vouchers(status)").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
      canSwitchDivision ? supabase.from("divisions").select("id,name,code").order("name") : Promise.resolve({ data: [] as any[] }),
    ]);

  const rangeName = new Map((ranges ?? []).map((r: any) => [r.id, r.name]));
  const divName = new Map((divisions ?? []).map((d: any) => [d.id, d.name]));
  // per-work disbursed (sum of allocations on active vouchers booked to each work) → drives "available"
  const workDisbursed = new Map<string, number>();
  for (const a of vouchers ?? []) {
    const st = (a as any).voucher?.status;
    if (!a.work_id || st === "returned" || st === "cancelled") continue;
    workDisbursed.set(a.work_id, (workDisbursed.get(a.work_id) ?? 0) + Number((a as any).amount || 0));
  }
  const pB = new Map((pBud ?? []).map((b: any) => [b.project_id, b]));
  const spB = new Map((spBud ?? []).map((b: any) => [b.subproject_id, b]));
  const worksBySub = new Map<string, any[]>();
  for (const w of works ?? []) {
    const arr = worksBySub.get(w.subproject_id) ?? [];
    arr.push({ ...w, disbursed: workDisbursed.get(w.id) ?? 0 });
    worksBySub.set(w.subproject_id, arr);
  }
  const subsByProject = new Map<string, any[]>();
  for (const sp of subprojects ?? []) {
    const arr = subsByProject.get(sp.project_id) ?? [];
    arr.push({
      ...sp,
      sanctioned_calc: Number(spB.get(sp.id)?.sanctioned ?? sp.sanctioned ?? 0),
      disbursed: Number(spB.get(sp.id)?.disbursed ?? 0),
      works: worksBySub.get(sp.id) ?? [],
    });
    subsByProject.set(sp.project_id, arr);
  }

  const tree: ProjectNode[] = (projects ?? []).map((p: any) => ({
    ...p,
    range_name: p.range_id ? rangeName.get(p.range_id) ?? null : null,
    division_name: showAll ? (divName.get(p.division_id) ?? null) : null,
    sanctioned: Number(pB.get(p.id)?.sanctioned ?? 0),
    disbursed: Number(pB.get(p.id)?.disbursed ?? 0),
    subprojects: subsByProject.get(p.id) ?? [],
  }));

  // editing targets the active division (cookie); disable it in cross-division "All" view
  const roleCanEdit = session?.role === "admin" || session?.role === "dfo" || session?.role === "range_maker";
  const canEdit = roleCanEdit && !showAll;

  return (
    <ProjectsClient
      projects={tree}
      canEdit={canEdit}
      divisions={(divisions ?? []) as { id: string; name: string; code: string | null }[]}
      activeDivisionId={divisionId || null}
      canSwitchDivision={canSwitchDivision}
      initialRange={sp.range ?? null}
      initialOpenNew={sp.new === "1"}
      showAll={showAll}
    />
  );
}
