import { db } from "@/lib/db";
import { requireRole, activeDivisionId } from "@/lib/auth";
import { VendorsClient, type Vendor } from "@/components/VendorsClient";

export const dynamic = "force-dynamic";

export default async function VendorsPage() {
  const s = await requireRole("admin", "dfo");
  const divisionId = (await activeDivisionId(s)) ?? "";
  let rows: Vendor[] = [];
  let needsMigration = false;
  try {
    const { data, error } = await db().from("vendors").select("*").eq("division_id", divisionId).order("name");
    if (error) needsMigration = /vendors|does not exist|schema cache/i.test(error.message);
    rows = (data ?? []) as Vendor[];
  } catch {
    needsMigration = true;
  }
  return <VendorsClient rows={rows} needsMigration={needsMigration} />;
}
