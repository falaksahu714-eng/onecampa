import { db } from "@/lib/db";
import { getSession, activeDivisionId } from "@/lib/auth";
import { getDivision } from "@/lib/division";
import { Card, Badge } from "@/components/ui";
import { BarChart, LineChart, HBarChart, ChartCard, type Point } from "@/components/Charts";
import { fmtL } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STATUS_STYLE: Record<string, string> = {
  not_started: "bg-gray-100 text-gray-600", in_progress: "bg-blue-100 text-blue-800",
  on_hold: "bg-amber-100 text-amber-800", delayed: "bg-red-100 text-red-800", completed: "bg-green-100 text-green-800",
};
const HEX = { completed: "#16a34a", in_progress: "#2563eb", on_hold: "#d97706", delayed: "#dc2626", not_started: "#9ca3af" } as const;

/** [today-(n-1) … today] as midnight dates. */
function lastNDays(n: number): Date[] {
  const out: Date[] = [];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (let i = n - 1; i >= 0; i--) { const d = new Date(today); d.setDate(today.getDate() - i); out.push(d); }
  return out;
}
const dayKey = (d: Date) => d.toISOString().slice(0, 10);
const shortLabel = (d: Date) => `${d.getDate()}/${d.getMonth() + 1}`;

export default async function OpsDashboardPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const division = await getDivision(divisionId);

  const [{ count: totalWorks }, { data: statuses }, { data: vouchers }] = await Promise.all([
    supabase.from("works").select("id", { count: "exact", head: true }).eq("division_id", divisionId),
    supabase.from("tracker_status").select("status,percent,reason,work_name,project_name,updated_at").eq("division_id", divisionId),
    supabase.from("vouchers").select("total_amount,status,created_at").eq("division_id", divisionId).neq("status", "returned"),
  ]);

  const st = statuses ?? [];
  const by = (s: string) => st.filter((x: any) => x.status === s).length;
  const completed = by("completed"), inProgress = by("in_progress"), delayed = by("delayed"), onHold = by("on_hold");
  const tracked = st.length;
  const untracked = Math.max(0, (totalWorks ?? 0) - tracked);
  const avg = tracked ? Math.round(st.reduce((s: number, x: any) => s + (x.percent || 0), 0) / tracked) : 0;
  const blockers = st.filter((x: any) => (x.status === "delayed" || x.status === "on_hold" || x.status === "in_progress") && x.reason).slice(0, 8);

  // ---- chart series ----
  // works completed per day + cumulative (from tracker_status.updated_at where status = completed)
  const completedByDay = new Map<string, number>();
  for (const x of st as any[]) {
    if (x.status !== "completed" || !x.updated_at) continue;
    const k = String(x.updated_at).slice(0, 10);
    completedByDay.set(k, (completedByDay.get(k) ?? 0) + 1);
  }
  const days14 = lastNDays(14);
  const perDay: Point[] = days14.map((d) => ({ label: shortLabel(d), value: completedByDay.get(dayKey(d)) ?? 0 }));
  const days30 = lastNDays(30);
  let run = 0;
  const cumulativeDone: Point[] = days30.map((d) => { run += completedByDay.get(dayKey(d)) ?? 0; return { label: shortLabel(d), value: run }; });

  // status distribution
  const statusDist: (Point & { color?: string })[] = (["completed", "in_progress", "on_hold", "delayed", "not_started"] as const)
    .map((s) => ({ label: s.replace("_", " "), value: s === "not_started" ? untracked + by("not_started") : by(s), color: HEX[s] }));

  // cumulative disbursement over 30 days (vouchers.created_at)
  const disbByDay = new Map<string, number>();
  for (const v of (vouchers ?? []) as any[]) {
    if (!v.created_at) continue;
    const k = String(v.created_at).slice(0, 10);
    disbByDay.set(k, (disbByDay.get(k) ?? 0) + Number(v.total_amount || 0));
  }
  let dRun = 0;
  const cumulativeDisb: Point[] = days30.map((d) => { dRun += disbByDay.get(dayKey(d)) ?? 0; return { label: shortLabel(d), value: Math.round(dRun) }; });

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

      <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
        <ChartCard title="Works completed — cumulative" subtitle="last 30 days">
          <LineChart data={cumulativeDone} unit=" works" />
        </ChartCard>
        <ChartCard title="Works completed per day" subtitle="last 14 days">
          <BarChart data={perDay} unit=" works" />
        </ChartCard>
        <ChartCard title="Work status mix" subtitle="all tracked + untracked works">
          <HBarChart data={statusDist} />
        </ChartCard>
        <ChartCard title="Disbursement — cumulative" subtitle={`last 30 days · total ${fmtL(cumulativeDisb.at(-1)?.value ?? 0)}`}>
          <LineChart data={cumulativeDisb} color="#2563eb" />
        </ChartCard>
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
