import { db } from "@/lib/db";
import { requireRole, activeDivisionId } from "@/lib/auth";
import { SorClient, type SorRow } from "@/components/SorClient";

export const dynamic = "force-dynamic";

export default async function SorPage() {
  const admin = await requireRole("admin");
  const { data } = await db().from("sor_rates").select("*").eq("division_id", (await activeDivisionId(admin)) ?? "").order("sor_no");
  return <SorClient rows={(data ?? []) as SorRow[]} />;
}
