import { db } from "@/lib/db";
import { getSession, scopeRangeIds, activeDivisionId } from "@/lib/auth";
import { getDivision, forestDivisionLabel } from "@/lib/division";
import { Card, StatusBadge } from "@/components/ui";
import { ChartCard, HBarChart, LineChart, type Point } from "@/components/Charts";
import { fmtL } from "@/lib/utils";
import Link from "next/link";

export const dynamic = "force-dynamic";

const STATUS_COLOR: Record<string, string> = {
  raised: "#d97706", certified: "#2563eb", passed: "#16a34a", returned: "#dc2626",
};

export default async function DashboardPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const division = await getDivision(divisionId);
  const rids = await scopeRangeIds(session); // range roles → own range(s)

  let projectCount = 0;
  let vouchers: any[] = [];
  let budget: { project_id: string; sanctioned: number; disbursed: number }[] = [];
  let projRange = new Map<string, string | null>();
  let rangeName = new Map<string, string>();
  try {
    let projQ = supabase.from("projects").select("id,range_id").eq("division_id", divisionId).eq("archived", false);
    if (rids) projQ = projQ.in("range_id", rids);
    const { data: projRows } = await projQ;
    const pids = (projRows ?? []).map((p: any) => p.id);
    projectCount = pids.length;
    projRange = new Map((projRows ?? []).map((p: any) => [p.id, p.range_id]));

    let vouchQ = supabase.from("vouchers")
      .select("id,status,total_amount,payee_name,challan_no,created_at,passed_at,range_id")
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
  const pending = vouchers.filter((v) => v.status === "raised" || v.status === "certified").length;
  const recent = vouchers.slice(0, 6);

  const kpis = [
    { k: "Projects", v: projectCount, tint: "bg-forest-tint text-forest-dark", href: "/finance/projects" },
    { k: "Sanctioned", v: fmtL(sanctioned), tint: "bg-blue-50 text-blue-800", href: "/finance/projects" },
    { k: "Disbursed", v: fmtL(disbursed), tint: "bg-green-50 text-green-800", href: "/finance/vouchers?status=passed" },
    { k: "Pending vouchers", v: pending, tint: "bg-amber-50 text-amber-800", href: "/finance/vouchers?status=pending" },
  ];

  // ---- chart data ----
  // 1) voucher status mix (counts, coloured by status)
  const statusOrder = ["raised", "certified", "passed", "returned"];
  const statusData: (Point & { color?: string })[] = statusOrder
    .map((st) => ({ label: st[0].toUpperCase() + st.slice(1), value: vouchers.filter((v) => v.status === st).length, color: STATUS_COLOR[st], href: `/finance/vouchers?status=${st}` }))
    .filter((d) => d.value > 0);

  // 2) disbursement by range (sum per range of v_project_budget.disbursed)
  const byRange = new Map<string, number>();
  for (const b of budget) {
    const rid = projRange.get(b.project_id) ?? null;
    const label = rid ? (rangeName.get(rid) ?? "—") : "Unassigned";
    byRange.set(label, (byRange.get(label) ?? 0) + Number(b.disbursed || 0));
  }
  const rangeData: Point[] = Array.from(byRange.entries())
    .map(([label, value]) => ({ label, value: Math.round(value), href: label === "Unassigned" ? undefined : `/finance/projects?range=${encodeURIComponent(label)}` }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 8);

  // 3) monthly disbursement trend from passed vouchers (last 12 months present)
  const monthly = new Map<string, number>();
  for (const v of vouchers) {
    if (v.status !== "passed") continue;
    const d = v.passed_at || v.created_at;
    if (!d) continue;
    const key = String(d).slice(0, 7); // YYYY-MM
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

  const hasCharts = statusData.length > 0 || rangeData.some((r) => r.value > 0) || trendData.length >= 2;

  return (
    <div className="p-6">
      <header className="mb-6">
        <h1 className="text-2xl font-extrabold text-forest-dark">Dashboard</h1>
        <p className="text-sm text-black/50">
          Welcome{session?.name ? `, ${session.name}` : ""} · {forestDivisionLabel(division)}
        </p>
      </header>

      <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-4">
        {kpis.map((k) => (
          <Link key={k.k} href={k.href} className="block">
            <Card className="p-4 transition hover:shadow-md hover:ring-1 hover:ring-forest/20">
              <div className={`mb-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${k.tint}`}>{k.k}</div>
              <div className="text-2xl font-extrabold text-forest-dark">{k.v}</div>
            </Card>
          </Link>
        ))}
      </div>

      {hasCharts && (
        <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-3">
          <ChartCard title="Voucher status" subtitle="Count of vouchers by stage">
            <HBarChart data={statusData} />
          </ChartCard>
          <ChartCard title="Disbursement by range" subtitle="Released amount per range">
            <HBarChart data={rangeData} valueFmt={fmtL} />
          </ChartCard>
          <ChartCard title="Monthly disbursement" subtitle="Passed vouchers, ₹ per month">
            <LineChart data={trendData} valueFmt={fmtL} />
          </ChartCard>
        </div>
      )}

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-forest-dark">Recent vouchers</h2>
          <Link href="/finance/vouchers" className="text-sm font-semibold text-forest hover:underline">View all →</Link>
        </div>
        {recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-black/40">
            No vouchers yet. Raised IX-59 vouchers appear here.
          </p>
        ) : (
          <div className="divide-y divide-black/5">
            {recent.map((v) => (
              <div key={v.id} className="flex items-center justify-between py-2.5">
                <div>
                  <div className="text-sm font-semibold">{v.challan_no}</div>
                  <div className="text-xs text-black/50">{v.payee_name}</div>
                </div>
                <div className="flex items-center gap-3">
                  <span className="text-sm font-bold">{fmtL(v.total_amount)}</span>
                  <StatusBadge status={v.status} />
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
