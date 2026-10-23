import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { requireSession, isGlobalDivisionRole, isExec, scopeRangeIds } from "@/lib/auth";
import { getActiveDivision } from "@/lib/division";
import { db } from "@/lib/db";
import { Shell } from "@/components/Shell";
import { Providers } from "@/components/feedback";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const session = await requireSession();
  const activeDivision = await getActiveDivision(session);

  // open-clarification nudge for the sidebar (approximate: non-resolved threads in scope)
  let clarifyOpen = 0;
  try {
    if (activeDivision?.id && !isExec(session.role)) {
      const rids = await scopeRangeIds(session);
      let cq = db().from("clarifications").select("id", { count: "exact", head: true })
        .eq("division_id", activeDivision.id).neq("status", "resolved");
      if (rids) cq = cq.in("range_id", rids);
      const { count } = await cq;
      clarifyOpen = count ?? 0;
    }
  } catch { /* clarifications table may not exist yet */ }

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
        badges={{ "/clarifications": clarifyOpen }}
      >
        {children}
      </Shell>
    </Providers>
  );
}
