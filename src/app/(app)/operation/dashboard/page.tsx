import { db } from "@/lib/db";
import { getSession, activeDivisionId } from "@/lib/auth";
import { getDivision } from "@/lib/division";
import { Card, Badge } from "@/components/ui";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  not_started: "bg-gray-100 text-gray-600", in_progress: "bg-blue-100 text-blue-800",
  on_hold: "bg-amber-100 text-amber-800", delayed: "bg-red-100 text-red-800", completed: "bg-green-100 text-green-800",
};

export default async function OpsDashboardPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const division = await getDivision(divisionId);

  const [{ count: totalWorks }, { data: statuses }] = await Promise.all([
    supabase.from("works").select("id", { count: "exact", head: true }).eq("division_id", divisionId),
    supabase.from("tracker_status").select("status,percent,reason,work_name,project_name,updated_at").eq("division_id", divisionId),
  ]);

  const st = statuses ?? [];
  const by = (s: string) => st.filter((x: any) => x.status === s).length;
  const completed = by("completed"), inProgress = by("in_progress"), delayed = by("delayed"), onHold = by("on_hold");
  const tracked = st.length;
  const untracked = Math.max(0, (totalWorks ?? 0) - tracked);
  const avg = tracked ? Math.round(st.reduce((s: number, x: any) => s + (x.percent || 0), 0) / tracked) : 0;
  const blockers = st.filter((x: any) => (x.status === "delayed" || x.status === "on_hold" || x.status === "in_progress") && x.reason).slice(0, 8);

  const kpis = [
    { k: "Total works", v: totalWorks ?? 0, tint: "bg-forest-tint text-forest-dark" },
    { k: "Completed", v: completed, tint: "bg-green-50 text-green-800" },
    { k: "In progress", v: inProgress, tint: "bg-blue-50 text-blue-800" },
    { k: "Delayed / on-hold", v: delayed + onHold, tint: "bg-red-50 text-red-800" },
    { k: "Not started", v: untracked + by("not_started"), tint: "bg-gray-50 text-gray-700" },
    { k: "Avg progress", v: `${avg}%`, tint: "bg-amber-50 text-amber-800" },
  ];

  return (
    <div className="p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-extrabold text-forest-dark">Ops Dashboard</h1>
        <p className="text-sm text-black/50">Work execution across {division?.name ?? "the division"}</p>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
        {kpis.map((k) => (
          <Card key={k.k} className="p-4">
            <div className={`mb-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${k.tint}`}>{k.k}</div>
            <div className="text-2xl font-extrabold text-forest-dark">{k.v}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <h2 className="mb-3 font-bold text-forest-dark">Blockers & active work</h2>
        {blockers.length === 0 ? (
          <p className="py-6 text-center text-sm text-black/40">No blockers reported.</p>
        ) : (
          <div className="divide-y divide-black/5">
            {blockers.map((b: any, i: number) => (
              <div key={i} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="text-sm font-semibold">{b.work_name ?? "Work"}</div>
                  <div className="text-xs text-black/50">{b.project_name} · {b.reason}</div>
                </div>
                <Badge className={STATUS_STYLE[b.status]}>{b.status.replace("_", " ")} · {b.percent}%</Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
