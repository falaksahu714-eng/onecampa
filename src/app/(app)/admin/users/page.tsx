import { db } from "@/lib/db";
import { requireRole, activeDivisionId } from "@/lib/auth";
import { AdminUsersClient, type UserRow, type RangeOpt } from "@/components/AdminUsersClient";

export const dynamic = "force-dynamic";

export default async function AdminUsersPage() {
  const admin = await requireRole("admin");
  const supabase = db();
  const divisionId = (await activeDivisionId(admin)) ?? "";

  const [{ data: users }, { data: ranges }] = await Promise.all([
    supabase.from("users")
      .select("id, full_name, email, phone, role, range_id, is_active, must_change_password")
      .eq("division_id", divisionId).order("role").order("full_name"),
    supabase.from("ranges").select("id, name").eq("division_id", divisionId).order("name"),
  ]);

  const rangeName = new Map((ranges ?? []).map((r: any) => [r.id, r.name]));
  const rows: UserRow[] = (users ?? []).map((u: any) => ({ ...u, range_name: u.range_id ? rangeName.get(u.range_id) ?? null : null }));

  return <AdminUsersClient users={rows} ranges={(ranges ?? []) as RangeOpt[]} />;
}
