"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import {
  Activity,
  Building2,
  ClipboardCheck,
  ClipboardList,
  FileBarChart2,
  FolderKanban,
  Landmark,
  LayoutDashboard,
  Leaf,
  LogOut,
  MapPin,
  MessageSquare,
  ReceiptText,
  ScrollText,
  Store,
  Trees,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useLang } from "@/lib/lang";
import type { Session } from "@/lib/session";
import { switchDivision } from "@/app/(app)/actions";

const ROLE_LABEL: Record<string, string> = {
  super_admin: "Super Admin", admin: "Admin", dfo: "DFO", range_maker: "Maker (RFO)", range_checker: "Checker (SDO)",
  ceo_campa: "CEO CAMPA", ccf: "CCF",
};

interface NavItem { href: string; label: string; labelHi: string; Icon: LucideIcon; }

const EXEC: NavItem[] = [
  { href: "/exec/dashboard", label: "Executive View", labelHi: "कार्यकारी दृश्य", Icon: Landmark },
];

const FINANCE: NavItem[] = [
  { href: "/finance/dashboard", label: "Dashboard", labelHi: "डैशबोर्ड", Icon: LayoutDashboard },
  { href: "/finance/projects", label: "Projects", labelHi: "परियोजनाएं", Icon: FolderKanban },
  { href: "/finance/vouchers", label: "Vouchers", labelHi: "वाउचर", Icon: ReceiptText },
  { href: "/finance/vendors", label: "Vendors / Payees", labelHi: "विक्रेता / भुगतानकर्ता", Icon: Store },
  { href: "/finance/reports", label: "Reports", labelHi: "रिपोर्ट्स", Icon: FileBarChart2 },
];
const OPERATION: NavItem[] = [
  { href: "/operation/dashboard", label: "Ops Dashboard", labelHi: "संचालन डैशबोर्ड", Icon: Activity },
  { href: "/operation/tracker", label: "Work Tracker", labelHi: "कार्य ट्रैकर", Icon: ClipboardCheck },
  { href: "/operation/compartments", label: "Compartments", labelHi: "वनकक्ष", Icon: Trees },
  { href: "/clarifications", label: "Clarifications", labelHi: "स्पष्टीकरण", Icon: MessageSquare },
];
const ADMIN: NavItem[] = [
  { href: "/admin/users", label: "Users & Logins", labelHi: "उपयोगकर्ता", Icon: Users },
  { href: "/admin/areas", label: "Areas", labelHi: "क्षेत्र", Icon: MapPin },
  { href: "/admin/sor", label: "SOR Rates", labelHi: "SOR दरें", Icon: ClipboardList },
];
const SUPER_ADMIN_EXTRA: NavItem[] = [
  { href: "/admin/divisions", label: "Divisions", labelHi: "वनमंडल", Icon: Building2 },
];
const AUDIT: NavItem[] = [
  { href: "/admin/logs", label: "Activity Logs", labelHi: "गतिविधि लॉग", Icon: ScrollText },
];

const SECTION_HI: Record<string, string> = {
  Executive: "कार्यकारी",
  Finance: "वित्त",
  Operation: "संचालन",
  Admin: "प्रशासन",
  Audit: "ऑडिट",
};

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
  const { lang, toggle: toggleLang } = useLang();
  const isSuper = session.role === "super_admin";
  const isExec = session.role === "ceo_campa" || session.role === "ccf";
  const canManageVendors = isSuper || session.role === "admin" || session.role === "dfo";
  const financeItems = FINANCE.filter((f) => f.href !== "/finance/vendors" || canManageVendors);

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

  const Section = ({ title, items }: { title: string; items: NavItem[] }) => (
    <div className="mb-3.5">
      <div className={cn("mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-black/40", lbl)}>
        {lang === "hi" ? (SECTION_HI[title] ?? title) : title}
      </div>
      {items.map((it) => {
        const active = pathname.startsWith(it.href);
        const badge = badges[it.href] ?? 0;
        const Icon = it.Icon;
        const text = lang === "hi" ? it.labelHi : it.label;
        return (
          <Link key={it.href} href={it.href} onClick={onNavigate} title={text}
            className={cn(
              "relative flex items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] transition",
              collapsed && "lg:justify-center lg:gap-0 lg:px-0",
              active ? "bg-[#dcebe0] font-semibold text-forest-dark shadow-2xs" : "font-medium text-[#14211a]/80 hover:bg-[#e5f0e8] hover:text-[#14211a]"
            )}>
            <Icon className={cn("h-4 w-4 shrink-0", active ? "text-forest" : "text-black/60")} />
            <span className={cn("truncate", lbl)}>{text}</span>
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
        "no-print fixed inset-y-0 left-0 z-50 flex h-screen w-64 shrink-0 flex-col overflow-y-auto border-r border-forest/15 bg-gradient-to-b from-[#f5faf6] to-[#eaf3ec] p-3 text-[#14211a] transition-transform duration-200",
        mobileOpen ? "translate-x-0" : "-translate-x-full",
        "lg:sticky lg:top-0 lg:z-auto lg:translate-x-0 lg:self-start",
        collapsed ? "lg:w-16 lg:p-2" : "lg:w-60 lg:p-3",
        !ready && "lg:invisible" // avoid a desktop width/label flash before stored state loads
      )}
    >
      {/* brand + collapse/close */}
      <div className={cn("relative mb-4 flex items-center gap-2.5 px-1 pt-1", collapsed && "lg:justify-center lg:gap-0 lg:px-0")}>
        <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-forest text-white">
          <Leaf className="h-5 w-5" />
        </div>
        <div className={cn("min-w-0 flex-1", lbl)}>
          <div className="truncate text-sm font-extrabold text-forest-dark">CAMPA One</div>
          <div className="truncate text-[11px] text-black/50">{divisionName ?? (isSuper ? "Select a division" : "")}</div>
        </div>
        {/* desktop collapse toggle */}
        <button onClick={toggle} title={collapsed ? "Expand" : "Collapse"}
          className={cn("hidden rounded-md p-1 text-black/50 hover:bg-black/5 hover:text-black lg:block", collapsed && "lg:absolute lg:right-0 lg:top-0")}>
          {collapsed ? "»" : "«"}
        </button>
        {/* mobile close */}
        <button onClick={onNavigate} aria-label="Close menu"
          className="rounded-md p-1 text-black/50 hover:bg-black/5 hover:text-black lg:hidden">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* profile — full (hidden on desktop-collapsed) */}
      <div className={cn("mb-4 rounded-xl border border-forest/10 bg-white/75 p-3 shadow-2xs", collapsed && "lg:hidden")}>
        <div className="truncate text-[13px] font-bold text-[#14211a]">{session.name || session.email}</div>
        <div className="text-[11px] font-medium text-forest-dark/65">{ROLE_LABEL[session.role] ?? session.role}</div>
      </div>
      {/* profile — avatar only (desktop-collapsed) */}
      {collapsed && (
        <div className="mb-4 hidden place-items-center rounded-xl border border-forest/10 bg-white/75 p-2 lg:grid">
          <div title={`${session.name} · ${ROLE_LABEL[session.role] ?? session.role}`}
            className="grid h-7 w-7 place-items-center rounded-full bg-forest text-xs font-bold text-white">
            {(session.name || session.email || "?").charAt(0).toUpperCase()}
          </div>
        </div>
      )}

      {/* super-admin / executive division switcher */}
      {(isSuper || isExec) && (
        <div className={cn("mb-4", collapsed && "lg:hidden")}>
          <div className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-black/40">Division</div>
          <select
            value={activeDivisionId ?? ""}
            onChange={onSwitchDivision}
            className="w-full rounded-lg border border-black/10 bg-[#f6f8f6] px-2.5 py-2 text-[13px] font-medium text-black outline-none focus:border-forest"
          >
            <option value="" disabled>Select a division…</option>
            {divisions.map((d) => (
              <option key={d.id} value={d.id}>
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

      <div className={cn("mb-2 hidden items-center justify-between border-t border-black/5 px-3 pt-3 lg:flex", collapsed && "lg:hidden")}>
        <span className="text-[11px] font-semibold text-black/50">{lang === "hi" ? "भाषा" : "Language"}</span>
        <button
          type="button"
          onClick={toggleLang}
          className="rounded-full border border-forest/30 bg-forest-tint/70 px-3 py-0.5 text-xs font-bold text-forest-dark transition hover:bg-forest-tint"
        >
          {lang === "en" ? "हिंदी" : "English"}
        </button>
      </div>

      <button onClick={signOut} title={lang === "hi" ? "लॉग आउट" : "Sign out"}
        className={cn(
          "mt-2 flex items-center gap-2.5 rounded-xl border border-forest/15 bg-white/65 px-3 py-2 text-[13px] font-medium text-[#14211a]/80 shadow-2xs transition hover:border-forest/30 hover:bg-white hover:text-[#14211a]",
          collapsed && "lg:justify-center lg:gap-0 lg:px-0"
        )}>
        <LogOut className="h-4 w-4 shrink-0 text-forest-dark/70" /><span className={lbl}>{lang === "hi" ? "लॉग आउट" : "Sign out"}</span>
      </button>
    </aside>
  );
}
