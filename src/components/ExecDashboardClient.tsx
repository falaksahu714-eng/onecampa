"use client";

import { useMemo, useState } from "react";
import { Card, Select } from "@/components/ui";
import { fmt, fmtL } from "@/lib/utils";

export interface DivisionRow {
  id: string; name: string; code: string | null;
  projects: number; works: number;
  sanctioned: number; disbursed: number;
  pending: number; avgProgress: number;
}

const pct = (disbursed: number, sanctioned: number) =>
  sanctioned > 0 ? Math.round((disbursed / sanctioned) * 100) : 0;

export function ExecDashboardClient({ rows }: { rows: DivisionRow[] }) {
  const [view, setView] = useState<"overall" | "district">("overall");
  const [sort, setSort] = useState<keyof DivisionRow>("disbursed");

  const totals = useMemo(() => rows.reduce(
    (t, r) => ({
      divisions: t.divisions + 1,
      projects: t.projects + r.projects,
      works: t.works + r.works,
      sanctioned: t.sanctioned + r.sanctioned,
      disbursed: t.disbursed + r.disbursed,
      pending: t.pending + r.pending,
    }),
    { divisions: 0, projects: 0, works: 0, sanctioned: 0, disbursed: 0, pending: 0 },
  ), [rows]);

  const sorted = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      const av = a[sort], bv = b[sort];
      if (typeof av === "number" && typeof bv === "number") return bv - av;
      return String(av).localeCompare(String(bv));
    });
    return copy;
  }, [rows, sort]);

  const kpis = [
    { k: "Districts (Divisions)", v: totals.divisions, tint: "bg-forest-tint text-forest-dark" },
    { k: "Projects", v: totals.projects, tint: "bg-forest-tint text-forest-dark" },
    { k: "Sanctioned", v: fmtL(totals.sanctioned), tint: "bg-blue-50 text-blue-800" },
    { k: "Disbursed", v: fmtL(totals.disbursed), tint: "bg-green-50 text-green-800" },
    { k: "Utilisation", v: `${pct(totals.disbursed, totals.sanctioned)}%`, tint: "bg-emerald-50 text-emerald-800" },
    { k: "Pending vouchers", v: totals.pending, tint: "bg-amber-50 text-amber-800" },
  ];

  return (
    <div className="p-6">
      <header className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Executive Dashboard</h1>
          <p className="text-sm text-black/50">CAMPA — all districts · read-only</p>
        </div>
        <div className="w-56">
          <Select value={view} onChange={(e) => setView(e.target.value as "overall" | "district")}>
            <option value="overall">Overall (all districts)</option>
            <option value="district">District-wise breakdown</option>
          </Select>
        </div>
      </header>

      {rows.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No divisions onboarded yet.</Card>
      ) : view === "overall" ? (
        <>
          <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
            {kpis.map((k) => (
              <Card key={k.k} className="p-4">
                <div className={`mb-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${k.tint}`}>{k.k}</div>
                <div className="text-2xl font-extrabold text-forest-dark">{k.v}</div>
              </Card>
            ))}
          </div>
          <Card className="p-5">
            <h2 className="mb-3 font-bold text-forest-dark">Utilisation by district</h2>
            <div className="space-y-3">
              {sorted.map((r) => {
                const p = pct(r.disbursed, r.sanctioned);
                return (
                  <div key={r.id}>
                    <div className="mb-1 flex items-center justify-between text-sm">
                      <span className="font-semibold">{r.name}</span>
                      <span className="text-black/50">{fmtL(r.disbursed)} / {fmtL(r.sanctioned)} · {p}%</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-black/10">
                      <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, p)}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>
        </>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black/10 text-left text-[11px] uppercase tracking-wide text-black/50">
                {([
                  ["name", "District (Division)"], ["projects", "Projects"], ["works", "Works"],
                  ["sanctioned", "Sanctioned"], ["disbursed", "Disbursed"], ["disbursed", "Util %"],
                  ["pending", "Pending"], ["avgProgress", "Avg progress"],
                ] as [keyof DivisionRow, string][]).map(([key, label], i) => (
                  <th key={i} className="cursor-pointer px-4 py-3 hover:text-forest" onClick={() => setSort(key)}>{label}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {sorted.map((r) => (
                <tr key={r.id} className="border-b border-black/5 last:border-0 hover:bg-forest-tint/40">
                  <td className="px-4 py-3 font-semibold text-forest-dark">{r.name}{r.code ? ` (${r.code})` : ""}</td>
                  <td className="px-4 py-3">{r.projects}</td>
                  <td className="px-4 py-3">{r.works}</td>
                  <td className="px-4 py-3">{fmt(r.sanctioned)}</td>
                  <td className="px-4 py-3">{fmt(r.disbursed)}</td>
                  <td className="px-4 py-3">{pct(r.disbursed, r.sanctioned)}%</td>
                  <td className="px-4 py-3">{r.pending}</td>
                  <td className="px-4 py-3">{r.avgProgress}%</td>
                </tr>
              ))}
              <tr className="bg-black/[.02] font-bold">
                <td className="px-4 py-3 text-forest-dark">All districts</td>
                <td className="px-4 py-3">{totals.projects}</td>
                <td className="px-4 py-3">{totals.works}</td>
                <td className="px-4 py-3">{fmt(totals.sanctioned)}</td>
                <td className="px-4 py-3">{fmt(totals.disbursed)}</td>
                <td className="px-4 py-3">{pct(totals.disbursed, totals.sanctioned)}%</td>
                <td className="px-4 py-3">{totals.pending}</td>
                <td className="px-4 py-3">—</td>
              </tr>
            </tbody>
          </table>
        </Card>
      )}
    </div>
  );
}
