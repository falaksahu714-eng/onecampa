import { db } from "@/lib/db";
import { getSession, can } from "@/lib/auth";
import { VouchersClient, type PickerProject } from "@/components/VouchersClient";

export const dynamic = "force-dynamic";

export default async function VouchersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  const supabase = db();
  const divisionId = session?.division_id ?? "";

  const [{ data: vouchers }, { data: projects }, { data: subprojects }, { data: works }, { data: ranges }] = await Promise.all([
    supabase.from("vouchers").select("*").eq("division_id", divisionId).order("created_at", { ascending: false }),
    supabase.from("projects").select("id,name").eq("division_id", divisionId).order("name"),
    supabase.from("subprojects").select("id,project_id,name").eq("division_id", divisionId),
    supabase.from("works").select("id,subproject_id,name,amount").eq("division_id", divisionId),
    supabase.from("ranges").select("id,name").eq("division_id", divisionId).order("name"),
  ]);

  const worksBySub = new Map<string, any[]>();
  for (const w of works ?? []) { const a = worksBySub.get(w.subproject_id) ?? []; a.push(w); worksBySub.set(w.subproject_id, a); }
  const subsByProj = new Map<string, any[]>();
  for (const sp2 of subprojects ?? []) {
    const a = subsByProj.get(sp2.project_id) ?? [];
    a.push({ id: sp2.id, name: sp2.name, works: worksBySub.get(sp2.id) ?? [] });
    subsByProj.set(sp2.project_id, a);
  }
  const picker: PickerProject[] = (projects ?? []).map((p: any) => ({ id: p.id, name: p.name, subprojects: subsByProj.get(p.id) ?? [] }));

  // prefill from ?p=&s=&w= (direct "generate voucher" from a Projects work row)
  const prefill = sp.p ? { project_id: sp.p, subproject_id: sp.s ?? null, work_id: sp.w ?? null } : null;

  const role = session?.role ?? "range_maker";
  return (
    <VouchersClient
      vouchers={(vouchers ?? []) as any[]}
      picker={picker}
      ranges={(ranges ?? []) as { id: string; name: string }[]}
      role={role}
      rangeId={session?.range_id ?? null}
      perms={{ raise: can(role, "raise"), certify: can(role, "certify"), pass: can(role, "pass") }}
      prefill={prefill}
    />
  );
}
