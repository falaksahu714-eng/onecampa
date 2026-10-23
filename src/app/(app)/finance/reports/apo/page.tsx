import { db } from "@/lib/db";
import { getSession, activeDivisionId } from "@/lib/auth";
import { getDivision, forestDivisionLabel } from "@/lib/division";
import { ApoReportClient, type ApoProjectRow } from "@/components/ApoReportClient";

export const dynamic = "force-dynamic";

/** "12.5 ha · 3 Nos" — sum works' qty grouped by unit so mixed units stay honest. */
function physicalSummary(works: { qty: number | null; unit: string | null }[]): string {
  const byUnit = new Map<string, number>();
  for (const w of works) {
    if (w.qty == null) continue;
    const u = (w.unit || "").trim() || "—";
    byUnit.set(u, (byUnit.get(u) ?? 0) + Number(w.qty));
  }
  return [...byUnit.entries()]
    .map(([u, q]) => `${q.toLocaleString("en-IN", { maximumFractionDigits: 3 })}${u === "—" ? "" : " " + u}`)
    .join(" · ");
}

export default async function ApoReportPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";

  const [{ data: projects }, division] = await Promise.all([
    supabase.from("projects").select("id,name,apo_table_no,year").eq("division_id", divisionId).eq("archived", false).order("name"),
    getDivision(divisionId),
  ]);
  const pids = (projects ?? []).map((p: any) => p.id);
  const { data: works } = pids.length
    ? await supabase.from("works").select("project_id,amount,qty,unit").in("project_id", pids)
    : { data: [] as any[] };

  const worksByProject = new Map<string, { amount: number; qty: number | null; unit: string | null }[]>();
  for (const w of works ?? []) {
    const a = worksByProject.get(w.project_id) ?? [];
    a.push({ amount: Number(w.amount || 0), qty: w.qty, unit: w.unit });
    worksByProject.set(w.project_id, a);
  }

  const rows: ApoProjectRow[] = (projects ?? []).map((p: any) => {
    const ws = worksByProject.get(p.id) ?? [];
    const amount = ws.reduce((s, w) => s + w.amount, 0);
    return {
      id: p.id, name: p.name,
      amountLakh: amount / 1e5,
      physical: physicalSummary(ws),
      apo_table_no: p.apo_table_no ?? null,
    };
  });

  // report year = most common non-null project year, else a sensible default
  const yearCount = new Map<string, number>();
  for (const p of projects ?? []) if (p.year) yearCount.set(p.year, (yearCount.get(p.year) ?? 0) + 1);
  const year = [...yearCount.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "2026-27";

  const role = session?.role;
  const canEdit = role === "super_admin" || role === "admin" || role === "dfo";

  return <ApoReportClient projects={rows} year={year} divisionLabel={forestDivisionLabel(division)} canEdit={canEdit} />;
}
