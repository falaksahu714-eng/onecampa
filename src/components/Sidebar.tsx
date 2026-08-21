"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { cn } from "@/lib/utils";
import type { Profile } from "@/lib/types";

const ROLE_LABEL: Record<string, string> = {
  admin: "Admin", dfo: "DFO", range_maker: "Maker (RFO)", range_checker: "Checker (SDO)",
};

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
];
const ADMIN = [
  { href: "/admin/users", label: "Users & Logins", icon: "👥" },
  { href: "/admin/areas", label: "Areas", icon: "🗺️" },
  { href: "/admin/sor", label: "SOR Rates", icon: "📋" },
];

export function Sidebar({ profile }: { profile: Profile }) {
  const pathname = usePathname();
  const router = useRouter();

  async function signOut() {
    await createClient().auth.signOut();
    router.replace("/login");
    router.refresh();
  }

  const Section = ({ title, items }: { title: string; items: typeof FINANCE }) => (
    <div className="mb-4">
      <div className="mb-1 px-3 text-[10px] font-bold uppercase tracking-wider text-white/40">{title}</div>
      {items.map((it) => {
        const active = pathname.startsWith(it.href);
        return (
          <Link key={it.href} href={it.href}
            className={cn("flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition",
              active ? "bg-white/15 text-white" : "text-white/70 hover:bg-white/10 hover:text-white")}>
            <span>{it.icon}</span>{it.label}
          </Link>
        );
      })}
    </div>
  );

  return (
    <aside className="no-print flex w-60 shrink-0 flex-col bg-forest-dark p-3 text-white">
      <div className="mb-5 flex items-center gap-2.5 px-2 pt-2">
        <div className="grid h-9 w-9 place-items-center rounded-lg bg-forest text-xl">🌿</div>
        <div>
          <div className="text-sm font-extrabold">Forest Finance</div>
          <div className="text-[10px] text-white/50">Kawardha Division</div>
        </div>
      </div>

      <div className="mb-4 rounded-xl bg-white/10 p-3">
        <div className="text-sm font-bold">{profile.full_name || profile.email}</div>
        <div className="text-[11px] text-white/60">{ROLE_LABEL[profile.role] ?? profile.role}</div>
      </div>

      <nav className="flex-1 overflow-y-auto">
        <Section title="Finance" items={FINANCE} />
        <Section title="Operation" items={OPERATION} />
        {profile.role === "admin" && <Section title="Admin" items={ADMIN} />}
      </nav>

      <button onClick={signOut}
        className="mt-2 rounded-lg px-3 py-2 text-left text-sm text-white/70 hover:bg-white/10 hover:text-white">
        ↩ Sign out
      </button>
    </aside>
  );
}
