"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { FolderPlus, Leaf, Menu, Plus, PlusCircle, Upload } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { LangProvider, useLang } from "@/lib/lang";
import type { Session } from "@/lib/session";

function LangToggle() {
  const { lang, toggle } = useLang();
  return (
    <button
      type="button"
      onClick={toggle}
      aria-label={lang === "en" ? "Switch to Hindi" : "Switch to English"}
      className="shrink-0 rounded-full border border-forest/30 bg-forest-tint/70 px-3 py-1 text-xs font-bold text-forest-dark transition hover:bg-forest-tint active:scale-95"
    >
      {lang === "en" ? "हिंदी" : "English"}
    </button>
  );
}

function GlobalQuickFab() {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const { lang } = useLang();
  const isHi = lang === "hi";
  // Dashboard, Projects, and Vouchers render their own modal-aware '+' menu
  if (
    pathname.startsWith("/finance/dashboard") ||
    pathname.startsWith("/finance/projects") ||
    pathname.startsWith("/finance/vouchers")
  ) {
    return null;
  }
  return (
    <>
      {open && (
        <div
          className="fixed inset-0 z-[55] bg-black/15 backdrop-blur-[1px]"
          onClick={() => setOpen(false)}
          aria-hidden
        />
      )}
      <div className="no-print fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2.5">
        {open && (
          <div className="flex flex-col items-end gap-2">
            <Link
              href="/finance/vouchers?new=1"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
            >
              <PlusCircle className="h-4 w-4 text-forest" />
              {isHi ? "नया वाउचर" : "New Voucher"}
            </Link>
            <Link
              href="/finance/projects?new=1"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
            >
              <FolderPlus className="h-4 w-4 text-forest" />
              {isHi ? "नई परियोजना" : "New Project"}
            </Link>
            <Link
              href="/finance/upload"
              onClick={() => setOpen(false)}
              className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
            >
              <Upload className="h-4 w-4 text-forest" />
              {isHi ? "PDF अपलोड करें" : "Upload PDF"}
            </Link>
          </div>
        )}
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          aria-label={open ? "Close quick actions" : "Open quick actions"}
          aria-expanded={open}
          className="grid h-14 w-14 place-items-center rounded-full bg-forest text-white shadow-xl ring-2 ring-white transition hover:bg-forest-dark active:scale-95"
        >
          <Plus className={`h-6 w-6 transition-transform duration-200 ${open ? "rotate-45" : ""}`} />
        </button>
      </div>
    </>
  );
}

export function Shell({ session, divisionName, divisions, activeDivisionId, badges = {}, children }: {
  session: Session;
  divisionName: string | null;
  divisions: { id: string; name: string; code: string | null }[];
  activeDivisionId: string | null;
  badges?: Record<string, number>;
  children: React.ReactNode;
}) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const canWrite = session.role !== "ceo_campa" && session.role !== "ccf";

  return (
    <LangProvider>
      <div className="flex min-h-screen">
        {/* mobile top bar */}
        <div className="no-print fixed inset-x-0 top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-forest/15 bg-gradient-to-r from-[#f4faf6]/95 to-[#eaf3ec]/95 px-3 backdrop-blur lg:hidden">
          <div className="flex shrink-0 items-center gap-2">
            <button onClick={() => setMobileOpen(true)} aria-label="Open menu"
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-black/10 bg-[#f6f8f6] text-forest-dark transition hover:bg-forest-tint">
              <Menu className="h-4 w-4" />
            </button>
            <div className="flex shrink-0 items-center gap-1.5">
              <div className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-forest text-white">
                <Leaf className="h-4 w-4" />
              </div>
              <span className="whitespace-nowrap text-sm font-extrabold tracking-tight text-forest-dark">CAMPA One</span>
            </div>
          </div>
          <LangToggle />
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
        {canWrite && <GlobalQuickFab />}
      </div>
    </LangProvider>
  );
}
