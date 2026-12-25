"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ChevronDown, Printer, Tag } from "lucide-react";
import { Button, Card, Select } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { APO_TABLES, apoTableLabel } from "@/lib/apo";
import { setProjectApoTable } from "@/app/(app)/finance/reports/actions";

export interface ApoProjectRow {
  id: string;
  name: string;
  amountLakh: number;
  physical: string;
  apo_table_no: number | null;
}

const lakh = (n: number) =>
  n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ApoReportClient({
  projects,
  year,
  divisionLabel,
  canEdit,
}: {
  projects: ApoProjectRow[];
  year: string;
  divisionLabel: string;
  canEdit: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);
  const [onlyActive, setOnlyActive] = useState(false);
  const [openTables, setOpenTables] = useState<Record<string, boolean>>({});

  const byTable = useMemo(() => {
    const m = new Map<number, ApoProjectRow[]>();
    for (const p of projects) {
      if (!p.apo_table_no) continue;
      const a = m.get(p.apo_table_no) ?? [];
      a.push(p);
      m.set(p.apo_table_no, a);
    }
    return m;
  }, [projects]);

  const untagged = projects.filter((p) => !p.apo_table_no);
  const grandTotal = projects.reduce((s, p) => s + (p.apo_table_no ? p.amountLakh : 0), 0);
  const activeTableCount = byTable.size;

  async function assign(id: string, val: string) {
    setBusyId(id);
    const res = await setProjectApoTable(id, val ? parseInt(val, 10) : null);
    setBusyId(null);
    if (!res.ok) {
      toast.error(res.error || "Failed");
      return;
    }
    toast.success("Updated");
    router.refresh();
  }

  function toggleTable(key: string) {
    setOpenTables((prev) => ({ ...prev, [key]: !prev[key] }));
  }

  const visibleTables = onlyActive
    ? APO_TABLES.filter((t) => (byTable.get(t.no)?.length ?? 0) > 0)
    : APO_TABLES;

  return (
    <div className="mx-auto w-full max-w-6xl p-4 md:p-6">
      {/* Top Bar */}
      <header className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <Link
            href="/finance/reports"
            className="rounded-lg bg-white px-2.5 py-1.5 text-xs font-semibold text-forest-dark ring-1 ring-black/10 hover:bg-forest-tint"
          >
            ← Reports
          </Link>
          <h1 className="text-lg font-extrabold text-forest-dark md:text-2xl">APO {year}</h1>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <Button
              size="sm"
              variant="outline"
              onClick={() => setShowEditor((s) => !s)}
              className="inline-flex items-center gap-1.5"
            >
              <Tag className="h-3.5 w-3.5" />
              {showEditor ? "Hide tagging" : `Tag${untagged.length ? ` (${untagged.length})` : ""}`}
            </Button>
          )}
          <Button size="sm" onClick={() => window.print()} className="inline-flex items-center gap-1.5">
            <Printer className="h-3.5 w-3.5" />
            Print / PDF
          </Button>
        </div>
      </header>

      {/* Tagging Editor */}
      {canEdit && showEditor && (
        <Card className="no-print mb-4 p-4">
          <div className="mb-2.5 text-sm font-bold text-forest-dark">Assign each project to a CAMPA table</div>
          <div className="max-h-80 space-y-2 overflow-auto">
            {projects.length === 0 && <div className="text-sm text-black/40">No projects in this division.</div>}
            {projects.map((p) => (
              <div key={p.id} className="flex flex-col gap-1.5 rounded-lg border border-black/5 p-2.5 sm:flex-row sm:items-center sm:gap-2">
                <div className="flex min-w-0 flex-1 items-center justify-between gap-2">
                  <span className="truncate text-sm font-medium">{p.name}</span>
                  <span className="shrink-0 text-xs font-semibold tabular-nums text-black/45">₹{lakh(p.amountLakh)} L</span>
                </div>
                <Select
                  value={p.apo_table_no ? String(p.apo_table_no) : ""}
                  disabled={busyId === p.id}
                  onChange={(e) => assign(p.id, e.target.value)}
                  className="w-full sm:w-72 sm:shrink-0"
                >
                  <option value="">— untagged —</option>
                  {APO_TABLES.map((t) => (
                    <option key={t.no} value={t.no}>{apoTableLabel(t)}</option>
                  ))}
                </Select>
              </div>
            ))}
          </div>
        </Card>
      )}

      {/* Mobile-Friendly Card View */}
      <div className="space-y-3 md:hidden print:hidden">
        {/* Summary Strip */}
        <Card className="p-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <div className="text-[11px] font-semibold text-black/50">Grand Total</div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-forest-dark">₹{lakh(grandTotal)} L</div>
            </div>
            <div>
              <div className="text-[11px] font-semibold text-black/50">Active Tables</div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-forest-dark">
                {activeTableCount} / {APO_TABLES.length}
              </div>
            </div>
          </div>
        </Card>

        {/* Filter Toggle */}
        <div className="flex items-center justify-between px-0.5">
          <span className="text-xs font-semibold text-black/50">
            {visibleTables.length} CAMPA tables
          </span>
          <button
            type="button"
            onClick={() => setOnlyActive((v) => !v)}
            className={`rounded-full px-3 py-1 text-xs font-semibold transition ${
              onlyActive ? "bg-forest text-white" : "bg-white text-black/60 ring-1 ring-black/10"
            }`}
          >
            {onlyActive ? "Showing active only" : "Active tables only"}
          </button>
        </div>

        {/* Table Cards */}
        {visibleTables.length === 0 ? (
          <Card className="p-8 text-center text-sm text-black/45">No tagged projects yet.</Card>
        ) : (
          visibleTables.map((t) => {
            const rows = byTable.get(t.no) ?? [];
            const subtotal = rows.reduce((s, r) => s + r.amountLakh, 0);
            const key = `t-${t.no}`;
            const isOpen = !!openTables[key];
            const hasRows = rows.length > 0;
            return (
              <Card key={t.no} className={`overflow-hidden ${hasRows ? "" : "opacity-75"}`}>
                <button
                  type="button"
                  onClick={() => toggleTable(key)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center justify-between gap-3 p-3.5 text-left transition active:bg-[#f6f8f6]"
                >
                  <div className="min-w-0 flex-1">
                    <span className="inline-block rounded-md bg-forest-tint px-2 py-0.5 text-[11px] font-bold text-forest-dark">
                      Table {String(t.no).padStart(2, "0")}
                    </span>
                    <div className="mt-1 text-sm font-bold leading-snug text-forest-dark">{t.head}</div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    <span className={`text-sm font-extrabold tabular-nums ${hasRows ? "text-forest-dark" : "text-black/35"}`}>
                      ₹{lakh(subtotal)} L
                    </span>
                    <ChevronDown className={`h-4 w-4 text-black/40 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                  </div>
                </button>

                {isOpen && (
                  <div className="border-t border-black/5 bg-[#f6f8f6]/60 px-3.5 py-2.5">
                    {rows.length === 0 ? (
                      <div className="py-2 text-xs italic text-black/40">No tagged projects</div>
                    ) : (
                      <div className="divide-y divide-black/5">
                        {rows.map((r) => (
                          <div key={r.id} className="flex items-center justify-between gap-3 py-2">
                            <div className="min-w-0 text-xs font-semibold text-forest-dark">{r.name}</div>
                            <div className="shrink-0 text-xs font-bold tabular-nums text-forest-dark">
                              ₹{lakh(r.amountLakh)} L
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </Card>
            );
          })
        )}

        {/* Untagged mobile card */}
        {untagged.length > 0 && (
          <Card className="overflow-hidden border-amber-200 bg-amber-50/30">
            <button
              type="button"
              onClick={() => toggleTable("untagged")}
              aria-expanded={!!openTables["untagged"]}
              className="flex w-full items-center justify-between gap-3 p-3.5 text-left"
            >
              <div className="text-xs font-bold text-amber-800">Unclassified Projects</div>
              <div className="flex items-center gap-1.5">
                <span className="text-sm font-extrabold tabular-nums text-amber-900">
                  ₹{lakh(untagged.reduce((s, r) => s + r.amountLakh, 0))} L
                </span>
                <ChevronDown className={`h-4 w-4 text-amber-800 transition-transform ${openTables["untagged"] ? "rotate-180" : ""}`} />
              </div>
            </button>
            {openTables["untagged"] && (
              <div className="divide-y divide-amber-200/50 border-t border-amber-200/60 px-3.5 py-2">
                {untagged.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-3 py-2">
                    <div className="min-w-0 text-xs font-semibold text-forest-dark">{r.name}</div>
                    <div className="shrink-0 text-xs font-bold tabular-nums text-forest-dark">
                      ₹{lakh(r.amountLakh)} L
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}
      </div>

      {/* Desktop & Official Print Sheet */}
      <div className="print-sheet mx-auto hidden max-w-[1000px] overflow-x-auto bg-white p-4 md:block print:block print:p-0">
        <div className="mb-3 text-center print:mb-2">
          <div className="text-lg font-bold">APO {year} (ABSTRACT)</div>
          <div className="text-sm text-black/60">{divisionLabel}</div>
        </div>
        <table className="w-full border-collapse text-[12px]">
          <thead>
            <tr className="bg-black/5">
              {["Sr.", "Table", "Head", "CAMPA Rule", "Works Name", "Physical", "Proposed Amount (₹ lakh)"].map((h) => (
                <th key={h} className="border border-black/40 px-2 py-1 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {APO_TABLES.map((t) => {
              const rows = byTable.get(t.no) ?? [];
              const subtotal = rows.reduce((s, r) => s + r.amountLakh, 0);
              return (
                <ApoTableBlock key={t.no} tableNo={t.no} head={t.head} rule={t.rule} note={t.note} rows={rows} subtotal={subtotal} />
              );
            })}
            {untagged.length > 0 && (
              <ApoTableBlock
                tableNo={null}
                head="Unclassified (not tagged to a CAMPA table)"
                rule="—"
                rows={untagged}
                subtotal={untagged.reduce((s, r) => s + r.amountLakh, 0)}
              />
            )}
            <tr className="bg-forest-tint font-extrabold">
              <td className="border border-black/40 px-2 py-1.5 text-right" colSpan={6}>Grand Total — APO {year}</td>
              <td className="border border-black/40 px-2 py-1.5 text-right">₹{lakh(grandTotal)}</td>
            </tr>
          </tbody>
        </table>
        <div className="mt-8 text-right text-[12px] print:mt-12">
          <div className="inline-block border-t border-black/50 px-6 pt-1 text-center">Chief Executive Officer<br />CAMPA</div>
        </div>
      </div>
    </div>
  );
}

function ApoTableBlock({
  tableNo,
  head,
  rule,
  note,
  rows,
  subtotal,
}: {
  tableNo: number | null;
  head: string;
  rule: string;
  note?: string;
  rows: ApoProjectRow[];
  subtotal: number;
}) {
  const label = tableNo ? `Table-${String(tableNo).padStart(2, "0")}` : "—";
  return (
    <>
      {note && (
        <tr className="bg-black/[0.03]">
          <td className="border border-black/40 px-2 py-0.5 text-[11px] italic text-black/60" colSpan={7}>{note}</td>
        </tr>
      )}
      {rows.length === 0 ? (
        <tr className="text-black/40">
          <td className="border border-black/40 px-2 py-1 text-center">{tableNo ?? ""}</td>
          <td className="border border-black/40 px-2 py-1">{label}</td>
          <td className="border border-black/40 px-2 py-1">{head}</td>
          <td className="border border-black/40 px-2 py-1">{rule}</td>
          <td className="border border-black/40 px-2 py-1 italic" colSpan={3}>— no tagged projects —</td>
        </tr>
      ) : (
        rows.map((r, i) => (
          <tr key={r.id}>
            {i === 0 && <td className="border border-black/40 px-2 py-1 align-top" rowSpan={rows.length + 1}>{tableNo ?? ""}</td>}
            {i === 0 && <td className="border border-black/40 px-2 py-1 align-top font-semibold" rowSpan={rows.length + 1}>{label}</td>}
            {i === 0 && <td className="border border-black/40 px-2 py-1 align-top font-semibold" rowSpan={rows.length + 1}>{head}</td>}
            {i === 0 && <td className="border border-black/40 px-2 py-1 align-top" rowSpan={rows.length + 1}>{rule}</td>}
            <td className="border border-black/40 px-2 py-1">{r.name}</td>
            <td className="border border-black/40 px-2 py-1">{r.physical || "—"}</td>
            <td className="border border-black/40 px-2 py-1 text-right">₹{lakh(r.amountLakh)}</td>
          </tr>
        ))
      )}
      {rows.length > 0 && (
        <tr className="bg-black/[0.04] font-bold">
          <td className="border border-black/40 px-2 py-1 text-right" colSpan={2}>Total</td>
          <td className="border border-black/40 px-2 py-1 text-right">₹{lakh(subtotal)}</td>
        </tr>
      )}
    </>
  );
}
