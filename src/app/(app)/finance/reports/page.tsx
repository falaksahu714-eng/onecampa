"use client";

import Link from "next/link";
import { ChevronRight } from "lucide-react";
import { useLang } from "@/lib/lang";

const REPORTS = [
  { href: "/finance/reports/form7", title: "APO Form-VII", titleHi: "APO प्रपत्र-VII" },
  { href: "/finance/reports/apo", title: "APO (ABSTRACT)", titleHi: "APO (सारांश)" },
  { href: "/finance/reports/ca", title: "Compensatory Afforestation (CA)", titleHi: "क्षतिपूरक वनीकरण (CA)" },
];

export default function ReportsPage() {
  const { lang } = useLang();
  const isHi = lang === "hi";
  return (
    <div className="mx-auto w-full max-w-4xl p-4 pb-24 md:p-6">
      <div className="flex flex-col gap-2.5 md:grid md:grid-cols-3 md:gap-3">
        {REPORTS.map((r) => (
          <Link
            key={r.href}
            href={r.href}
            className="flex items-center justify-between gap-3 rounded-xl bg-white px-4 py-3.5 shadow-sm ring-1 ring-black/5 transition hover:ring-forest/30 active:scale-[0.99]"
          >
            <span className="truncate text-sm font-bold text-forest-dark">{isHi ? r.titleHi : r.title}</span>
            <ChevronRight className="h-4 w-4 shrink-0 text-black/35" />
          </Link>
        ))}
      </div>
    </div>
  );
}
