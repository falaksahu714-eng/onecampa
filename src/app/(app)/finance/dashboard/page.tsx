import { db } from "@/lib/db";
import { getSession, scopeRangeIds, activeDivisionId } from "@/lib/auth";
import { getDivision } from "@/lib/division";
import { FinanceDashboardClient, type DashboardKpi, type RecentVoucher, type ProjectSummary } from "@/components/FinanceDashboardClient";
import type { Point } from "@/components/Charts";
import { fmtL } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STATUS_COLOR: Record<string, string> = {
  raised: "#d97706", certified: "#2563eb", passed: "#16a34a", returned: "#dc2626",
};

export default async function DashboardPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const division = await getDivision(divisionId);
  void division;
  const rids = await scopeRangeIds(session); // range roles → own range(s)

  let projectCount = 0;
  let vouchers: any[] = [];
  let budget: { project_id: string; sanctioned: number; disbursed: number }[] = [];
  let projRange = new Map<string, string | null>();
  let rangeName = new Map<string, string>();
  let projRowsList: { id: string; name: string; range_id: string | null }[] = [];
  try {
    let projQ = supabase.from("projects").select("id,name,range_id").eq("division_id", divisionId).eq("archived", false);
    if (rids) projQ = projQ.in("range_id", rids);
    const { data: projRows } = await projQ;
    projRowsList = (projRows ?? []) as any[];
    const pids = projRowsList.map((p) => p.id);
    projectCount = pids.length;
    projRange = new Map(projRowsList.map((p) => [p.id, p.range_id]));

    let vouchQ = supabase.from("vouchers")
      .select("id,status,total_amount,payee_name,narrative,challan_no,created_at,passed_at,range_id")
      .eq("division_id", divisionId).order("created_at", { ascending: false });
    if (rids) vouchQ = vouchQ.in("range_id", rids);

    const [vs, bd, rg] = await Promise.all([
      vouchQ,
      pids.length ? supabase.from("v_project_budget").select("project_id,sanctioned,disbursed").in("project_id", pids)
                  : Promise.resolve({ data: [] as any[] }),
      supabase.from("ranges").select("id,name").eq("division_id", divisionId),
    ]);
    vouchers = vs.data ?? [];
    budget = (bd.data as any[]) ?? [];
    rangeName = new Map((rg.data ?? []).map((r: any) => [r.id, r.name]));
  } catch {
    /* DB not seeded yet — show zeros */
  }

  const sanctioned = budget.reduce((s, b) => s + Number(b.sanctioned || 0), 0);
  const disbursed = budget.reduce((s, b) => s + Number(b.disbursed || 0), 0);
  const raisedCount = vouchers.filter((v) => v.status === "raised").length;
  const certifiedCount = vouchers.filter((v) => v.status === "certified").length;
  const passedCount = vouchers.filter((v) => v.status === "passed").length;
  const pending = raisedCount + certifiedCount;
  const pendingAmt = vouchers
    .filter((v) => v.status === "raised" || v.status === "certified")
    .reduce((s, v) => s + Number(v.total_amount || 0), 0);
  const activeRanges = new Set(Array.from(projRange.values()).filter(Boolean)).size;
  const utilizationPct = sanctioned > 0 ? Math.round((disbursed / sanctioned) * 100) : 0;
  const clearancePct = vouchers.length > 0 ? Math.round(((certifiedCount + passedCount) / vouchers.length) * 100) : 0;

  const kpis: DashboardKpi[] = [
    {
      key: "projects",
      label: "Projects",
      value: projectCount,
      sub: activeRanges ? `${activeRanges} active range${activeRanges === 1 ? "" : "s"}` : "No projects yet",
      href: "/finance/projects",
    },
    {
      key: "sanctioned",
      label: "Sanctioned",
      value: fmtL(sanctioned),
      sub: "APO approved",
      href: "/finance/projects",
    },
    {
      key: "disbursed",
      label: "Disbursed",
      value: fmtL(disbursed),
      sub: `${utilizationPct}% utilized`,
      href: "/finance/vouchers?status=passed",
    },
    {
      key: "pending",
      label: "Pending vouchers",
      value: pending,
      sub: pendingAmt > 0 ? `${fmtL(pendingAmt)} awaiting` : "All clear",
      href: "/finance/vouchers?status=pending",
    },
  ];

  const statusOrder = ["raised", "certified", "passed", "returned"];
  const statusData: (Point & { color?: string })[] = statusOrder
    .map((st) => ({
      label: st[0].toUpperCase() + st.slice(1),
      value: vouchers.filter((v) => v.status === st).length,
      color: STATUS_COLOR[st],
      href: `/finance/vouchers?status=${st}`,
    }))
    .filter((d) => d.value > 0);

  const byRange = new Map<string, number>();
  for (const b of budget) {
    const rid = projRange.get(b.project_id) ?? null;
    const label = rid ? (rangeName.get(rid) ?? "—") : "Unassigned";
    byRange.set(label, (byRange.get(label) ?? 0) + Number(b.disbursed || 0));
  }
  const rangeData: Point[] = Array.from(byRange.entries())
    .map(([label, value]) => ({
      label,
      value: Math.round(value),
      href: label === "Unassigned" ? undefined : `/finance/projects?range=${encodeURIComponent(label)}`,
    }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  const monthly = new Map<string, number>();
  for (const v of vouchers) {
    if (v.status !== "passed") continue;
    const d = v.passed_at || v.created_at;
    if (!d) continue;
    const key = String(d).slice(0, 7);
    monthly.set(key, (monthly.get(key) ?? 0) + Number(v.total_amount || 0));
  }
  const trendData: Point[] = Array.from(monthly.entries())
    .sort((a, b) => a[0].localeCompare(b[0]))
    .slice(-12)
    .map(([key, value]) => {
      const [y, m] = key.split("-");
      const label = new Date(Number(y), Number(m) - 1, 1).toLocaleString("en-IN", { month: "short", year: "2-digit" });
      return { label, value: Math.round(value), href: `/finance/vouchers?status=passed&month=${key}` };
    });

  const recent: RecentVoucher[] = vouchers.slice(0, 6).map((v) => ({
    id: v.id,
    challan_no: v.challan_no,
    payee_name: v.payee_name ?? null,
    narrative: v.narrative ?? null,
    total_amount: Number(v.total_amount || 0),
    status: v.status,
    created_at: v.created_at,
  }));

  const budgetByProj = new Map(budget.map((b) => [b.project_id, b]));
  const projectSummaries: ProjectSummary[] = projRowsList.map((p) => {
    const b = budgetByProj.get(p.id);
    return {
      id: p.id,
      name: p.name,
      range: p.range_id ? (rangeName.get(p.range_id) ?? "—") : "Unassigned",
      sanctioned: Number(b?.sanctioned || 0),
      disbursed: Number(b?.disbursed || 0),
    };
  });

  const pendingVouchers: RecentVoucher[] = vouchers
    .filter((v) => v.status === "raised" || v.status === "certified")
    .slice(0, 10)
    .map((v) => ({
      id: v.id,
      challan_no: v.challan_no,
      payee_name: v.payee_name ?? null,
      narrative: v.narrative ?? null,
      total_amount: Number(v.total_amount || 0),
      status: v.status,
      created_at: v.created_at,
    }));

  const canWrite = !!session && session.role !== "ceo_campa" && session.role !== "ccf";

  return (
    <FinanceDashboardClient
      kpis={kpis}
      projectSummaries={projectSummaries}
      pendingVouchers={pendingVouchers}
      statusData={statusData}
      statusCounts={{ pending, raised: raisedCount, certified: certifiedCount, passed: passedCount }}
      rangeData={rangeData}
      trendData={trendData}
      clearancePct={clearancePct}
      recent={recent}
      canWrite={canWrite}
    />
  );
}
