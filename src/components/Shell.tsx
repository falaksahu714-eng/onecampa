"use client";

import { useState } from "react";
import { Sidebar } from "@/components/Sidebar";
import type { Session } from "@/lib/session";

export function Shell({ session, divisionName, divisions, activeDivisionId, badges = {}, children }: {
  session: Session;
  divisionName: string | null;
  divisions: { id: string; name: string; code: string | null }[];
  activeDivisionId: string | null;
  badges?: Record<string, number>;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);

  return (
    <div className="flex min-h-screen">
      {/* mobile top bar */}
      <div className="no-print fixed inset-x-0 top-0 z-30 flex h-14 items-center gap-3 border-b border-black/5 bg-white/90 px-4 backdrop-blur lg:hidden">
        <button onClick={() => setMobileOpen(true)} aria-label="Open menu"
          className="-ml-1 rounded-md p-1.5 text-xl leading-none text-forest-dark hover:bg-forest-tint">☰</button>
        <div className="flex items-center gap-2">
          <div className="grid h-7 w-7 place-items-center rounded-md bg-forest text-sm">🌿</div>
          <span className="text-sm font-extrabold text-forest-dark">CAMPA One</span>
        </div>
      </div>

      {/* backdrop (mobile, when drawer open) */}
      {mobileOpen && <div className="no-print fixed inset-0 z-40 bg-black/40 lg:hidden" onClick={() => setMobileOpen(false)} aria-hidden />}

      <Sidebar
        session={session}
        divisionName={divisionName}
        divisions={divisions}
        activeDivisionId={activeDivisionId}
        badges={badges}
        mobileOpen={mobileOpen}
        onNavigate={() => setMobileOpen(false)}
      />

      <main className="flex-1 overflow-x-hidden pt-14 lg:pt-0">{children}</main>
    </div>
  );
}
