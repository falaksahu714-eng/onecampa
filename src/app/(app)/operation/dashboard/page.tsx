import { db } from "@/lib/db";
import { getSession, activeDivisionId } from "@/lib/auth";
import { OpsDashboardClient, type OpsBlocker, type OpsKpi } from "@/components/OpsDashboardClient";
import type { Point } from "@/components/Charts";

export const dynamic = "force-dynamic";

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
  const blockers: OpsBlocker[] = st
    .filter((x: any) => (x.status === "delayed" || x.status === "on_hold" || x.status === "in_progress") && x.reason)
    .slice(0, 8)
    .map((x: any) => ({
      work_name: x.work_name ?? null,
      project_name: x.project_name ?? null,
      reason: x.reason ?? null,
      status: x.status,
      percent: Number(x.percent || 0),
    }));

  const completedByDay = new Map<string, number>();
  for (const x of st as any[]) {
    if (x.status !== "completed" || !x.updated_at) continue;
    const k = String(x.updated_at).slice(0, 10);
    completedByDay.set(k, (completedByDay.get(k) ?? 0) + 1);
  }
  const days14 = lastNDays(14);
  const perDay: Point[] = days14.map((d) => ({ label: shortLabel(d), value: completedByDay.get(dayKey(d)) ?? 0 }));
  const recent14Count = perDay.reduce((s, d) => s + d.value, 0);

  const days30 = lastNDays(30);
  let run = 0;
  const cumulativeDone: Point[] = days30.map((d) => { run += completedByDay.get(dayKey(d)) ?? 0; return { label: shortLabel(d), value: run }; });

  const statusDist: (Point & { color?: string })[] = (["completed", "in_progress", "on_hold", "delayed", "not_started"] as const)
    .map((s) => ({ label: s.replace("_", " "), value: s === "not_started" ? untracked + by("not_started") : by(s), color: HEX[s] }));

  const disbByDay = new Map<string, number>();
  for (const v of (vouchers ?? []) as any[]) {
    if (!v.created_at) continue;
    const k = String(v.created_at).slice(0, 10);
    disbByDay.set(k, (disbByDay.get(k) ?? 0) + Number(v.total_amount || 0));
  }
  let dRun = 0;
  const cumulativeDisb: Point[] = days30.map((d) => { dRun += disbByDay.get(dayKey(d)) ?? 0; return { label: shortLabel(d), value: Math.round(dRun) }; });
  const disbTotal = cumulativeDisb.at(-1)?.value ?? 0;

  const kpis: OpsKpi[] = [
    { label: "Total works", value: totalWorks ?? 0 },
    { label: "Completed", value: completed },
    { label: "In progress", value: inProgress },
    { label: "Delayed / on-hold", value: delayed + onHold },
    { label: "Not started", value: untracked + by("not_started") },
    { label: "Avg progress", value: `${avg}%` },
  ];

  return (
    <OpsDashboardClient
      kpis={kpis}
      cumulativeDone={cumulativeDone}
      perDay={perDay}
      statusDist={statusDist}
      cumulativeDisb={cumulativeDisb}
      blockers={blockers}
      completedCount={completed}
      recent14Count={recent14Count}
      avgProgress={avg}
      disbTotal={disbTotal}
    />
  );
}
