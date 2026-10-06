import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSession, isGlobalDivisionRole } from "@/lib/auth";
import { getActiveDivision } from "@/lib/division";
import { db } from "@/lib/db";
import { Shell } from "@/components/Shell";
import { Providers } from "@/components/feedback";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const activeDivision = await getActiveDivision(session);

  // super_admin + CAMPA executives get a division switcher (they span all divisions).
  let divisions: { id: string; name: string; code: string | null }[] = [];
  if (isGlobalDivisionRole(session.role)) {
    const { data } = await db().from("divisions").select("id,name,code").order("name");
    divisions = data ?? [];
    // super_admin must pick a division to operate; execs default to their all-division dashboard.
    if (session.role === "super_admin") {
      const path = (await headers()).get("x-pathname") ?? "";
      if (!activeDivision && !path.startsWith("/admin/divisions")) redirect("/admin/divisions");
    }
  }

  return (
    <Providers>
      <Shell
        session={session}
        divisionName={activeDivision?.name ?? null}
        divisions={divisions}
        activeDivisionId={activeDivision?.id ?? null}
      >
        {children}
      </Shell>
    </Providers>
  );
}
