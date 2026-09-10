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
  { href: "/finance/sanctions", label: "Sanction Letters", icon: "📜" },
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

const KEY = "ff_sidebar_collapsed";

export function Sidebar({ session, divisionName, divisions, activeDivisionId }: {
  session: Session;
  divisionName: string | null;
  divisions: { id: string; name: string; code: string | null }[];
  activeDivisionId: string | null;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const [collapsed, setCollapsed] = useState(false);
  const [ready, setReady] = useState(false);
  const isSuper = session.role === "super_admin";
  const isExec = session.role === "ceo_campa" || session.role === "ccf";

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
      {!collapsed && <div className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-white/40">{title}</div>}
      {items.map((it) => {
        const active = pathname.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href} title={collapsed ? it.label : undefined}
            className={cn(
              "flex items-center rounded-lg py-2 text-sm font-medium transition",
              collapsed ? "justify-center px-0" : "gap-2.5 px-3",
              active ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white"
            )}>
            <span className="text-base leading-none">{it.icon}</span>
            {!collapsed && <span className="truncate">{it.label}</span>}
          </Link>
        );
      })}
    </div>
  );

  return (
    <aside
      className={cn(
        "no-print sticky top-0 flex h-screen shrink-0 flex-col self-start overflow-y-auto bg-forest-dark text-white transition-[width] duration-200",
        collapsed ? "w-16 p-2" : "w-60 p-3",
        !ready && "invisible" // avoid a flash before we read the stored state
      )}
    >
      {/* brand + collapse toggle */}
      <div className={cn("mb-4 flex items-center pt-1", collapsed ? "justify-center" : "gap-2.5 px-1")}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-forest text-xl">🌿</div>
        {!collapsed && (
          <div className="min-w-0 flex-1">
            <div className="truncate text-sm font-extrabold">Forest Finance</div>
            <div className="truncate text-[10px] text-white/50">{divisionName ?? (isSuper ? "Select a division" : "")}</div>
          </div>
        )}
        <button onClick={toggle} title={collapsed ? "Expand" : "Collapse"}
          className={cn("rounded-md p-1 text-white/60 hover:bg-white/10 hover:text-white", collapsed && "absolute right-1 top-1")}>
          {collapsed ? "»" : "«"}
        </button>
      </div>

      {/* profile */}
      <div className={cn("mb-4 rounded-xl bg-white/10", collapsed ? "grid place-items-center p-2" : "p-3")}>
        {collapsed ? (
          <div title={`${session.name} · ${ROLE_LABEL[session.role] ?? session.role}`}
            className="grid h-7 w-7 place-items-center rounded-full bg-forest text-xs font-bold">
            {(session.name || session.email || "?").charAt(0).toUpperCase()}
          </div>
        ) : (
          <>
            <div className="truncate text-sm font-bold">{session.name || session.email}</div>
            <div className="text-[11px] text-white/60">{ROLE_LABEL[session.role] ?? session.role}</div>
          </>
        )}
      </div>

      {/* super-admin / executive division switcher */}
      {(isSuper || isExec) && !collapsed && (
        <div className="mb-4">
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
        <Section title="Finance" items={isExec ? FINANCE.filter((f) => f.href !== "/finance/upload") : FINANCE} />
        <Section title="Operation" items={OPERATION} />
        {(session.role === "admin" || isSuper) && (
          <Section title="Admin" items={isSuper ? [...ADMIN, ...SUPER_ADMIN_EXTRA] : ADMIN} />
        )}
      </nav>

      <button onClick={signOut} title="Sign out"
        className={cn(
          "mt-2 flex items-center rounded-lg py-2 text-sm text-white/70 hover:bg-white/10 hover:text-white",
          collapsed ? "justify-center px-0" : "gap-2 px-3"
        )}>
        <span>↩</span>{!collapsed && <span>Sign out</span>}
      </button>
    </aside>
  );
}
