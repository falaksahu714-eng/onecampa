import { db } from "@/lib/db";
import { getSession, scopeRangeIds, activeDivisionId } from "@/lib/auth";
import { getDivision, forestDivisionLabel } from "@/lib/division";
import { Card, StatusBadge } from "@/components/ui";
import { fmtL } from "@/lib/utils";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function DashboardPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";
  const division = await getDivision(divisionId);
  const rids = await scopeRangeIds(session); // range roles → own range(s)

  // scope everything to the user's division (and range, if a range role)
  let projectCount = 0;
  let vouchers: any[] = [];
  let budget: { sanctioned: number; disbursed: number }[] = [];
  try {
    let projQ = supabase.from("projects").select("id").eq("division_id", divisionId);
    if (rids) projQ = projQ.in("range_id", rids);
    const { data: projRows } = await projQ;
    const pids = (projRows ?? []).map((p: any) => p.id);
    projectCount = pids.length;

    let vouchQ = supabase.from("vouchers")
      .select("id,status,total_amount,payee_name,challan_no,created_at")
      .eq("division_id", divisionId).order("created_at", { ascending: false }).limit(6);
    if (rids) vouchQ = vouchQ.in("range_id", rids);

    const [vs, bd] = await Promise.all([
      vouchQ,
      pids.length ? supabase.from("v_project_budget").select("sanctioned,disbursed").in("project_id", pids)
                  : Promise.resolve({ data: [] as any[] }),
    ]);
    vouchers = vs.data ?? [];
    budget = (bd.data as any[]) ?? [];
  } catch {
    /* DB not seeded yet — show zeros */
  }

  const sanctioned = budget.reduce((s, b) => s + Number(b.sanctioned || 0), 0);
  const disbursed = budget.reduce((s, b) => s + Number(b.disbursed || 0), 0);
  const pending = vouchers.filter((v) => v.status === "raised" || v.status === "certified").length;

  const kpis = [
    { k: "Projects", v: projectCount, tint: "bg-forest-tint text-forest-dark" },
    { k: "Sanctioned", v: fmtL(sanctioned), tint: "bg-blue-50 text-blue-800" },
    { k: "Disbursed", v: fmtL(disbursed), tint: "bg-green-50 text-green-800" },
    { k: "Pending vouchers", v: pending, tint: "bg-amber-50 text-amber-800" },
  ];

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
          <Card key={k.k} className="p-4">
            <div className={`mb-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${k.tint}`}>{k.k}</div>
            <div className="text-2xl font-extrabold text-forest-dark">{k.v}</div>
          </Card>
        ))}
      </div>

      <Card className="p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-forest-dark">Recent vouchers</h2>
          <Link href="/finance/vouchers" className="text-sm font-semibold text-forest hover:underline">View all →</Link>
        </div>
        {vouchers.length === 0 ? (
          <p className="py-6 text-center text-sm text-black/40">
            No vouchers yet. Raised IX-59 vouchers appear here.
          </p>
        ) : (
          <div className="divide-y divide-black/5">
            {vouchers.map((v) => (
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
