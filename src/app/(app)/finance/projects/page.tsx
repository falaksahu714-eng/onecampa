import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { ProjectsClient, type ProjectNode } from "@/components/ProjectsClient";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = session?.division_id ?? "";

  const [{ data: projects }, { data: subprojects }, { data: works }, { data: pBud }, { data: spBud }, { data: ranges }] =
    await Promise.all([
      supabase.from("projects").select("*").eq("division_id", divisionId).order("created_at", { ascending: true }),
      supabase.from("subprojects").select("*").eq("division_id", divisionId).order("sort_order", { ascending: true }),
      supabase.from("works").select("*").eq("division_id", divisionId).order("sort_order", { ascending: true }),
      supabase.from("v_project_budget").select("*"),
      supabase.from("v_subproject_budget").select("*"),
      supabase.from("ranges").select("id,name").eq("division_id", divisionId),
    ]);

  const rangeName = new Map((ranges ?? []).map((r: any) => [r.id, r.name]));
  const pB = new Map((pBud ?? []).map((b: any) => [b.project_id, b]));
  const spB = new Map((spBud ?? []).map((b: any) => [b.subproject_id, b]));
  const worksBySub = new Map<string, any[]>();
  for (const w of works ?? []) {
    const arr = worksBySub.get(w.subproject_id) ?? [];
    arr.push(w);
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
    sanctioned: Number(pB.get(p.id)?.sanctioned ?? 0),
    disbursed: Number(pB.get(p.id)?.disbursed ?? 0),
    subprojects: subsByProject.get(p.id) ?? [],
  }));

  const canEdit = session?.role === "admin" || session?.role === "dfo" || session?.role === "range_maker";

  return <ProjectsClient projects={tree} canEdit={canEdit} />;
}
