import { db } from "@/lib/db";
import { getSession, can, scopeRangeIds, activeDivisionId } from "@/lib/auth";
import { VouchersClient, type PickerProject } from "@/components/VouchersClient";

export const dynamic = "force-dynamic";

export default async function VouchersPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";

  const rids = await scopeRangeIds(session); // range roles → own range(s)
  let vouchQ = supabase.from("vouchers").select("*").eq("division_id", divisionId).order("created_at", { ascending: false });
  if (rids) vouchQ = vouchQ.in("range_id", rids);
  let projQ = supabase.from("projects").select("id,name").eq("division_id", divisionId).eq("archived", false).order("name");
  if (rids) projQ = projQ.in("range_id", rids);
  const [{ data: vouchers }, { data: projects }] = await Promise.all([vouchQ, projQ]);
  const pickIds = (projects ?? []).map((p: any) => p.id);
  const voucherIds = (vouchers ?? []).map((v: any) => v.id);

  const [{ data: subprojects }, { data: works }, { data: ranges }, { data: spBud }, { data: pBud }, { data: allocs }] = await Promise.all([
    pickIds.length ? supabase.from("subprojects").select("id,project_id,name").in("project_id", pickIds) : Promise.resolve({ data: [] as any[] }),
    pickIds.length ? supabase.from("works").select("id,subproject_id,name,amount,category").in("project_id", pickIds) : Promise.resolve({ data: [] as any[] }),
    supabase.from("ranges").select("id,name").eq("division_id", divisionId).order("name"),
    pickIds.length ? supabase.from("v_subproject_budget").select("subproject_id,sanctioned,disbursed").in("project_id", pickIds) : Promise.resolve({ data: [] as any[] }),
    pickIds.length ? supabase.from("v_project_budget").select("project_id,sanctioned,disbursed").in("project_id", pickIds) : Promise.resolve({ data: [] as any[] }),
    voucherIds.length ? supabase.from("voucher_allocations").select("voucher_id,project_id,subproject_id,work_id,amount").in("voucher_id", voucherIds) : Promise.resolve({ data: [] as any[] }),
  ]);

  // budget context so the voucher builder can warn when a total exceeds what's left
  const spB = new Map((spBud ?? []).map((b: any) => [b.subproject_id, b]));
  const pB = new Map((pBud ?? []).map((b: any) => [b.project_id, b]));
  // per-work disbursed = sum of allocations on active vouchers booked against that work
  const statusOf = new Map((vouchers ?? []).map((v: any) => [v.id, v.status]));
  const allocByVoucher = new Map<string, any[]>();
  const workDisbursed = new Map<string, number>();
  for (const a of allocs ?? []) {
    (allocByVoucher.get(a.voucher_id) ?? allocByVoucher.set(a.voucher_id, []).get(a.voucher_id)!).push(a);
    const st = statusOf.get(a.voucher_id);
    if (!a.work_id || st === "returned" || st === "cancelled") continue;
    workDisbursed.set(a.work_id, (workDisbursed.get(a.work_id) ?? 0) + Number(a.amount || 0));
  }

  const worksBySub = new Map<string, any[]>();
  const workCategory = new Map<string, string>();
  for (const w of works ?? []) {
    const a = worksBySub.get(w.subproject_id) ?? [];
    a.push({ id: w.id, name: w.name, amount: Number(w.amount || 0), disbursed: workDisbursed.get(w.id) ?? 0, category: w.category ?? null });
    worksBySub.set(w.subproject_id, a);
    if (w.category) workCategory.set(w.id, w.category);
  }
  const subsByProj = new Map<string, any[]>();
  for (const sp2 of subprojects ?? []) {
    const b = spB.get(sp2.id);
    const a = subsByProj.get(sp2.project_id) ?? [];
    a.push({
      id: sp2.id, name: sp2.name,
      sanctioned: Number(b?.sanctioned ?? 0), disbursed: Number(b?.disbursed ?? 0),
      works: worksBySub.get(sp2.id) ?? [],
    });
    subsByProj.set(sp2.project_id, a);
  }
  const picker: PickerProject[] = (projects ?? []).map((p: any) => {
    const b = pB.get(p.id);
    return {
      id: p.id, name: p.name,
      sanctioned: Number(b?.sanctioned ?? 0), disbursed: Number(b?.disbursed ?? 0),
      subprojects: subsByProj.get(p.id) ?? [],
    };
  });

  // prefill from ?p=&s=&w= (direct "generate voucher" from a Projects work row)
  const prefill = sp.p ? { project_id: sp.p, subproject_id: sp.s ?? null, work_id: sp.w ?? null } : null;

  // active vendors master → payee dropdown in the builder (graceful if migration not yet run)
  let vendors: { id: string; name: string; phone: string | null; contact_person: string | null }[] = [];
  try {
    const { data } = await supabase.from("vendors").select("id,name,phone,contact_person")
      .eq("division_id", divisionId).eq("is_active", true).order("name");
    vendors = (data ?? []) as any[];
  } catch { /* vendors table not created yet */ }

  const role = session?.role ?? "range_maker";
  return (
    <VouchersClient
      vouchers={((vouchers ?? []) as any[]).map((v) => ({ ...v, work_category: v.work_id ? workCategory.get(v.work_id) ?? null : null, allocations: allocByVoucher.get(v.id) ?? [] }))}
      picker={picker}
      ranges={(ranges ?? []) as { id: string; name: string }[]}
      vendors={vendors}
      role={role}
      rangeId={session?.range_id ?? null}
      perms={{ raise: can(role, "raise"), certify: can(role, "certify"), pass: can(role, "pass") }}
      prefill={prefill}
      initialOpenNew={sp.new === "1"}
      initialFilter={sp.status ?? null}
      initialMonth={sp.month ?? null}
      initialProjectFilter={sp.project ?? null}
      initialSubprojectFilter={sp.subproject ?? null}
    />
  );
}
