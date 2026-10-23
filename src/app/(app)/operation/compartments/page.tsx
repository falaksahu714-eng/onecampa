import { db } from "@/lib/db";
import { getSession, activeDivisionId, scopeRangeIds } from "@/lib/auth";
import { getDivision } from "@/lib/division";
import { Card, Badge } from "@/components/ui";
import { fmtL } from "@/lib/utils";

export const dynamic = "force-dynamic";

const CTYPE_LABEL: Record<string, string> = { RF: "Reserved (RF)", PF: "Protected (PF)", OA: "Other (OA)" };
const STATUS_STYLE: Record<string, string> = {
  completed: "bg-green-100 text-green-800", in_progress: "bg-blue-100 text-blue-800",
  on_hold: "bg-amber-100 text-amber-800", delayed: "bg-red-100 text-red-800",
};

const numCmp = (a: string, b: string) =>
  (parseInt(a, 10) || 0) - (parseInt(b, 10) || 0) || a.localeCompare(b);

export default async function CompartmentsPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const division = await getDivision(divisionId);
  const rids = await scopeRangeIds(session); // range roles → own range(s)

  // ranges in scope
  let rangeQ = supabase.from("ranges").select("id,name").eq("division_id", divisionId).order("name");
  if (rids) rangeQ = rangeQ.in("id", rids);
  const { data: ranges } = await rangeQ;
  const rangeIds = (ranges ?? []).map((r: any) => r.id);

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

  type Agg = {
    id: string; name: string;
    compartments: { number: string; ctype: string; area_ha: number | null }[];
    area: number; projects: number; works: number;
    sanctioned: number; disbursed: number;
    status: Record<string, number>;
  };
  const acc = new Map<string, Agg>();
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
  const totalComp = rangeAggs.reduce((s, a) => s + a.compartments.length, 0);

  return (
    <div className="p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-extrabold text-forest-dark">Compartment-wise Working</h1>
        <p className="text-sm text-black/50">
          {totalComp} compartments across {rangeAggs.length} ranges · {division?.name ?? "division"}
        </p>
      </header>

      {rangeAggs.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No ranges/compartments in scope.</Card>
      ) : (
        <div className="space-y-3">
          {rangeAggs.map((a) => (
            <Card key={a.id} className="p-0">
              <details>
                <summary className="flex cursor-pointer flex-wrap items-center gap-3 px-4 py-3 marker:content-['']">
                  <span className="font-bold text-forest-dark">{a.name}</span>
                  <Badge className="bg-forest-tint text-forest-dark">{a.compartments.length} compartments</Badge>
                  <span className="text-xs text-black/45">{a.area ? `${a.area.toFixed(1)} ha` : "area n/a"}</span>
                  <span className="ml-auto flex flex-wrap items-center gap-2 text-xs text-black/50">
                    <span>{a.projects} projects · {a.works} works</span>
                    <span className="font-semibold text-forest-dark">{fmtL(a.disbursed)} / {fmtL(a.sanctioned)}</span>
                    {(["completed", "in_progress", "delayed", "on_hold"] as const).map((s) =>
                      a.status[s] ? <Badge key={s} className={STATUS_STYLE[s]}>{s.replace("_", " ")} {a.status[s]}</Badge> : null,
                    )}
                  </span>
                </summary>
                <div className="border-t border-black/5 px-4 py-3">
                  {a.compartments.length === 0 ? (
                    <p className="text-xs text-black/40">No compartments recorded for this range.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {a.compartments.map((c, i) => (
                        <div key={i} className="rounded-lg border border-black/5 bg-black/[.015] px-3 py-2">
                          <div className="font-semibold text-forest-dark">कक्ष {c.number}</div>
                          <div className="text-[11px] text-black/45">{CTYPE_LABEL[c.ctype] ?? c.ctype}{c.area_ha ? ` · ${c.area_ha} ha` : ""}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
