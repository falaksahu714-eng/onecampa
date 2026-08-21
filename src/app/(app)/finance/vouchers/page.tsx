import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { can } from "@/lib/auth";
import { VouchersClient, type PickerProject } from "@/components/VouchersClient";

export const dynamic = "force-dynamic";

export default async function VouchersPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = session?.division_id ?? "";

  const [{ data: vouchers }, { data: projects }, { data: subprojects }, { data: works }] = await Promise.all([
    supabase.from("vouchers").select("*").eq("division_id", divisionId).order("created_at", { ascending: false }),
    supabase.from("projects").select("id,name").eq("division_id", divisionId).order("name"),
    supabase.from("subprojects").select("id,project_id,name").eq("division_id", divisionId),
    supabase.from("works").select("id,subproject_id,name,amount").eq("division_id", divisionId),
  ]);

  // assemble picker tree
  const worksBySub = new Map<string, any[]>();
  for (const w of works ?? []) {
    const a = worksBySub.get(w.subproject_id) ?? []; a.push(w); worksBySub.set(w.subproject_id, a);
  }
  const subsByProj = new Map<string, any[]>();
  for (const sp of subprojects ?? []) {
    const a = subsByProj.get(sp.project_id) ?? [];
    a.push({ id: sp.id, name: sp.name, works: worksBySub.get(sp.id) ?? [] });
    subsByProj.set(sp.project_id, a);
  }
  const picker: PickerProject[] = (projects ?? []).map((p: any) => ({
    id: p.id, name: p.name, subprojects: subsByProj.get(p.id) ?? [],
  }));

  const role = session?.role ?? "range_maker";
  return (
    <VouchersClient
      vouchers={(vouchers ?? []) as any[]}
      picker={picker}
      role={role}
      rangeId={session?.range_id ?? null}
      perms={{ raise: can(role, "raise"), certify: can(role, "certify"), pass: can(role, "pass") }}
      siteUrl={process.env.NEXT_PUBLIC_SITE_URL || ""}
    />
  );
}
