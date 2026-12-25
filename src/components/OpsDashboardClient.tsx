"use client";

import { useState } from "react";
import { Card, Badge, Select } from "@/components/ui";
import { BarChart, LineChart, HBarChart, type Point } from "@/components/Charts";
import { fmtL } from "@/lib/utils";
import { useLang } from "@/lib/lang";

const STATUS_STYLE: Record<string, string> = {
  not_started: "bg-gray-100 text-gray-600",
  in_progress: "bg-blue-100 text-blue-800",
  on_hold: "bg-amber-100 text-amber-800",
  delayed: "bg-red-100 text-red-800",
  completed: "bg-green-100 text-green-800",
};

export interface OpsKpi {
  label: string;
  value: string | number;
}

export interface OpsBlocker {
  work_name: string | null;
  project_name: string | null;
  reason: string | null;
  status: string;
  percent: number;
}

type PanelId = "completed" | "velocity" | "mix" | "disbursement";

export function OpsDashboardClient({
  kpis,
  cumulativeDone,
  perDay,
  statusDist,
  cumulativeDisb,
  blockers,
  completedCount,
  recent14Count,
  avgProgress,
  disbTotal,
}: {
  kpis: OpsKpi[];
  cumulativeDone: Point[];
  perDay: Point[];
  statusDist: (Point & { color?: string })[];
  cumulativeDisb: Point[];
  blockers: OpsBlocker[];
  completedCount: number;
  recent14Count: number;
  avgProgress: number;
  disbTotal: number;
}) {
  const [selected, setSelected] = useState<PanelId>("completed");
  const { lang } = useLang();
  const isHi = lang === "hi";

  const panels: { id: PanelId; title: string; metric: string | number; accent: string }[] = [
    { id: "completed", title: isHi ? "पूर्ण कार्य" : "Works completed", metric: completedCount, accent: "bg-forest" },
    { id: "velocity", title: isHi ? "दैनिक गति (14 दिन)" : "Daily pace (14d)", metric: `${recent14Count} done`, accent: "bg-emerald-600" },
    { id: "mix", title: isHi ? "कार्य स्थिति" : "Status mix", metric: `${avgProgress}% avg`, accent: "bg-amber-500" },
    { id: "disbursement", title: isHi ? "वितरण (30 दिन)" : "Disbursement (30d)", metric: fmtL(disbTotal), accent: "bg-blue-600" },
  ];

  const active = panels.find((p) => p.id === selected) ?? panels[0];

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-3.5 p-4 md:gap-5 md:p-6">
      {/* Master-detail performance layout: dropdown on mobile, left rail + detail on desktop */}
      <div className="flex flex-col gap-3.5 lg:flex-row lg:items-start lg:gap-5">
        {/* Mobile Dropdown Selector */}
        <div className="lg:hidden">
          <Select
            aria-label="Select operations view"
            value={selected}
            onChange={(e) => setSelected(e.target.value as PanelId)}
            className="font-semibold text-forest-dark"
          >
            {panels.map((p) => (
              <option key={p.id} value={p.id}>{p.title}</option>
            ))}
          </Select>
        </div>

        {/* Desktop Left Rail Selector */}
        <div className="hidden lg:flex lg:w-60 lg:shrink-0 lg:flex-col lg:gap-2">
          {panels.map((p) => {
            const isActive = p.id === selected;
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => setSelected(p.id)}
                aria-pressed={isActive}
                className={`shrink-0 whitespace-nowrap rounded-xl px-3.5 py-2.5 text-left text-xs font-bold transition active:scale-[0.98] lg:w-full ${
                  isActive
                    ? "bg-forest text-white shadow-sm"
                    : "bg-white/80 text-forest-dark ring-1 ring-black/5 hover:bg-white"
                }`}
              >
                {p.title}
              </button>
            );
          })}
        </div>

        {/* Focused Detail Panel */}
        <Card className="min-w-0 flex-1 p-4 md:p-5">
          <div className="mb-4 flex items-baseline justify-between gap-2">
            <h2 className="text-lg font-extrabold text-forest-dark">{active.title}</h2>
            <span className="text-lg font-extrabold tabular-nums text-forest">{active.metric}</span>
          </div>

          <div className="mb-5">
            {selected === "completed" && <LineChart data={cumulativeDone} unit=" works" height={170} />}
            {selected === "velocity" && <BarChart data={perDay} unit=" works" height={170} />}
            {selected === "mix" && <HBarChart data={statusDist} />}
            {selected === "disbursement" && <LineChart data={cumulativeDisb} color="#2563eb" valueFmt={fmtL} height={170} />}
          </div>

          {/* Compact 2x3 KPI grid (heading + value only) */}
          <div className="grid grid-cols-2 gap-3 border-t border-black/5 pt-4 sm:grid-cols-3">
            {kpis.map((k) => (
              <div key={k.label} className="min-w-0">
                <div className="truncate text-[11px] font-semibold text-black/50">{k.label}</div>
                <div className="mt-0.5 text-lg font-extrabold tabular-nums text-forest-dark">{k.value}</div>
              </div>
            ))}
          </div>
        </Card>
      </div>

      {/* Blockers & active work */}
      <Card className="p-4 md:p-5">
        <h2 className="mb-3 font-bold text-forest-dark">Blockers & active work</h2>
        {blockers.length === 0 ? (
          <p className="py-6 text-center text-sm text-black/40">No blockers reported.</p>
        ) : (
          <div className="divide-y divide-black/5">
            {blockers.map((b, i) => (
              <div key={i} className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm font-semibold text-forest-dark">{b.work_name ?? "Work"}</div>
                  <div className="truncate text-xs text-black/50">{b.project_name} · {b.reason}</div>
                </div>
                <Badge className={`shrink-0 ${STATUS_STYLE[b.status] ?? "bg-gray-100 text-gray-700"}`}>
                  {b.status.replace("_", " ")} · {b.percent}%
                </Badge>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
