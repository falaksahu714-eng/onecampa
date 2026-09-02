import { requireRole, activeDivisionId } from "@/lib/auth";
import { db } from "@/lib/db";
import { OnboardCityClient } from "@/components/OnboardCityClient";

export const dynamic = "force-dynamic";

export default async function DivisionsPage() {
  const session = await requireRole("super_admin");
  const supabase = db();
  const activeId = await activeDivisionId(session);

  const { data: divisions } = await supabase
    .from("divisions").select("id,name,name_hi,code").order("name");

  // counts per division for the overview table
  const ids = (divisions ?? []).map((d: any) => d.id);
  const [{ data: ranges }, { data: users }] = await Promise.all([
    ids.length ? supabase.from("ranges").select("division_id").in("division_id", ids) : Promise.resolve({ data: [] as any[] }),
    ids.length ? supabase.from("users").select("division_id").in("division_id", ids) : Promise.resolve({ data: [] as any[] }),
  ]);
  const countBy = (rows: any[]) => {
    const m = new Map<string, number>();
    for (const r of rows ?? []) m.set(r.division_id, (m.get(r.division_id) ?? 0) + 1);
    return m;
  };
  const rangeCount = countBy(ranges ?? []);
  const userCount = countBy(users ?? []);

  const rows = (divisions ?? []).map((d: any) => ({
    ...d, ranges: rangeCount.get(d.id) ?? 0, officers: userCount.get(d.id) ?? 0,
  }));

  return <OnboardCityClient divisions={rows} activeId={activeId} />;
}
