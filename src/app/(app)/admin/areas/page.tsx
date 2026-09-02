import { db } from "@/lib/db";
import { requireRole, activeDivisionId } from "@/lib/auth";
import { AreasClient, type RangeNode } from "@/components/AreasClient";

export const dynamic = "force-dynamic";

export default async function AreasPage() {
  const admin = await requireRole("admin");
  const supabase = db();
  const divisionId = (await activeDivisionId(admin)) ?? "";

  const [{ data: subs }, { data: ranges }, { data: beats }, { data: circles }, { data: comps }] = await Promise.all([
    supabase.from("sub_divisions").select("id,name").eq("division_id", divisionId).order("name"),
    supabase.from("ranges").select("id,name,sub_division_id").eq("division_id", divisionId).order("name"),
    supabase.from("beats").select("id,name,range_id").eq("division_id", divisionId).order("name"),
    supabase.from("circles").select("id,name,beat_id"),
    supabase.from("compartments").select("id,number,ctype,circle_id,range_id").eq("division_id", divisionId),
  ]);

  const subName = new Map((subs ?? []).map((s: any) => [s.id, s.name]));
  const circlesByBeat = new Map<string, any[]>();
  for (const c of circles ?? []) { const a = circlesByBeat.get(c.beat_id) ?? []; a.push(c); circlesByBeat.set(c.beat_id, a); }
  const beatsByRange = new Map<string, any[]>();
  for (const b of beats ?? []) {
    const a = beatsByRange.get(b.range_id) ?? [];
    a.push({ ...b, circles: circlesByBeat.get(b.id) ?? [] });
    beatsByRange.set(b.range_id, a);
  }
  const compsByRange = new Map<string, any[]>();
  for (const c of comps ?? []) { const a = compsByRange.get(c.range_id) ?? []; a.push(c); compsByRange.set(c.range_id, a); }

  const tree: RangeNode[] = (ranges ?? []).map((r: any) => ({
    id: r.id, name: r.name, sub_division: subName.get(r.sub_division_id) ?? "",
    beats: beatsByRange.get(r.id) ?? [],
    compartments: compsByRange.get(r.id) ?? [],
  }));

  return <AreasClient ranges={tree} />;
}
