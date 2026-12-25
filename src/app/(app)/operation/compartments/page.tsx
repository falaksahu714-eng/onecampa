import { db } from "@/lib/db";
import { getSession, activeDivisionId, scopeRangeIds } from "@/lib/auth";
import { CompartmentsClient, type CompartmentRangeAgg } from "@/components/CompartmentsClient";

export const dynamic = "force-dynamic";

const numCmp = (a: string, b: string) =>
  (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b);

export default async function CompartmentsPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const rids = await scopeRangeIds(session); // range roles → own range(s)

  // ranges in scope
  let rangeQ = supabase.from("ranges").select("id,name").eq("division_id", divisionId).order("name");
  if (rids) rangeQ = rangeQ.in("id", rids);
  const { data: ranges } = await rangeQ;

  // compartments, projects (for range map + budget), works, tracker — all scoped
  let compQ = supabase.from("compartments").select("range_id,number,ctype,area_ha").eq("division_id", divisionId);
  let projQ = supabase.from("projects").select("id,range_id").eq("division_id", divisionId).eq("archived", false);
  let trkQ = supabase.from("tracker_status").select("range_id,status").eq("division_id", divisionId);
  if (rids) { compQ = compQ.in("range_id", rids); projQ = projQ.in("range_id", rids); trkQ = trkQ.in("range_id", rids); }
  const [{ data: comps }, { data: projects }, { data: trk }] = await Promise.all([compQ, projQ, trkQ]);

  const pids = (projects ?? []).map((p: any) => p.id);
  const [{ data: budgets }, { data: works }] = await Promise.all([
    pids.length ? supabase.from("v_project_budget").select("project_id,sanctioned,disbursed").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
    pids.length ? supabase.from("works").select("id,project_id").in("project_id", pids) : Promise.resolve({ data: [] as any[] }),
  ]);

  const rangeOfProject = new Map<string, string>();
  for (const p of projects ?? []) rangeOfProject.set(p.id, p.range_id);

  const acc = new Map<string, CompartmentRangeAgg>();
  for (const r of ranges ?? [])
    acc.set(r.id, { id: r.id, name: r.name, compartments: [], area: 0, projects: 0, works: 0, sanctioned: 0, disbursed: 0, status: {} });

  for (const c of comps ?? []) {
    const a = acc.get(c.range_id); if (!a) continue;
    a.compartments.push({ number: c.number, ctype: c.ctype, area_ha: c.area_ha });
    a.area += Number(c.area_ha || 0);
  }
  for (const p of projects ?? []) { const a = acc.get(p.range_id); if (a) a.projects += 1; }
  for (const w of works ?? []) { const rid = rangeOfProject.get(w.project_id); const a = rid ? acc.get(rid) : null; if (a) a.works += 1; }
  for (const b of budgets ?? []) {
    const rid = rangeOfProject.get(b.project_id); const a = rid ? acc.get(rid) : null; if (!a) continue;
    a.sanctioned += Number(b.sanctioned || 0); a.disbursed += Number(b.disbursed || 0);
  }
  for (const t of trk ?? []) { const a = acc.get(t.range_id); if (a) a.status[t.status] = (a.status[t.status] ?? 0) + 1; }

  const rangeAggs = [...acc.values()];
  for (const a of rangeAggs) a.compartments.sort((x, y) => numCmp(x.number, y.number));

  return <CompartmentsClient rangeAggs={rangeAggs} />;
}
