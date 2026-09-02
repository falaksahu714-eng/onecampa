import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSession } from "@/lib/auth";
import { getActiveDivision } from "@/lib/division";
import { db } from "@/lib/db";
import { Sidebar } from "@/components/Sidebar";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const activeDivision = await getActiveDivision(session);

  // super_admin gets a division switcher; with none picked, route them to the divisions hub.
  let divisions: { id: string; name: string; code: string | null }[] = [];
  if (session.role === "super_admin") {
    const { data } = await db().from("divisions").select("id,name,code").order("name");
    divisions = data ?? [];
    const path = (await headers()).get("x-pathname") ?? "";
    if (!activeDivision && !path.startsWith("/admin/divisions")) redirect("/admin/divisions");
  }

  return (
    <div className="flex min-h-screen">
      <Sidebar
        session={session}
        divisionName={activeDivision?.name ?? null}
        divisions={divisions}
        activeDivisionId={activeDivision?.id ?? null}
      />
      <main className="flex-1 overflow-x-hidden">{children}</main>
    </div>
  );
}
