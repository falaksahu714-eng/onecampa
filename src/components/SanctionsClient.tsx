"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Modal, Field, Input } from "@/components/ui";
import { useToast, useConfirm } from "@/components/feedback";
import { fmtL } from "@/lib/utils";
import { saveSanction, deleteSanction, type SanctionRowInput } from "@/app/(app)/finance/sanctions/actions";

export interface SanctionRecord {
  id: string; letter_no: string | null; place: string | null; date: string | null;
  ceo_letter_no: string | null; ceo_date: string | null; apo_year: string | null; scheme: string | null;
  dfo_order_no: string | null; dfo_order_date: string | null; head_line: string | null; subhead_line: string | null;
  office: Record<string, string> | null; sign: Record<string, string> | null;
  conditions: string[] | null; copies: string[] | null;
  rows: { project: string | null; work_desc: string | null; site: string | null; area_ha: number | null; amount_lakh: number | null }[];
}

const DEFAULT_CONDITIONS = [
  "कार्य निर्धारित तकनीकी स्वीकृति एवं प्राक्कलन अनुसार किया जावे।",
  "समस्त क्रय भण्डार क्रय नियमों के अधीन किया जावे।",
  "कार्यों का सामाजिक अंकेक्षण (Social Audit) कराया जावे।",
  "कार्य स्थल की फोटोग्राफ (जियो-टैग सहित) संधारित की जावे।",
];

export function SanctionsClient({ records, canEdit, officeTitleDefault, signDesignationDefault }: {
  records: SanctionRecord[];
  canEdit: boolean;
  officeTitleDefault: string;
  signDesignationDefault: string;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<SanctionRecord | null>(null);
  const [showBuilder, setShowBuilder] = useState(false);

  async function del(id: string) {
    const ok = await confirm({ title: "Delete this sanction letter?", confirmText: "Delete", danger: true });
    if (!ok) return;
    try { await deleteSanction(id); toast.success("Sanction letter deleted"); router.refresh(); } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="p-6">
      <header className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Sanction Letters</h1>
          <p className="text-sm text-black/50">प्रशासकीय स्वीकृति · administrative sanction orders</p>
        </div>
        {canEdit && <Button onClick={() => { setEditing(null); setShowBuilder(true); }}>＋ New Sanction</Button>}
      </header>

      {records.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No sanction letters yet.</Card>
      ) : (
        <div className="space-y-2">
          {records.map((r) => {
            const total = r.rows.reduce((s, x) => s + (Number(x.amount_lakh) || 0), 0);
            return (
              <Card key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-[200px] flex-1">
                  <div className="font-bold text-forest-dark">{r.letter_no || "(no letter no)"}</div>
                  <div className="text-xs text-black/50">{[r.scheme, r.apo_year, r.date].filter(Boolean).join(" · ")} · {r.rows.length} works</div>
                </div>
                <div className="text-right font-extrabold">{total ? `₹${total} L` : "—"}</div>
                <div className="flex gap-1">
                  <a href={`/finance/sanctions/${r.id}/print`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">🖨 Print</Button></a>
                  {canEdit && <Button size="sm" variant="ghost" onClick={() => { setEditing(r); setShowBuilder(true); }}>✎ Edit</Button>}
                  {canEdit && <Button size="sm" variant="danger" onClick={() => del(r.id)}>🗑</Button>}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {showBuilder && (
        <Builder key={editing?.id ?? "new"} initial={editing}
          officeTitleDefault={officeTitleDefault} signDesignationDefault={signDesignationDefault}
          onClose={() => setShowBuilder(false)}
          onSaved={() => { setShowBuilder(false); router.refresh(); }} />
      )}
    </div>
  );
}

function Builder({ initial, onClose, onSaved, officeTitleDefault, signDesignationDefault }: {
  initial: SanctionRecord | null; onClose: () => void; onSaved: () => void;
  officeTitleDefault: string; signDesignationDefault: string;
}) {
  const [f, setF] = useState({
    letter_no: initial?.letter_no ?? "", place: initial?.place ?? "", date: initial?.date ?? "",
    ceo_letter_no: initial?.ceo_letter_no ?? "", ceo_date: initial?.ceo_date ?? "",
    apo_year: initial?.apo_year ?? "2025-26", scheme: initial?.scheme ?? "",
    dfo_order_no: initial?.dfo_order_no ?? "", dfo_order_date: initial?.dfo_order_date ?? "",
    head_line: initial?.head_line ?? "", subhead_line: initial?.subhead_line ?? "",
    office_title: initial?.office?.title ?? officeTitleDefault,
    office_addr: initial?.office?.address ?? "", sign_name: initial?.sign?.name ?? "",
    sign_desig: initial?.sign?.designation ?? signDesignationDefault,
  });
  const [rows, setRows] = useState<SanctionRowInput[]>(
    initial?.rows?.length ? initial.rows.map((r) => ({ project: r.project ?? "", work_desc: r.work_desc ?? "", site: r.site ?? "", area_ha: r.area_ha, amount_lakh: r.amount_lakh }))
      : [{ project: "", work_desc: "", site: "", area_ha: null, amount_lakh: null }]
  );
  const [conditions, setConditions] = useState((initial?.conditions?.length ? initial.conditions : DEFAULT_CONDITIONS).join("\n"));
  const [copies, setCopies] = useState((initial?.copies ?? []).join("\n"));
  const [busy, setBusy] = useState(false);
  const toast = useToast();
  const set = (k: string, v: string) => setF((s) => ({ ...s, [k]: v }));

  async function save() {
    setBusy(true);
    try {
      await saveSanction({
        id: initial?.id,
        letter_no: f.letter_no, place: f.place, date: f.date || null,
        ceo_letter_no: f.ceo_letter_no, ceo_date: f.ceo_date || null, apo_year: f.apo_year, scheme: f.scheme,
        dfo_order_no: f.dfo_order_no, dfo_order_date: f.dfo_order_date || null, head_line: f.head_line, subhead_line: f.subhead_line,
        office: { title: f.office_title, address: f.office_addr },
        sign: { name: f.sign_name, designation: f.sign_desig },
        conditions: conditions.split("\n").map((s) => s.trim()).filter(Boolean),
        copies: copies.split("\n").map((s) => s.trim()).filter(Boolean),
        rows,
      });
      toast.success("Sanction letter saved");
      onSaved();
    } catch (e: any) { toast.error(e.message || "Failed"); setBusy(false); }
  }

  return (
    <Modal open onClose={onClose} title={initial ? "Edit Sanction Letter" : "New Sanction Letter"} wide>
      <div className="space-y-3">
        <div className="text-xs font-bold uppercase text-forest">Office</div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Office title"><Input value={f.office_title} onChange={(e) => set("office_title", e.target.value)} /></Field>
          <Field label="Address"><Input value={f.office_addr} onChange={(e) => set("office_addr", e.target.value)} /></Field>
        </div>
        <div className="text-xs font-bold uppercase text-forest">Letter reference</div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Letter no (क्रमांक)"><Input value={f.letter_no} onChange={(e) => set("letter_no", e.target.value)} /></Field>
          <Field label="Place"><Input value={f.place} onChange={(e) => set("place", e.target.value)} /></Field>
          <Field label="Date"><Input type="date" value={f.date} onChange={(e) => set("date", e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-3 gap-3">
          <Field label="Scheme / component"><Input value={f.scheme} onChange={(e) => set("scheme", e.target.value)} placeholder="Creation of Safety Zone" /></Field>
          <Field label="APO year"><Input value={f.apo_year} onChange={(e) => set("apo_year", e.target.value)} /></Field>
          <Field label="DFO order no"><Input value={f.dfo_order_no} onChange={(e) => set("dfo_order_no", e.target.value)} placeholder="कैम्पा/391" /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="CEO CAMPA letter no"><Input value={f.ceo_letter_no} onChange={(e) => set("ceo_letter_no", e.target.value)} /></Field>
          <Field label="Head / Sub-head line"><Input value={f.head_line} onChange={(e) => set("head_line", e.target.value)} placeholder="Head 4 · Sub. Head-010" /></Field>
        </div>

        <div className="text-xs font-bold uppercase text-forest">Works (रकबा · राशि लाख)</div>
        <div className="space-y-1">
          {rows.map((r, i) => (
            <div key={i} className="grid grid-cols-[1fr_1.4fr_1fr_70px_80px_24px] items-center gap-1">
              <Input placeholder="परियोजना" value={r.project ?? ""} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, project: e.target.value } : x))} />
              <Input placeholder="कार्य विवरण" value={r.work_desc ?? ""} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, work_desc: e.target.value } : x))} />
              <Input placeholder="स्थल" value={r.site ?? ""} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, site: e.target.value } : x))} />
              <Input placeholder="रकबा" type="number" value={r.area_ha ?? ""} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, area_ha: parseFloat(e.target.value) || null } : x))} />
              <Input placeholder="लाख" type="number" value={r.amount_lakh ?? ""} onChange={(e) => setRows((rs) => rs.map((x, idx) => idx === i ? { ...x, amount_lakh: parseFloat(e.target.value) || null } : x))} />
              <button className="text-red-500" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}>✕</button>
            </div>
          ))}
        </div>
        <button className="text-sm font-semibold text-forest" onClick={() => setRows((rs) => [...rs, { project: "", work_desc: "", site: "", area_ha: null, amount_lakh: null }])}>＋ Add work</button>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Conditions (one per line)"><textarea className="h-24 w-full rounded-lg border border-black/10 p-2 text-sm" value={conditions} onChange={(e) => setConditions(e.target.value)} /></Field>
          <Field label="Distribution copies (one per line)"><textarea className="h-24 w-full rounded-lg border border-black/10 p-2 text-sm" value={copies} onChange={(e) => setCopies(e.target.value)} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Signatory name"><Input value={f.sign_name} onChange={(e) => set("sign_name", e.target.value)} /></Field>
          <Field label="Designation"><Input value={f.sign_desig} onChange={(e) => set("sign_desig", e.target.value)} /></Field>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : "Save Sanction"}</Button>
        </div>
      </div>
    </Modal>
  );
}
