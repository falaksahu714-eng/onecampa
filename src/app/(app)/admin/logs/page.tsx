import { db } from "@/lib/db";
import { requireRole, activeDivisionId } from "@/lib/auth";
import { LogsClient, type AuditRow } from "@/components/LogsClient";

export const dynamic = "force-dynamic";

export default async function LogsPage() {
  const session = await requireRole("admin", "dfo");
  const divisionId = (await activeDivisionId(session)) ?? "";
  const { data } = await db().from("audit_log")
    .select("*").eq("division_id", divisionId)
    .order("created_at", { ascending: false }).limit(500);
  return <LogsClient rows={(data ?? []) as AuditRow[]} />;
}
