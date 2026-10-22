import Link from "next/link";
import { Card } from "@/components/ui";

export const dynamic = "force-dynamic";

const REPORTS = [
  {
    href: "/finance/reports/form7",
    icon: "📋",
    title: "APO Form-VII",
    desc: "New Form-VII — full Tables 1–15 monthly progress: sanctioned Physical/Financial + expenditure per work, auto subtotals/grand total. Bulk-fill by uploading the Form-VII Excel.",
  },
  {
    href: "/finance/reports/apo",
    icon: "📑",
    title: "APO (ABSTRACT)",
    desc: "Annual Plan of Operation abstract — works rolled up into the standard CAMPA tables with Physical & Proposed Amount, per-table subtotals and a grand total.",
  },
  {
    href: "/finance/reports/ca",
    icon: "🌳",
    title: "Compensatory Afforestation (CA)",
    desc: "CA land-diversion report — PC proposal vs CA executed, proposed for the current FY, remaining CA and interest amount.",
  },
];

export default function ReportsPage() {
  return (
    <div className="p-6">
      <header className="mb-4">
        <h1 className="text-2xl font-extrabold text-forest-dark">Reports</h1>
        <p className="text-sm text-black/50">CAMPA statutory reports</p>
      </header>
      <div className="grid gap-4 sm:grid-cols-2">
        {REPORTS.map((r) => (
          <Link key={r.href} href={r.href}>
            <Card className="h-full p-5 transition hover:border-forest hover:shadow-md">
              <div className="mb-2 text-3xl">{r.icon}</div>
              <div className="text-lg font-bold text-forest-dark">{r.title}</div>
              <p className="mt-1 text-sm text-black/55">{r.desc}</p>
            </Card>
          </Link>
        ))}
      </div>
    </div>
  );
}
