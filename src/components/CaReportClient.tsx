"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Modal, Field, Input } from "@/components/ui";
import { useToast, useConfirm } from "@/components/feedback";
import { saveCaRow, deleteCaRow, type CaRowInput } from "@/app/(app)/finance/reports/actions";

export interface CaRow {
  id: string;
  sno: number | null; vidhan_sabha: string | null; division_name: string | null; range_name: string | null;
  pc_proposal: string | null; area_ha: number | null; loc_kml: string | null;
  prev_financial_lakh: number | null; prev_physical_ha: number | null;
  exec_loc: string | null; exec_physical_ha: number | null; exec_financial_lakh: number | null;
  prop_loc: string | null; prop_physical_ha: number | null; prop_financial_lakh: number | null;
  remaining_physical_ha: number | null; remaining_financial_lakh: number | null;
  interest_amount_lakh: number | null; sort_order: number | null;
}

const n2 = (v: number | null) => (v == null ? "" : Number(v).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 }));
const sum = (rows: CaRow[], k: keyof CaRow) => rows.reduce((s, r) => s + (Number(r[k]) || 0), 0);

export function CaReportClient({ rows, divisionLabel, canEdit }: { rows: CaRow[]; divisionLabel: string; canEdit: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<CaRow | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [busy, setBusy] = useState(false);

  function openNew() { setEditing(null); setShowForm(true); }
  function openEdit(r: CaRow) { setEditing(r); setShowForm(true); }

  async function remove(r: CaRow) {
    if (!(await confirm({ title: "Delete row?", body: `Remove S.No ${r.sno ?? ""} (${r.pc_proposal ?? "—"})?`, confirmText: "Delete" }))) return;
    setBusy(true);
    const res = await deleteCaRow(r.id);
    setBusy(false);
    if (!res.ok) { toast.error(res.error || "Failed"); return; }
    toast.success("Row deleted"); router.refresh();
  }

  return (
    <div className="p-6">
      <header className="no-print mb-4 flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Compensatory Afforestation (CA)</h1>
          <p className="text-sm text-black/50">{divisionLabel} · land-diversion CA status</p>
        </div>
        <div className="flex gap-2">
          {canEdit && <Button variant="outline" onClick={openNew}>＋ Add row</Button>}
          <Button onClick={() => window.print()}>🖨 Print / PDF</Button>
        </div>
      </header>

      <div className="print-sheet overflow-x-auto bg-white">
        <div className="mb-3 text-center">
          <div className="text-lg font-bold">Compensatory Afforestation — Status Report</div>
          <div className="text-sm text-black/60">{divisionLabel}</div>
        </div>
        <table className="w-full min-w-[1200px] border-collapse text-[11px]">
          <thead>
            <tr className="bg-black/5">
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>S.No</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>Vidhan Sabha</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>Division</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>Range</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>PC Proposal (Name / Details)</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>Area (Ha)</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>Location (KML)</th>
              <th className="border border-black/40 px-1.5 py-1 text-center" colSpan={2}>CA till previous years</th>
              <th className="border border-black/40 px-1.5 py-1 text-center" colSpan={3}>CA Executed</th>
              <th className="border border-black/40 px-1.5 py-1 text-center" colSpan={3}>CA Proposed (current FY)</th>
              <th className="border border-black/40 px-1.5 py-1 text-center" colSpan={2}>Remaining CA</th>
              <th className="border border-black/40 px-1.5 py-1" rowSpan={2}>Interest Amt (lakh)</th>
              {canEdit && <th className="no-print border border-black/40 px-1.5 py-1" rowSpan={2}></th>}
            </tr>
            <tr className="bg-black/5 text-[10px]">
              <th className="border border-black/40 px-1.5 py-1">Financial (lakh)</th>
              <th className="border border-black/40 px-1.5 py-1">Physical (Ha)</th>
              <th className="border border-black/40 px-1.5 py-1">Location</th>
              <th className="border border-black/40 px-1.5 py-1">Physical (Ha)</th>
              <th className="border border-black/40 px-1.5 py-1">Financial (lakh)</th>
              <th className="border border-black/40 px-1.5 py-1">Location</th>
              <th className="border border-black/40 px-1.5 py-1">Physical (Ha)</th>
              <th className="border border-black/40 px-1.5 py-1">Financial (lakh)</th>
              <th className="border border-black/40 px-1.5 py-1">Physical (Ha)</th>
              <th className="border border-black/40 px-1.5 py-1">Financial (lakh)</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr><td className="border border-black/40 px-2 py-6 text-center text-black/40" colSpan={canEdit ? 18 : 17}>No rows yet.</td></tr>
            ) : rows.map((r) => (
              <tr key={r.id}>
                <td className="border border-black/40 px-1.5 py-1 text-center">{r.sno ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.vidhan_sabha ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.division_name ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.range_name ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.pc_proposal ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.area_ha)}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.loc_kml ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.prev_financial_lakh)}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.prev_physical_ha)}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.exec_loc ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.exec_physical_ha)}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.exec_financial_lakh)}</td>
                <td className="border border-black/40 px-1.5 py-1">{r.prop_loc ?? ""}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.prop_physical_ha)}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.prop_financial_lakh)}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.remaining_physical_ha)}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.remaining_financial_lakh)}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(r.interest_amount_lakh)}</td>
                {canEdit && (
                  <td className="no-print border border-black/40 px-1.5 py-1 whitespace-nowrap">
                    <button className="text-forest hover:underline" onClick={() => openEdit(r)}>✎</button>
                    <button className="ml-2 text-red-500 hover:underline" disabled={busy} onClick={() => remove(r)}>✕</button>
                  </td>
                )}
              </tr>
            ))}
            {rows.length > 0 && (
              <tr className="bg-forest-tint font-bold">
                <td className="border border-black/40 px-1.5 py-1 text-right" colSpan={5}>Total</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "area_ha"))}</td>
                <td className="border border-black/40 px-1.5 py-1"></td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "prev_financial_lakh"))}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "prev_physical_ha"))}</td>
                <td className="border border-black/40 px-1.5 py-1"></td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "exec_physical_ha"))}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "exec_financial_lakh"))}</td>
                <td className="border border-black/40 px-1.5 py-1"></td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "prop_physical_ha"))}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "prop_financial_lakh"))}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "remaining_physical_ha"))}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "remaining_financial_lakh"))}</td>
                <td className="border border-black/40 px-1.5 py-1 text-right">{n2(sum(rows, "interest_amount_lakh"))}</td>
                {canEdit && <td className="no-print border border-black/40"></td>}
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {showForm && <CaRowForm initial={editing} nextSno={(rows.at(-1)?.sno ?? rows.length) + 1} onClose={() => setShowForm(false)}
        onSaved={() => { setShowForm(false); router.refresh(); }} />}
    </div>
  );
}

function CaRowForm({ initial, nextSno, onClose, onSaved }: { initial: CaRow | null; nextSno: number; onClose: () => void; onSaved: () => void }) {
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const [f, setF] = useState<CaRowInput>(initial ?? { sno: nextSno, sort_order: nextSno });
  const set = (patch: Partial<CaRowInput>) => setF((p) => ({ ...p, ...patch }));
  const numField = (v: FormDataEntryValue | string) => { const x = parseFloat(String(v).replace(/,/g, "")); return Number.isFinite(x) ? x : null; };

  async function save() {
    setBusy(true);
    const res = await saveCaRow({ ...f, id: initial?.id ?? null });
    setBusy(false);
    if (!res.ok) { toast.error(res.error || "Failed"); return; }
    toast.success(initial ? "Row updated" : "Row added");
    onSaved();
  }

  const T = (label: string, key: keyof CaRowInput) => (
    <Field label={label}><Input value={(f[key] as string) ?? ""} onChange={(e) => set({ [key]: e.target.value || null } as Partial<CaRowInput>)} /></Field>
  );
  const Nm = (label: string, key: keyof CaRowInput) => (
    <Field label={label}><Input type="number" value={(f[key] as number) ?? ""} onChange={(e) => set({ [key]: numField(e.target.value) } as Partial<CaRowInput>)} /></Field>
  );

  return (
    <Modal open onClose={onClose} title={initial ? `Edit row ${initial.sno ?? ""}` : "Add CA row"} wide>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Nm("S.No", "sno")}
          {T("Vidhan Sabha", "vidhan_sabha")}
          {T("Division", "division_name")}
          {T("Range", "range_name")}
        </div>
        {T("PC Proposal (name / details)", "pc_proposal")}
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
          {Nm("Area (Ha)", "area_ha")}
          {T("Location (KML)", "loc_kml")}
          {Nm("CA prev · Financial (lakh)", "prev_financial_lakh")}
          {Nm("CA prev · Physical (Ha)", "prev_physical_ha")}
        </div>
        <div className="rounded-lg border border-black/10 p-2">
          <div className="mb-1 text-xs font-semibold text-black/50">CA Executed</div>
          <div className="grid grid-cols-3 gap-3">
            {T("Location", "exec_loc")}
            {Nm("Physical (Ha)", "exec_physical_ha")}
            {Nm("Financial (lakh)", "exec_financial_lakh")}
          </div>
        </div>
        <div className="rounded-lg border border-black/10 p-2">
          <div className="mb-1 text-xs font-semibold text-black/50">CA Proposed (current FY)</div>
          <div className="grid grid-cols-3 gap-3">
            {T("Location", "prop_loc")}
            {Nm("Physical (Ha)", "prop_physical_ha")}
            {Nm("Financial (lakh)", "prop_financial_lakh")}
          </div>
        </div>
        <div className="grid grid-cols-3 gap-3">
          {Nm("Remaining · Physical (Ha)", "remaining_physical_ha")}
          {Nm("Remaining · Financial (lakh)", "remaining_financial_lakh")}
          {Nm("Interest Amount (lakh)", "interest_amount_lakh")}
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={save}>{busy ? "Saving…" : initial ? "Save row" : "Add row"}</Button>
        </div>
      </div>
    </Modal>
  );
}
