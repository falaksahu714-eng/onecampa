import { db } from "@/lib/db";
import { getSession, activeDivisionId } from "@/lib/auth";
import { getDivision, forestDivisionLabel } from "@/lib/division";
import { CaReportClient, type CaRow } from "@/components/CaReportClient";

export const dynamic = "force-dynamic";

export default async function CaReportPage() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";

  const [{ data: rows }, division] = await Promise.all([
    supabase.from("ca_proposals").select("*").eq("division_id", divisionId)
      .order("sort_order", { ascending: true }).order("sno", { ascending: true }),
    getDivision(divisionId),
  ]);

  const role = session?.role;
  const canEdit = role === "super_admin" || role === "admin" || role === "dfo";

  return <CaReportClient rows={(rows ?? []) as CaRow[]} divisionLabel={forestDivisionLabel(division)} canEdit={canEdit} />;
}
