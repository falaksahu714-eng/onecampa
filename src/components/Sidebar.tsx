"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { cn } from "@/lib/utils";
import type { Session } from "@/lib/session";
import { switchDivision } from "@/app/(app)/actions";

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin", admin: "Admin", dfo: "DFO", range_maker: "Maker (RFO)", range_checker: "Checker (SDO)",
  ceo_campa: "CEO CAMPA", ccf: "CCF",
};

const EXEC = [
  { href: "/exec/dashboard", label: "Executive View", icon: "🏛️" },
];

const FINANCE = [
  { href: "/finance/dashboard", label: "Dashboard", icon: "📊" },
  { href: "/finance/projects", label: "Projects", icon: "📁" },
  { href: "/finance/upload", label: "Upload PDF", icon: "📄" },
  { href: "/finance/vouchers", label: "Vouchers (IX-59)", icon: "🧾" },
  { href: "/finance/vendors", label: "Vendors / Payees", icon: "🏷️" },
  { href: "/finance/reports", label: "Reports", icon: "📈" },
];
const OPERATION = [
  { href: "/operation/dashboard", label: "Ops Dashboard", icon: "📈" },
  { href: "/operation/tracker", label: "Work Tracker", icon: "🛠️" },
  { href: "/operation/compartments", label: "Compartments", icon: "🌲" },
  { href: "/clarifications", label: "Clarifications", icon: "💬" },
];
const ADMIN = [
  { href: "/admin/users", label: "Users & Logins", icon: "👥" },
  { href: "/admin/areas", label: "Areas", icon: "🗺️" },
  { href: "/admin/sor", label: "SOR Rates", icon: "📋" },
];
const SUPER_ADMIN_EXTRA = [
  { href: "/admin/divisions", label: "Divisions", icon: "🏢" },
];
const AUDIT = [
  { href: "/admin/logs", label: "Activity Logs", icon: "📜" },
];

const KEY = "ff_sidebar_collapsed";

export function Sidebar({ session, divisionName, divisions, activeDivisionId, badges = {}, mobileOpen = false, onNavigate }: {
  session: Session;
  divisionName: string | null;
  divisions: { id: string; name: string; code: string | null }[];
  activeDivisionId: string | null;
  badges?: Record<string, number>;
  mobileOpen?: boolean;
  onNavigate?: () => void;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false); // desktop-only collapse
  const [ready, setReady] = useState(false);
  const isSuper = session.role === "super_admin";
  const isExec = session.role === "ceo_campa" || session.role === "ccf";
  const canManageVendors = isSuper || session.role === "admin" || session.role === "dfo";
  const financeItems = (isExec ? FINANCE.filter((f) => f.href !== "/finance/upload") : FINANCE)
    .filter((f) => f.href !== "/finance/vendors" || canManageVendors);

  // label/section visibility: hidden ONLY on desktop when collapsed (mobile drawer always expanded)
  const lbl = cn(collapsed && "lg:hidden");

  async function onSwitchDivision(e: React.ChangeEvent<HTMLSelectElement>) {
    const id = e.target.value;
    if (!id) return;
    await switchDivision(id);
    router.refresh();
  }

  useEffect(() => {
    setCollapsed(localStorage.getItem(KEY) === "1");
    setReady(true);
  }, []);
  function toggle() {
    setCollapsed((c) => { const n = !c; localStorage.setItem(KEY, n ? "1" : "0"); return n; });
  }

  async function signOut() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.replace("/login");
    router.refresh();
  }

  const Section = ({ title, items }: { title: string; items: typeof FINANCE }) => (
    <div className="mb-4">
      <div className={cn("mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-white/40", lbl)}>{title}</div>
      {items.map((it) => {
        const active = pathname.startsWith(it.href);
        const badge = badges[it.href] ?? 0;
        return (
          <Link key={it.href} href={it.href} onClick={onNavigate} title={it.label}
            className={cn(
              "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
              collapsed && "lg:justify-center lg:gap-0 lg:px-0",
              active ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"
            )}>
            <span className="text-base leading-none">{it.icon}</span>
            <span className={cn("truncate", lbl)}>{it.label}</span>
            {badge > 0 && (
              <span className={cn(
                "ml-auto min-w-[18px] rounded-full bg-amber-400 px-1.5 py-0.5 text-center text-[10px] font-bold leading-none text-black",
                collapsed && "lg:absolute lg:right-1 lg:top-1 lg:ml-0"
              )}>{badge > 99 ? "99+" : badge}</span>
            )}
          </Link>
        );
      })}
    </div>
  );

  return (
    <aside
      className={cn(
        "no-print fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto bg-forest-dark p-3 text-white transition-transform duration-200",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        "lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 lg:self-start",
        collapsed ? "lg:w-16 lg:p-2" : "lg:w-60 lg:p-3",
        !ready && "lg:invisible" // avoid a desktop width/label flash before stored state loads
      )}
    >
      {/* brand + collapse/close */}
      <div className={cn("relative mb-4 flex items-center gap-2.5 px-1 pt-1", collapsed && "lg:justify-center lg:gap-0 lg:px-0")}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-forest text-xl">🌿</div>
        <div className={cn("min-w-0 flex-1", lbl)}>
          <div className="truncate text-sm font-extrabold">CAMPA One</div>
          <div className="truncate text-[10px] text-white/50">{divisionName ?? (isSuper ? "Select a division" : "")}</div>
        </div>
        {/* desktop collapse toggle */}
        <button onClick={toggle} title={collapsed ? "Expand" : "Collapse"}
          className={cn("hidden rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white lg:block", collapsed && "lg:absolute lg:right-0 lg:top-0")}>
          {collapsed ? "»" : "«"}
        </button>
        {/* mobile close */}
        <button onClick={onNavigate} aria-label="Close menu"
          className="rounded-md p-1 text-xl leading-none text-white/60 hover:bg-white/10 hover:text-white lg:hidden">✕</button>
      </div>

      {/* profile — full (hidden on desktop-collapsed) */}
      <div className={cn("mb-4 rounded-xl bg-white/10 p-3", collapsed && "lg:hidden")}>
        <div className="truncate text-sm font-bold">{session.name || session.email}</div>
        <div className="text-[11px] text-white/60">{ROLE_LABEL[session.role] ?? session.role}</div>
      </div>
      {/* profile — avatar only (desktop-collapsed) */}
      {collapsed && (
        <div className="mb-4 hidden place-items-center rounded-xl bg-white/10 p-2 lg:grid">
          <div title={`${session.name} · ${ROLE_LABEL[session.role] ?? session.role}`}
            className="grid h-7 w-7 place-items-center rounded-full bg-forest text-xs font-bold">
            {(session.name || session.email || "?").charAt(0).toUpperCase()}
          </div>
        </div>
      )}

      {/* super-admin / executive division switcher */}
      {(isSuper || isExec) && (
        <div className={cn("mb-4", collapsed && "lg:hidden")}>
          <div className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-white/40">Division</div>
          <select
            value={activeDivisionId ?? ""}
            onChange={onSwitchDivision}
            className="w-full rounded-lg bg-white/10 px-2 py-2 text-sm text-white outline-none focus:bg-white/15"
          >
            <option value="" disabled className="text-black">Select a division…</option>
            {divisions.map((d) => (
              <option key={d.id} value={d.id} className="text-black">
                {d.name}{d.code ? ` (${d.code})` : ""}
              </option>
            ))}
          </select>
        </div>
      )}

      <nav className="flex-1">
        {(isExec || isSuper) && <Section title="Executive" items={EXEC} />}
        <Section title="Finance" items={financeItems} />
        <Section title="Operation" items={OPERATION} />
        {(session.role === "admin" || isSuper) && (
          <Section title="Admin" items={isSuper ? [...ADMIN, ...SUPER_ADMIN_EXTRA] : ADMIN} />
        )}
        {(session.role === "admin" || session.role === "dfo" || isSuper) && (
          <Section title="Audit" items={AUDIT} />
        )}
      </nav>

      <button onClick={signOut} title="Sign out"
        className={cn(
          "mt-2 flex items-center gap-2 rounded-lg px-3 py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white",
          collapsed && "lg:justify-center lg:gap-0 lg:px-0"
        )}>
        <span>↩</span><span className={lbl}>Sign out</span>
      </button>
    </aside>
  );
}
