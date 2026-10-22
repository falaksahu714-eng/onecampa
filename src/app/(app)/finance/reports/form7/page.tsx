import { db } from "@/lib/db";
import { getSession, activeDivisionId } from "@/lib/auth";
import { getDivision, forestDivisionLabel } from "@/lib/division";
import { Form7Client, type F7Entry } from "@/components/Form7Client";

export const dynamic = "force-dynamic";

const YEAR = "2026-27";

export default async function Form7Page() {
  const session = await getSession();
  const supabase = db();
  const divisionId = (await activeDivisionId(session)) ?? "";

  const [{ data: entries }, { data: meta }, division] = await Promise.all([
    supabase.from("apo_form7_entries").select("*").eq("division_id", divisionId).eq("year", YEAR),
    supabase.from("apo_form7_meta").select("month").eq("division_id", divisionId).eq("year", YEAR).maybeSingle(),
    getDivision(divisionId),
  ]);

  const role = session?.role;
  const canEdit = role === "super_admin" || role === "admin" || role === "dfo";

  return (
    <Form7Client
      entries={(entries ?? []) as F7Entry[]}
      year={YEAR}
      month={meta?.month ?? null}
      divisionLabel={forestDivisionLabel(division)}
      canEdit={canEdit}
    />
  );
}
