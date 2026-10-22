"use client";

import { useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Modal, Field, Input } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { APO_F7_ROWS } from "@/lib/apoForm7";
import { saveF7Entry, setF7Month, importF7Excel, type F7EntryPatch } from "@/app/(app)/finance/reports/actions";

export interface F7Entry {
  row_key: string;
  fca_project: string | null; type_works: string | null; sites: string | null; sanction_order: string | null;
  physical: string | null; financial_lakh: number | null; exp_upto: number | null; exp_current: number | null;
  progress: string | null;
}

const COLS = 14; // Head No .. Progress
const lakh = (n: number) => (n ? n.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) : "");
const rup = (n: number) => (n ? n.toLocaleString("en-IN", { maximumFractionDigits: 0 }) : "");

export function Form7Client({
  entries, year, month, divisionLabel, canEdit,
}: { entries: F7Entry[]; year: string; month: string | null; divisionLabel: string; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [monthVal, setMonthVal] = useState(month ?? "");
  const [busy, setBusy] = useState(false);

  const byKey = useMemo(() => new Map(entries.map((e) => [e.row_key, e])), [entries]);
  const sum = (keys: string[]) => {
    let fin = 0, up = 0, cur = 0;
    for (const k of keys) {
      const e = byKey.get(k);
      if (!e) continue;
      fin += Number(e.financial_lakh) || 0;
      up += Number(e.exp_upto) || 0;
      cur += Number(e.exp_current) || 0;
    }
    return { fin, up, cur, tot: up + cur };
  };

  async function saveMonth() {
    setBusy(true);
    const res = await setF7Month(year, monthVal || null);
    setBusy(false);
    if (!res.ok) { toast.error(res.error || "Failed"); return; }
    toast.success("Month saved");
  }

  async function onUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setBusy(true);
    const fd = new FormData();
    fd.set("file", file);
    fd.set("year", year);
    const res = await importF7Excel(fd);
    setBusy(false);
    if (fileRef.current) fileRef.current.value = "";
    if (!res.ok) { toast.error(res.error || "Import failed"); return; }
    toast.success(`Imported ${res.data} rows from Excel`);
    router.refresh();
  }

  return (
    <div className="p-6">
      <header className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">APO {year} — Form VII</h1>
          <p className="text-sm text-black/50">{divisionLabel} · monthly progress (New Form - VII)</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {canEdit && (
            <div className="flex items-center gap-1">
              <Input value={monthVal} onChange={(e) => setMonthVal(e.target.value)} placeholder="Month" className="max-w-[140px]" />
              <Button variant="outline" size="sm" disabled={busy} onClick={saveMonth}>Save</Button>
            </div>
          )}
          {canEdit && (
            <>
              <input ref={fileRef} type="file" accept=".xlsx,.xls" className="hidden" onChange={onUpload} />
              <Button variant="outline" disabled={busy} onClick={() => fileRef.current?.click()}>⬆ Upload Excel</Button>
            </>
          )}
          <Button onClick={() => window.print()}>🖨 Print / PDF</Button>
        </div>
      </header>

      {canEdit && (
        <Card className="no-print mb-4 p-3 text-xs text-black/55">
          Fill the Form-VII Excel offline (same template) and <b>Upload Excel</b> to bulk-load every row — or click ✎ on any row to edit it here.
          Sub Total / Table / Grand totals are computed automatically.
        </Card>
      )}

      <div className="print-sheet overflow-x-auto bg-white">
        <div className="mb-2 text-center">
          <div className="text-base font-bold">STATE CAMPA · APO {year} · NEW FORM - VII</div>
          <div className="text-sm text-black/60">{divisionLabel}{monthVal ? ` · Month: ${monthVal}` : ""}</div>
        </div>
        <table className="w-full min-w-[1500px] border-collapse text-[11px]">
          <thead>
            <tr className="bg-black/5">
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Head No.</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Head</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Sub Head</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Name of Works</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>FCA Project</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Type of Works</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Sites</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Sanction Order / Date</th>
              <th className="border border-black/40 px-1 py-1 text-center" colSpan={2}>Sanctioned (APO {year})</th>
              <th className="border border-black/40 px-1 py-1 text-center" colSpan={3}>Expenditure (₹)</th>
              <th className="border border-black/40 px-1 py-1" rowSpan={2}>Progress</th>
              {canEdit && <th className="no-print border border-black/40 px-1 py-1" rowSpan={2}></th>}
            </tr>
            <tr className="bg-black/5 text-[10px]">
              <th className="border border-black/40 px-1 py-1">Physical</th>
              <th className="border border-black/40 px-1 py-1">Financial (lakh)</th>
              <th className="border border-black/40 px-1 py-1">Upto last month</th>
              <th className="border border-black/40 px-1 py-1">Current month</th>
              <th className="border border-black/40 px-1 py-1">Total</th>
            </tr>
          </thead>
          <tbody>
            {APO_F7_ROWS.map((row, i) => {
              if (row.kind === "table") return (
                <tr key={i} className="bg-forest/15 font-bold text-forest-dark">
                  <td className="border border-black/40 px-2 py-1" colSpan={canEdit ? COLS + 1 : COLS}>{row.title}</td>
                </tr>
              );
              if (row.kind === "headGroup") return (
                <tr key={i} className="bg-black/[0.04] font-semibold">
                  <td className="border border-black/40 px-2 py-1" colSpan={canEdit ? COLS + 1 : COLS}>{row.code} {row.name}</td>
                </tr>
              );
              if (row.kind === "total") {
                const t = sum(row.sumKeys);
                return (
                  <tr key={i} className={row.strong ? "bg-forest-tint font-extrabold" : "bg-black/[0.03] font-bold"}>
                    <td className="border border-black/40 px-2 py-1 text-right" colSpan={9}>{row.label}</td>
                    <td className="border border-black/40 px-1 py-1 text-right">{lakh(t.fin)}</td>
                    <td className="border border-black/40 px-1 py-1 text-right">{rup(t.up)}</td>
                    <td className="border border-black/40 px-1 py-1 text-right">{rup(t.cur)}</td>
                    <td className="border border-black/40 px-1 py-1 text-right">{rup(t.tot)}</td>
                    <td className="border border-black/40 px-1 py-1"></td>
                    {canEdit && <td className="no-print border border-black/40"></td>}
                  </tr>
                );
              }
              // work row
              const e = byKey.get(row.key);
              const tot = (Number(e?.exp_upto) || 0) + (Number(e?.exp_current) || 0);
              return (
                <tr key={i}>
                  <td className="border border-black/40 px-1 py-1 whitespace-nowrap">{row.headNo}</td>
                  <td className="border border-black/40 px-1 py-1">{row.head}</td>
                  <td className="border border-black/40 px-1 py-1 text-center">{row.subHeadNo}</td>
                  <td className="border border-black/40 px-1 py-1">{row.name}</td>
                  <td className="border border-black/40 px-1 py-1">{e?.fca_project ?? ""}</td>
                  <td className="border border-black/40 px-1 py-1">{e?.type_works ?? ""}</td>
                  <td className="border border-black/40 px-1 py-1">{e?.sites ?? ""}</td>
                  <td className="border border-black/40 px-1 py-1">{e?.sanction_order ?? ""}</td>
                  <td className="border border-black/40 px-1 py-1 text-right">{e?.physical ?? ""}</td>
                  <td className="border border-black/40 px-1 py-1 text-right">{lakh(Number(e?.financial_lakh) || 0)}</td>
                  <td className="border border-black/40 px-1 py-1 text-right">{rup(Number(e?.exp_upto) || 0)}</td>
                  <td className="border border-black/40 px-1 py-1 text-right">{rup(Number(e?.exp_current) || 0)}</td>
                  <td className="border border-black/40 px-1 py-1 text-right">{rup(tot)}</td>
                  <td className="border border-black/40 px-1 py-1">{e?.progress ?? ""}</td>
                  {canEdit && (
                    <td className="no-print border border-black/40 px-1 py-1 text-center">
                      <button className="text-forest hover:underline" onClick={() => setEditing(row.key)}>✎</button>
                    </td>
                  )}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {editing && (
        <F7EditModal year={year} row={APO_F7_ROWS.find((r) => r.kind === "work" && r.key === editing) as any}
          entry={byKey.get(editing) ?? null} onClose={() => setEditing(null)}
          onSaved={() => { setEditing(null); router.refresh(); }} />
      )}
    </div>
  );
}

function F7EditModal({ year, row, entry, onClose, onSaved }: {
  year: string; row: { key: string; name: string }; entry: F7Entry | null; onClose: () => void; onSaved: () => void;
}) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<F7EntryPatch>({
    fca_project: entry?.fca_project ?? null, type_works: entry?.type_works ?? null, sites: entry?.sites ?? null,
    sanction_order: entry?.sanction_order ?? null, physical: entry?.physical ?? null,
    financial_lakh: entry?.financial_lakh ?? null, exp_upto: entry?.exp_upto ?? null, exp_current: entry?.exp_current ?? null,
    progress: entry?.progress ?? null,
  });
  const set = (patch: Partial<F7EntryPatch>) => setF((p) => ({ ...p, ...patch }));
  const numOf = (v: string) => { const n = parseFloat(v.replace(/,/g, "")); return Number.isFinite(n) ? n : null; };

  async function save() {
    setBusy(true);
    const res = await saveF7Entry(year, row.key, f);
    setBusy(false);
    if (!res.ok) { toast.error(res.error || "Failed"); return; }
    toast.success("Row saved");
    onSaved();
  }

  return (
    <Modal open onClose={onClose} title={row?.name?.slice(0, 80) || "Edit row"} wide>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Field label="FCA Project"><Input value={f.fca_project ?? ""} onChange={(e) => set({ fca_project: e.target.value || null })} /></Field>
          <Field label="Type of works"><Input value={f.type_works ?? ""} onChange={(e) => set({ type_works: e.target.value || null })} /></Field>
          <Field label="Sites"><Input value={f.sites ?? ""} onChange={(e) => set({ sites: e.target.value || null })} /></Field>
          <Field label="Sanction Order / Date"><Input value={f.sanction_order ?? ""} onChange={(e) => set({ sanction_order: e.target.value || null })} /></Field>
          <Field label="Physical"><Input value={f.physical ?? ""} onChange={(e) => set({ physical: e.target.value || null })} /></Field>
          <Field label="Financial (lakh)"><Input type="number" value={f.financial_lakh ?? ""} onChange={(e) => set({ financial_lakh: numOf(e.target.value) })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          <Field label="Exp. upto last month (₹)"><Input type="number" value={f.exp_upto ?? ""} onChange={(e) => set({ exp_upto: numOf(e.target.value) })} /></Field>
          <Field label="Exp. current month (₹)"><Input type="number" value={f.exp_current ?? ""} onChange={(e) => set({ exp_current: numOf(e.target.value) })} /></Field>
          <Field label="Progress"><Input value={f.progress ?? ""} onChange={(e) => set({ progress: e.target.value || null })} placeholder="प्रारंभ / अप्रारंभ / प्रगतिरत…" /></Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? "Saving…" : "Save row"}</Button>
        </div>
      </div>
    </Modal>
  );
}
