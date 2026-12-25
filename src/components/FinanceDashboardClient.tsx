"use client";

import { useState } from "react";
import Link from "next/link";
import { FolderPlus, Plus, PlusCircle, Upload } from "lucide-react";
import { Card, StatusBadge } from "@/components/ui";
import { ChartCard, HBarChart, LineChart, type Point } from "@/components/Charts";
import { fmt, fmtL } from "@/lib/utils";
import { useLang } from "@/lib/lang";

export interface DashboardKpi {
  key: "projects" | "sanctioned" | "disbursed" | "pending";
  label: string;
  value: string | number;
  sub: string;
  href: string;
}

export interface RecentVoucher {
  id: string;
  challan_no: string;
  payee_name: string | null;
  narrative: string | null;
  total_amount: number;
  status: string;
  created_at: string;
}

export interface ProjectSummary {
  id: string;
  name: string;
  range: string;
  sanctioned: number;
  disbursed: number;
}

export function FinanceDashboardClient({
  kpis,
  projectSummaries,
  pendingVouchers,
  statusData,
  statusCounts,
  rangeData,
  trendData,
  clearancePct,
  recent,
  canWrite,
}: {
  kpis: DashboardKpi[];
  projectSummaries: ProjectSummary[];
  pendingVouchers: RecentVoucher[];
  statusData: (Point & { color?: string })[];
  statusCounts: { pending: number; raised: number; certified: number; passed: number };
  rangeData: Point[];
  trendData: Point[];
  clearancePct: number;
  recent: RecentVoucher[];
  canWrite: boolean;
}) {
  const { lang } = useLang();
  const isHi = lang === "hi";
  const kpiLabel = (k: DashboardKpi) =>
    !isHi ? k.label : ({ projects: "परियोजनाएं", sanctioned: "स्वीकृत राशि", disbursed: "वितरित राशि", pending: "लंबित वाउचर" }[k.key] ?? k.label);

  const [activeSection, setActiveSection] = useState<DashboardKpi["key"] | null>(null);
  const [tab, setTab] = useState<"status" | "range">("status");
  const [fabOpen, setFabOpen] = useState(false);
  const hasCharts = statusData.length > 0 || rangeData.some((r) => r.value > 0) || trendData.length >= 2;
  const maxRange = Math.max(1, ...rangeData.map((r) => r.value));
  const activeKpi = kpis.find((k) => k.key === activeSection) ?? null;

  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-4 p-4 pb-24 md:gap-6 md:p-6 md:pb-24">
      {/* Single compact summary card: 2x2 grid (mobile) / 4-col (desktop), heading + value only */}
      <Card className="p-3 md:p-4">
        <section aria-label="Key Financial Metrics" className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {kpis.map((k) => {
            const active = activeSection === k.key;
            return (
              <button
                key={k.key}
                type="button"
                onClick={() => setActiveSection((cur) => (cur === k.key ? null : k.key))}
                aria-pressed={active}
                className={`rounded-lg px-2.5 py-2 text-left transition active:scale-[0.98] ${
                  active ? "bg-forest-tint ring-1 ring-forest/40" : "hover:bg-[#f6f8f6]"
                }`}
              >
                <div className="text-[11px] font-semibold text-black/55">{kpiLabel(k)}</div>
                <div className="mt-0.5 text-lg font-extrabold tabular-nums text-forest-dark md:text-xl">{k.value}</div>
              </button>
            );
          })}
        </section>
      </Card>

      {/* Selected KPI Section Content */}
      {activeKpi && (
        <Card className="p-4 md:p-5">
          <div className="mb-3 flex items-center justify-between gap-2">
            <h2 className="font-bold text-forest-dark">{kpiLabel(activeKpi)}</h2>
            <div className="flex items-center gap-3">
              <Link href={activeKpi.href} className="text-xs font-semibold text-forest hover:underline">
                {isHi ? "पूरा पेज खोलें →" : "Open full page →"}
              </Link>
              <button
                type="button"
                onClick={() => setActiveSection(null)}
                aria-label="Close section details"
                className="rounded-md px-1.5 py-0.5 text-xs font-semibold text-black/45 hover:bg-black/5 hover:text-black"
              >
                ✕
              </button>
            </div>
          </div>

          {activeKpi.key === "projects" && (
            projectSummaries.length === 0 ? (
              <p className="py-4 text-center text-sm text-black/40">No projects in this division yet.</p>
            ) : (
              <div className="divide-y divide-black/5">
                {projectSummaries.slice(0, 8).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-forest-dark">{p.name}</div>
                      <div className="text-xs text-black/45">{p.range}</div>
                    </div>
                    <div className="shrink-0 text-right text-xs tabular-nums">
                      <div className="font-bold text-forest-dark">{fmtL(p.sanctioned)}</div>
                      <div className="text-black/45">{fmtL(p.disbursed)} spent</div>
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {activeKpi.key === "sanctioned" && (
            projectSummaries.length === 0 ? (
              <p className="py-4 text-center text-sm text-black/40">No sanctioned budgets yet.</p>
            ) : (
              <div className="divide-y divide-black/5">
                {[...projectSummaries].sort((a, b) => b.sanctioned - a.sanctioned).slice(0, 8).map((p) => (
                  <div key={p.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-forest-dark">{p.name}</div>
                      <div className="text-xs text-black/45">{p.range}</div>
                    </div>
                    <div className="shrink-0 text-sm font-bold tabular-nums text-forest-dark">{fmtL(p.sanctioned)}</div>
                  </div>
                ))}
              </div>
            )
          )}

          {activeKpi.key === "disbursed" && (
            rangeData.length === 0 ? (
              <p className="py-4 text-center text-sm text-black/40">No disbursements recorded yet.</p>
            ) : (
              <div className="space-y-2.5">
                {rangeData.map((r) => (
                  <div key={r.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{r.label}</span>
                      <span className="font-bold tabular-nums text-forest-dark">{fmtL(r.value)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-forest-tint">
                      <div className="h-full rounded-full bg-forest" style={{ width: `${(r.value / maxRange) * 100}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            )
          )}

          {activeKpi.key === "pending" && (
            pendingVouchers.length === 0 ? (
              <p className="py-4 text-center text-sm text-black/40">No pending vouchers.</p>
            ) : (
              <div className="divide-y divide-black/5">
                {pendingVouchers.map((v) => {
                  const summary = v.payee_name || (v.narrative ? v.narrative.split("\n")[0].slice(0, 56) : "—");
                  return (
                    <div key={v.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <div className="truncate text-sm font-bold tabular-nums text-forest-dark">{v.challan_no}</div>
                        <div className="truncate text-xs text-black/50">{summary}</div>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        <span className="text-sm font-bold tabular-nums text-forest-dark">{fmt(v.total_amount)}</span>
                        <StatusBadge status={v.status} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )
          )}
        </Card>
      )}

      {/* Mobile Interactive Tabbed Analytics Card */}
      {hasCharts && (
        <Card className="p-4 lg:hidden">
          <div className="mb-3">
            <h2 className="text-base font-bold text-forest-dark">{isHi ? "वाउचर विवरण" : "Voucher Breakdown"}</h2>
          </div>

          <div role="tablist" aria-label="Analytics view" className="mb-4 grid grid-cols-2 gap-1 rounded-full bg-forest-tint p-1">
            <button
              type="button"
              role="tab"
              aria-selected={tab === "status"}
              onClick={() => setTab("status")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                tab === "status" ? "bg-white text-forest-dark shadow-sm" : "text-forest-dark/70 hover:bg-white/50"
              }`}
            >
              {isHi ? "वाउचर स्थिति" : "Voucher Status"}
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={tab === "range"}
              onClick={() => setTab("range")}
              className={`rounded-full px-3 py-1.5 text-xs font-semibold transition ${
                tab === "range" ? "bg-white text-forest-dark shadow-sm" : "text-forest-dark/70 hover:bg-white/50"
              }`}
            >
              {isHi ? "परिक्षेत्र अनुसार" : "By Range"}
            </button>
          </div>

          {tab === "status" ? (
            <div className="space-y-3">
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-forest-tint" title={`${clearancePct}% certified or passed`}>
                <div className="h-full rounded-full bg-forest transition-all" style={{ width: `${clearancePct}%` }} />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Link href="/finance/vouchers?status=pending" className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-amber-900">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />Pending
                  </span>
                  <span className="font-bold tabular-nums text-forest-dark">{statusCounts.pending}</span>
                </Link>
                <Link href="/finance/vouchers?status=raised" className="flex items-center justify-between rounded-lg bg-amber-50 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-amber-900">
                    <span className="h-2 w-2 rounded-full bg-amber-500" />Raised
                  </span>
                  <span className="font-bold tabular-nums text-forest-dark">{statusCounts.raised}</span>
                </Link>
                <Link href="/finance/vouchers?status=certified" className="flex items-center justify-between rounded-lg bg-blue-50 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-blue-900">
                    <span className="h-2 w-2 rounded-full bg-blue-600" />Certified
                  </span>
                  <span className="font-bold tabular-nums text-forest-dark">{statusCounts.certified}</span>
                </Link>
                <Link href="/finance/vouchers?status=passed" className="flex items-center justify-between rounded-lg bg-green-50 px-3 py-2 text-xs">
                  <span className="flex items-center gap-1.5 font-medium text-green-900">
                    <span className="h-2 w-2 rounded-full bg-green-600" />Passed
                  </span>
                  <span className="font-bold tabular-nums text-forest-dark">{statusCounts.passed}</span>
                </Link>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              {rangeData.length === 0 ? (
                <p className="py-4 text-center text-xs text-black/40">No range disbursements yet.</p>
              ) : (
                rangeData.map((r) => (
                  <div key={r.label} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-foreground">{r.label}</span>
                      <span className="font-semibold tabular-nums text-forest-dark">{fmtL(r.value)}</span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-forest-tint">
                      <div className="h-full rounded-full bg-forest" style={{ width: `${(r.value / maxRange) * 100}%` }} />
                    </div>
                  </div>
                ))
              )}
            </div>
          )}
        </Card>
      )}

      {/* Desktop 3-Column Analytics Grid */}
      {hasCharts && (
        <div className="hidden gap-4 lg:grid lg:grid-cols-3">
          <ChartCard title="Voucher status">
            <HBarChart data={statusData} />
          </ChartCard>
          <ChartCard title="Disbursement by range">
            <HBarChart data={rangeData} valueFmt={fmtL} />
          </ChartCard>
          <ChartCard title="Monthly disbursement">
            <LineChart data={trendData} valueFmt={fmtL} />
          </ChartCard>
        </div>
      )}

      {/* Recent Vouchers */}
      <Card className="p-4 md:p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-bold text-forest-dark">{isHi ? "हाल के वाउचर" : "Recent vouchers"}</h2>
          <Link href="/finance/vouchers" className="text-sm font-semibold text-forest hover:underline">
            {isHi ? "सभी देखें →" : "View all →"}
          </Link>
        </div>

        {recent.length === 0 ? (
          <p className="py-6 text-center text-sm text-black/40">
            No vouchers yet. Raised IX-59 vouchers appear here.
          </p>
        ) : (
          <div className="divide-y divide-black/5">
            {recent.map((v) => {
              const summary = v.payee_name || (v.narrative ? v.narrative.split("\n")[0].slice(0, 56) : "—");
              return (
                <Link
                  key={v.id}
                  href={`/finance/vouchers?status=${v.status}`}
                  className="-mx-2 flex items-center justify-between gap-3 rounded-lg px-2 py-2.5 transition hover:bg-[#f6f8f6]"
                >
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold tabular-nums text-forest-dark">{v.challan_no}</div>
                    <div className="truncate text-xs text-black/50">{summary}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2.5">
                    <div className="text-right">
                      <div className="text-sm font-extrabold tabular-nums text-forest-dark">{fmt(v.total_amount)}</div>
                      <div className="text-[11px] tabular-nums text-black/40">
                        {new Date(v.created_at).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                      </div>
                    </div>
                    <StatusBadge status={v.status} />
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </Card>

      {/* Fixed bottom-right floating '+' action menu */}
      {canWrite && (
        <>
          {fabOpen && (
            <div
              className="fixed inset-0 z-[55] bg-black/15 backdrop-blur-[1px]"
              onClick={() => setFabOpen(false)}
              aria-hidden
            />
          )}
          <div className="no-print fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2.5">
            {fabOpen && (
              <div className="flex flex-col items-end gap-2">
                <Link
                  href="/finance/vouchers?new=1"
                  onClick={() => setFabOpen(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <PlusCircle className="h-4 w-4 text-forest" />
                  {isHi ? "नया वाउचर" : "New Voucher"}
                </Link>
                <Link
                  href="/finance/projects?new=1"
                  onClick={() => setFabOpen(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <FolderPlus className="h-4 w-4 text-forest" />
                  {isHi ? "नई परियोजना" : "New Project"}
                </Link>
                <Link
                  href="/finance/upload"
                  onClick={() => setFabOpen(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <Upload className="h-4 w-4 text-forest" />
                  {isHi ? "PDF अपलोड करें" : "Upload PDF"}
                </Link>
              </div>
            )}
            <button
              type="button"
              onClick={() => setFabOpen((o) => !o)}
              aria-label={fabOpen ? "Close quick actions" : "Open quick actions"}
              aria-expanded={fabOpen}
              className="grid h-14 w-14 place-items-center rounded-full bg-forest text-white shadow-xl ring-2 ring-white transition hover:bg-forest-dark active:scale-95"
            >
              <Plus className={`h-6 w-6 transition-transform duration-200 ${fabOpen ? "rotate-45" : ""}`} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
