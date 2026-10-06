"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Select } from "@/components/ui";
import { ChartCard, BarChart, HBarChart, Donut, type Point } from "@/components/Charts";
import { fmt, fmtL } from "@/lib/utils";
import { switchDivision } from "@/app/(app)/actions";

export interface DivisionRow {
  id: string; name: string; code: string | null;
  projects: number; works: number;
  sanctioned: number; disbursed: number;
  pending: number; avgProgress: number;
}

const pct = (disbursed: number, sanctioned: number) =>
  sanctioned > 0 ? Math.round((disbursed / sanctioned) * 100) : 0;

export function ExecDashboardClient({ rows }: { rows: DivisionRow[] }) {
  const router = useRouter();
  const [view, setView] = useState<"overall" | "district">("overall");
  const [sort, setSort] = useState<keyof DivisionRow>("disbursed");
  const [drilling, setDrilling] = useState<string | null>(null);
  // multi-select district filter — start with every district included
  const [selected, setSelected] = useState<Set<string>>(() => new Set(rows.map((r) => r.id)));

  // set the active division to this district, then open its full project list
  async function drillInto(id: string) {
    setDrilling(id);
    await switchDivision(id);
    router.push("/finance/projects");
  }

  const allSelected = selected.size === rows.length;
  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id); else next.add(id);
      // never allow an empty selection — fall back to all
      return next.size ? next : new Set(rows.map((r) => r.id));
    });
  }
  function showOverall() {
    setSelected(new Set(rows.map((r) => r.id)));
    setView("overall");
  }

  const visible = useMemo(() => rows.filter((r) => selected.has(r.id)), [rows, selected]);

  const totals = useMemo(() => visible.reduce(
    (t, r) => ({
      divisions: t.divisions + 1,
      projects: t.projects + r.projects,
      works: t.works + r.works,
      sanctioned: t.sanctioned + r.sanctioned,
      disbursed: t.disbursed + r.disbursed,
      pending: t.pending + r.pending,
    }),
    { divisions: 0, projects: 0, works: 0, sanctioned: 0, disbursed: 0, pending: 0 },
  ), [visible]);

  const sorted = useMemo(() => {
    const copy = [...visible];
    copy.sort((a, b) => {
      const av = a[sort], bv = b[sort];
      if (typeof av === "number" && typeof bv === "number") return bv - av;
      return String(av).localeCompare(String(bv));
    });
    return copy;
  }, [visible, sort]);

  // per-district chart series (sorted desc), respecting the district selection.
  // each point carries its division id so clicking a bar/slice drills into that district.
  const mk = (key: keyof DivisionRow): Point[] =>
    [...visible]
      .map((r) => ({ id: r.id, label: r.code ?? r.name, value: Math.round(Number(r[key]) || 0), hint: r.name }))
      .sort((a, b) => b.value - a.value);
  const utilData: Point[] = [...visible]
    .map((r) => ({ id: r.id, label: r.code ?? r.name, value: pct(r.disbursed, r.sanctioned), hint: r.name }))
    .sort((a, b) => b.value - a.value);
  const onBar = (d: Point) => { if (d.id && !drilling) drillInto(d.id); };

  const scopeLabel = allSelected ? "all districts" : `${selected.size} of ${rows.length} districts`;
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
      <header className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Executive Dashboard</h1>
          <p className="text-sm text-black/50">CAMPA · read-only · showing {scopeLabel}</p>
        </div>
        <div className="w-56">
          <Select value={view} onChange={(e) => setView(e.target.value as "overall" | "district")}>
            <option value="overall">Overall (aggregate)</option>
            <option value="district">District-wise breakdown</option>
          </Select>
        </div>
      </header>

      {rows.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No divisions onboarded yet.</Card>
      ) : (
        <>
          {/* district multi-select + one-click Overall */}
          <Card className="mb-6 flex flex-wrap items-center gap-2 p-3">
            <Button size="sm" variant={allSelected && view === "overall" ? "solid" : "outline"} onClick={showOverall}>
              ★ Overall
            </Button>
            <span className="mx-1 h-5 w-px bg-black/10" />
            {rows.map((r) => {
              const on = selected.has(r.id);
              return (
                <button
                  key={r.id}
                  onClick={() => toggle(r.id)}
                  className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${
                    on ? "bg-forest text-white" : "bg-black/5 text-black/50 hover:bg-forest-tint"
                  }`}
                >
                  {on ? "✓ " : ""}{r.name}{r.code ? ` (${r.code})` : ""}
                </button>
              );
            })}
            {!allSelected && (
              <button onClick={() => setSelected(new Set(rows.map((r) => r.id)))} className="ml-1 text-sm font-semibold text-forest hover:underline">
                Select all
              </button>
            )}
          </Card>

          {view === "overall" ? (
            <>
              <div className="mb-6 grid grid-cols-2 gap-4 md:grid-cols-3 lg:grid-cols-6">
                {kpis.map((k) => (
                  <Card key={k.k} className="p-4">
                    <div className={`mb-2 inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold ${k.tint}`}>{k.k}</div>
                    <div className="text-2xl font-extrabold text-forest-dark">{k.v}</div>
                  </Card>
                ))}
              </div>
              <p className="mb-2 text-xs text-black/40">Tip: click any bar, column or slice to open that district’s projects →</p>
              <div className="mb-6 grid grid-cols-1 gap-4 lg:grid-cols-2">
                <ChartCard title="Sanctioned by district" subtitle="Total sanctioned (₹) · click to open">
                  <HBarChart data={mk("sanctioned")} valueFmt={fmtL} onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Disbursement share" subtitle="Share of ₹ released · click a slice">
                  <Donut data={mk("disbursed")} valueFmt={fmtL} onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Disbursed by district" subtitle="Released so far (₹) · click to open">
                  <HBarChart data={mk("disbursed")} valueFmt={fmtL} onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Utilisation by district" subtitle="Disbursed ÷ sanctioned · click to open">
                  <HBarChart data={utilData} unit="%" onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Projects by district" subtitle="Count of projects · click a column">
                  <BarChart data={mk("projects")} onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Avg execution progress" subtitle="Work-tracker % · click a column">
                  <BarChart data={mk("avgProgress")} unit="%" onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Works by district" subtitle="Count of works · click to open">
                  <HBarChart data={mk("works")} onBarClick={onBar} />
                </ChartCard>
                <ChartCard title="Pending vouchers by district" subtitle="Raised + certified · click to open">
                  <HBarChart data={mk("pending")} onBarClick={onBar} />
                </ChartCard>
              </div>

              <Card className="p-5">
                <h2 className="mb-1 font-bold text-forest-dark">Utilisation by district</h2>
                <p className="mb-3 text-xs text-black/40">Click a district to open its projects →</p>
                <div className="space-y-3">
                  {sorted.map((r) => {
                    const p = pct(r.disbursed, r.sanctioned);
                    return (
                      <button key={r.id} onClick={() => drillInto(r.id)} disabled={!!drilling}
                        className="block w-full rounded-lg p-1 text-left transition hover:bg-forest-tint/50">
                        <div className="mb-1 flex items-center justify-between text-sm">
                          <span className="font-semibold text-forest-dark">{r.name}{drilling === r.id ? " · opening…" : ""}</span>
                          <span className="text-black/50">{fmtL(r.disbursed)} / {fmtL(r.sanctioned)} · {p}%</span>
                        </div>
                        <div className="h-2 overflow-hidden rounded-full bg-black/10">
                          <div className="h-full rounded-full bg-forest" style={{ width: `${Math.min(100, p)}%` }} />
                        </div>
                      </button>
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
                    <tr key={r.id} onClick={() => drillInto(r.id)}
                      className={`cursor-pointer border-b border-black/5 last:border-0 hover:bg-forest-tint/40 ${drilling === r.id ? "opacity-50" : ""}`}
                      title={`Open ${r.name} projects`}>
                      <td className="px-4 py-3 font-semibold text-forest-dark">{r.name}{r.code ? ` (${r.code})` : ""} <span className="text-black/30">↗</span></td>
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
                    <td className="px-4 py-3 text-forest-dark">{allSelected ? "All districts" : "Selected districts"}</td>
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
        </>
      )}
    </div>
  );
}
