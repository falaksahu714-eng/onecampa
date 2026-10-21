"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Select } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { PrintButton } from "@/components/PrintButton";
import { APO_TABLES, APO_TABLE_BY_NO, apoTableLabel } from "@/lib/apo";
import { setProjectApoTable } from "@/app/(app)/finance/reports/actions";

export interface ApoProjectRow {
  id: string; name: string; amountLakh: number; physical: string; apo_table_no: number | null;
}

const lakh = (n: number) => n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export function ApoReportClient({
  projects, year, divisionLabel, canEdit,
}: { projects: ApoProjectRow[]; year: string; divisionLabel: string; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [showEditor, setShowEditor] = useState(false);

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

  async function assign(id: string, val: string) {
    setBusyId(id);
    const res = await setProjectApoTable(id, val ? parseInt(val, 10) : null);
    setBusyId(null);
    if (!res.ok) { toast.error(res.error || "Failed"); return; }
    toast.success("Updated");
    router.refresh();
  }

  return (
    <div className="p-6">
      <header className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">APO {year} — Abstract</h1>
          <p className="text-sm text-black/50">{divisionLabel} · projects rolled up by CAMPA table</p>
        </div>
        <div className="flex gap-2">
          {canEdit && (
            <Button variant="outline" onClick={() => setShowEditor((s) => !s)}>
              {showEditor ? "Hide tagging" : `🏷️ Tag projects${untagged.length ? ` (${untagged.length} untagged)` : ""}`}
            </Button>
          )}
          <Button onClick={() => window.print()}>🖨 Print / PDF</Button>
        </div>
      </header>

      {canEdit && showEditor && (
        <Card className="no-print mb-5 p-4">
          <div className="mb-2 text-sm font-bold text-forest-dark">Assign each project to a CAMPA table</div>
          <div className="max-h-80 space-y-1 overflow-auto">
            {projects.length === 0 && <div className="text-sm text-black/40">No projects in this division.</div>}
            {projects.map((p) => (
              <div key={p.id} className="flex items-center gap-2 rounded-lg border border-black/5 px-2 py-1.5">
                <span className="flex-1 truncate text-sm">{p.name}</span>
                <span className="w-24 shrink-0 text-right text-xs text-black/40">₹{lakh(p.amountLakh)} L</span>
                <Select value={p.apo_table_no ? String(p.apo_table_no) : ""} disabled={busyId === p.id}
                  onChange={(e) => assign(p.id, e.target.value)} className="w-80 shrink-0">
                  <option value="">— untagged —</option>
                  {APO_TABLES.map((t) => <option key={t.no} value={t.no}>{apoTableLabel(t)}</option>)}
                </Select>
              </div>
            ))}
          </div>
        </Card>
      )}

      <div className="print-sheet mx-auto max-w-[1000px] overflow-x-auto bg-white">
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
              <ApoTableBlock tableNo={null} head="Unclassified (not tagged to a CAMPA table)" rule="—" rows={untagged}
                subtotal={untagged.reduce((s, r) => s + r.amountLakh, 0)} />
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
  tableNo, head, rule, note, rows, subtotal,
}: { tableNo: number | null; head: string; rule: string; note?: string; rows: ApoProjectRow[]; subtotal: number }) {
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
