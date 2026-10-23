import { db } from "@/lib/db";
import { requireRole } from "@/lib/auth";
import { ExecDashboardClient, type DivisionRow } from "@/components/ExecDashboardClient";

export const dynamic = "force-dynamic";

/**
 * CAMPA executive view (CEO CAMPA / CCF). Aggregates every division at once — ignores the
 * active-division cookie on purpose. Read-only. super_admin can also open it.
 */
export default async function ExecDashboardPage() {
  await requireRole("ceo_campa", "ccf");
  const supabase = db();

  let rows: DivisionRow[] = [];
  try {
    const [{ data: divisions }, { data: projects }, { data: budgets }, { data: vouchers }, { data: works }, { data: tracker }] =
      await Promise.all([
        supabase.from("divisions").select("id,name,code").order("name"),
        supabase.from("projects").select("id,division_id").eq("archived", false),
        supabase.from("v_project_budget").select("project_id,sanctioned,disbursed"),
        supabase.from("vouchers").select("division_id,status"),
        supabase.from("works").select("division_id"),
        supabase.from("tracker_status").select("division_id,percent"),
      ]);

    // project_id → division_id, so budget-view rows (keyed by project) can be grouped by division
    const divOfProject = new Map<string, string>();
    for (const p of projects ?? []) divOfProject.set(p.id, p.division_id);

    const acc = new Map<string, DivisionRow>();
    for (const d of divisions ?? [])
      acc.set(d.id, { id: d.id, name: d.name, code: d.code ?? null, projects: 0, works: 0, sanctioned: 0, disbursed: 0, pending: 0, avgProgress: 0 });

    for (const p of projects ?? []) { const r = acc.get(p.division_id); if (r) r.projects += 1; }
    for (const w of works ?? []) { const r = acc.get(w.division_id); if (r) r.works += 1; }
    for (const b of budgets ?? []) {
      const div = divOfProject.get(b.project_id); if (!div) continue;
      const r = acc.get(div); if (!r) continue;
      r.sanctioned += Number(b.sanctioned || 0);
      r.disbursed += Number(b.disbursed || 0);
    }
    for (const v of vouchers ?? []) {
      if (v.status !== "raised" && v.status !== "certified") continue;
      const r = acc.get(v.division_id); if (r) r.pending += 1;
    }
    const progSum = new Map<string, { sum: number; n: number }>();
    for (const t of tracker ?? []) {
      const g = progSum.get(t.division_id) ?? { sum: 0, n: 0 };
      g.sum += Number(t.percent || 0); g.n += 1;
      progSum.set(t.division_id, g);
    }
    for (const [id, g] of progSum) { const r = acc.get(id); if (r && g.n) r.avgProgress = Math.round(g.sum / g.n); }

    rows = [...acc.values()];
  } catch {
    /* DB not seeded yet — show empty */
  }

  return <ExecDashboardClient rows={rows} />;
}
