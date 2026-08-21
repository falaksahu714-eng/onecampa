import { db } from "@/lib/db";
import { getSession } from "@/lib/auth";
import { SanctionsClient, type SanctionRecord } from "@/components/SanctionsClient";

export const dynamic = "force-dynamic";

export default async function SanctionsPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = session?.division_id ?? "";

  const { data: letters } = await supabase
    .from("sanction_letters").select("*").eq("division_id", divisionId).order("created_at", { ascending: false });
  const ids = (letters ?? []).map((l: any) => l.id);
  const { data: rows } = ids.length
    ? await supabase.from("sanction_rows").select("*").in("sanction_id", ids).order("sort_order")
    : { data: [] as any[] };

  const rowsBy = new Map<string, any[]>();
  for (const r of rows ?? []) { const a = rowsBy.get(r.sanction_id) ?? []; a.push(r); rowsBy.set(r.sanction_id, a); }
  const records: SanctionRecord[] = (letters ?? []).map((l: any) => ({ ...l, rows: rowsBy.get(l.id) ?? [] }));

  const canEdit = session?.role === "admin" || session?.role === "dfo";
  return <SanctionsClient records={records} canEdit={canEdit} />;
}
