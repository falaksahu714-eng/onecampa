"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, StatusBadge, Modal, Field, Input, Select } from "@/components/ui";
import { fmt, fmtL, rupeesWords, todayISO } from "@/lib/utils";
import type { Role, VoucherParticular } from "@/lib/types";
import { raiseVoucher, editVoucher, certifyVoucher, passVoucher, returnVoucher } from "@/app/(app)/finance/vouchers/actions";

export interface PickerWork { id: string; name: string; amount: number; disbursed: number; }
export interface PickerSub { id: string; name: string; sanctioned: number; disbursed: number; works: PickerWork[]; }
export interface PickerProject { id: string; name: string; sanctioned: number; disbursed: number; subprojects: PickerSub[]; }
interface RangeOpt { id: string; name: string; }
interface Prefill { project_id: string; subproject_id: string | null; work_id: string | null; }
interface Voucher {
  id: string; challan_no: string; status: string; payee_name: string; total_amount: number;
  project_name: string | null; head_of_service: string | null; range_id: string;
  project_id: string | null; subproject_id: string | null; work_id: string | null;
  payee_contact: string | null; work_from: string | null; work_to: string | null;
  particulars: VoucherParticular[]; labour_mandays: number | null; labour_rate: number | null; labour_amount: number | null;
  return_remark: string | null; created_at: string;
}

const FILTERS = ["all", "raised", "certified", "passed", "returned"] as const;
const emptyRow = (): VoucherParticular => ({ sno: 0, desc: "", sor: "", qty: null, unit: "", rate: null, amount: 0 });

export function VouchersClient({
  vouchers, picker, ranges, role, rangeId, perms, prefill,
}: {
  vouchers: Voucher[]; picker: PickerProject[]; ranges: RangeOpt[]; role: Role; rangeId: string | null;
  perms: { raise: boolean; certify: boolean; pass: boolean }; prefill: Prefill | null;
}) {
  const router = useRouter();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const [editing, setEditing] = useState<Voucher | null>(null);
  const [showBuilder, setShowBuilder] = useState(!!prefill && perms.raise);
  const [busy, setBusy] = useState(false);

  const list = filter === "all" ? vouchers : vouchers.filter((v) => v.status === filter);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>) {
    setBusy(true);
    try { const res = await fn(); if (!res.ok) alert(res.error || "Failed"); else router.refresh(); }
    catch (e: any) { alert(e?.message || "Failed"); }
    finally { setBusy(false); }
  }

  function openNew() { setEditing(null); setShowBuilder(true); }
  function openEdit(v: Voucher) { setEditing(v); setShowBuilder(true); }
  function closeBuilder() {
    setShowBuilder(false);
    if (prefill) router.replace("/finance/vouchers"); // clear prefill params
  }

  return (
    <div className="p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Vouchers (IX-59)</h1>
          <p className="text-sm text-black/50">Raise → certify → pass & disburse</p>
        </div>
        {perms.raise && <Button onClick={openNew}>＋ New Voucher</Button>}
      </header>

      <div className="mb-4 flex gap-1">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold capitalize ${filter === f ? "bg-forest text-white" : "bg-white text-black/60 hover:bg-forest-tint"}`}>
            {f} ({f === "all" ? vouchers.length : vouchers.filter((v) => v.status === f).length})
          </button>
        ))}
      </div>

      {list.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No vouchers in this filter.</Card>
      ) : (
        <div className="space-y-2">
          {list.map((v) => {
            const canCertify = perms.certify && v.status === "raised";
            const canPass = perms.pass && v.status === "certified";
            const canReturn = (perms.certify || perms.pass) && (v.status === "raised" || v.status === "certified");
            const canEdit = perms.raise && v.status === "raised";
            return (
              <Card key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-[180px] flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-forest-dark">{v.challan_no}</span>
                    <StatusBadge status={v.status} />
                  </div>
                  <div className="text-xs text-black/50">
                    {v.payee_name}{v.head_of_service ? ` · ${v.head_of_service}` : ""}
                    {v.return_remark ? <span className="text-red-600"> · returned: {v.return_remark}</span> : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold">{fmt(v.total_amount)}</div>
                  <div className="text-[11px] text-black/40">{new Date(v.created_at).toLocaleDateString("en-IN")}</div>
                </div>
                <div className="flex flex-wrap gap-1">
                  <a href={`/finance/vouchers/${v.id}/print`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">🖨 Print</Button></a>
                  {canEdit && <Button size="sm" variant="ghost" onClick={() => openEdit(v)}>✎ Edit</Button>}
                  {canCertify && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => certifyVoucher(v.id))}>✅ Certify</Button>}
                  {canPass && <Button size="sm" disabled={busy} onClick={() => run(() => passVoucher(v.id))}>💵 Pass</Button>}
                  {canReturn && (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => {
                      const r = prompt("Return reason?"); if (r !== null) run(() => returnVoucher(v.id, r));
                    }}>↩ Return</Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {showBuilder && (
        <Builder key={editing?.id ?? "new"} picker={picker} ranges={ranges} needsRange={!rangeId}
          initial={editing} prefill={editing ? null : prefill}
          onClose={closeBuilder} onSaved={() => { closeBuilder(); router.refresh(); }} />
      )}
    </div>
  );
}

function Builder({
  picker, ranges, needsRange, initial, prefill, onClose, onSaved,
}: { picker: PickerProject[]; ranges: RangeOpt[]; needsRange: boolean; initial: Voucher | null; prefill: Prefill | null; onClose: () => void; onSaved: () => void; }) {
  const [payee, setPayee] = useState(initial?.payee_name ?? "");
  const [contact, setContact] = useState(initial?.payee_contact ?? "");
  const [head, setHead] = useState(initial?.head_of_service ?? "");
  const [from, setFrom] = useState(initial?.work_from ?? todayISO());
  const [to, setTo] = useState(initial?.work_to ?? todayISO());
  const [rangeSel, setRangeSel] = useState("");
  const [projectId, setProjectId] = useState(initial?.project_id ?? prefill?.project_id ?? "");
  const [subId, setSubId] = useState(initial?.subproject_id ?? prefill?.subproject_id ?? "");
  const [workId, setWorkId] = useState(initial?.work_id ?? prefill?.work_id ?? "");
  const [rows, setRows] = useState<VoucherParticular[]>(initial?.particulars?.length ? initial.particulars : [emptyRow()]);
  const [mandays, setMandays] = useState<string>(initial?.labour_mandays?.toString() ?? "");
  const [wage, setWage] = useState<string>(initial?.labour_rate?.toString() ?? "");
  const [busy, setBusy] = useState(false);

  const proj = picker.find((p) => p.id === projectId);
  const sub = proj?.subprojects.find((s) => s.id === subId);
  const work = sub?.works.find((w) => w.id === workId);
  const labourAmount = (parseFloat(mandays) || 0) * (parseFloat(wage) || 0);
  const total = useMemo(() => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0) + labourAmount, [rows, labourAmount]);

  // Budget check (warn-only): compare the total against what's left on the most specific link.
  // When editing, add this voucher's own amount back so it isn't counted against itself.
  const budget = useMemo(() => {
    let level: string | null = null, sanctioned = 0, disbursed = 0, alreadySelf = 0;
    if (work) {
      level = `work "${work.name}"`; sanctioned = work.amount; disbursed = work.disbursed;
      if (initial?.work_id === work.id) alreadySelf = Number(initial.total_amount || 0);
    } else if (sub) {
      level = `subproject "${sub.name}"`; sanctioned = sub.sanctioned; disbursed = sub.disbursed;
      if (initial && initial.subproject_id === sub.id && !initial.work_id) alreadySelf = Number(initial.total_amount || 0);
    } else if (proj) {
      level = `project "${proj.name}"`; sanctioned = proj.sanctioned; disbursed = proj.disbursed;
      if (initial && initial.project_id === proj.id && !initial.subproject_id) alreadySelf = Number(initial.total_amount || 0);
    }
    if (!level || sanctioned <= 0) return null;
    const available = sanctioned - disbursed + alreadySelf;
    return { level, sanctioned, available, over: total - available };
  }, [work, sub, proj, total, initial]);
  const overBudget = !!budget && budget.over > 0;

  function setRow(i: number, patch: Partial<VoucherParticular>) {
    setRows((rs) => rs.map((r, idx) => {
      if (idx !== i) return r;
      const nr = { ...r, ...patch };
      if (patch.qty !== undefined || patch.rate !== undefined) nr.amount = (Number(nr.qty) || 0) * (Number(nr.rate) || 0);
      return nr;
    }));
  }

  async function save() {
    if (!payee.trim()) { alert("Payee is required."); return; }
    if (needsRange && !rangeSel) { alert("Please select a range for this voucher."); return; }
    setBusy(true);
    const particulars = rows.filter((r) => r.desc || r.amount).map((r, i) => ({ ...r, sno: i + 1, amount: Number(r.amount) || 0 }));
    const payload = {
      project_id: projectId || null, subproject_id: subId || null, work_id: workId || null,
      project_name: proj?.name ?? null, head_of_service: head || null,
      payee_name: payee, payee_contact: contact || null, work_from: from || null, work_to: to || null,
      particulars, labour_mandays: parseFloat(mandays) || null, labour_rate: parseFloat(wage) || null,
      labour_amount: labourAmount || null, range_id: needsRange ? rangeSel : null,
    };
    const res = initial ? await editVoucher(initial.id, payload) : await raiseVoucher(payload);
    if (!res.ok) { alert(res.error); setBusy(false); return; }
    onSaved();
  }

  return (
    <Modal open onClose={onClose} title={initial ? `Edit ${initial.challan_no}` : "New Voucher (IX-59)"} wide>
      <div className="space-y-3">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Paid to / Payee *"><Input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="e.g. Kuwar Singh" /></Field>
          <Field label="Contact / Aadhaar last-4"><Input value={contact} onChange={(e) => setContact(e.target.value)} /></Field>
        </div>
        {needsRange && (
          <Field label="Range * (you are division-level, choose the range)">
            <Select value={rangeSel} onChange={(e) => setRangeSel(e.target.value)}>
              <option value="">— select range —</option>
              {ranges.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
        )}
        <div className="grid grid-cols-3 gap-3">
          <Field label="Head of Service"><Input value={head} onChange={(e) => setHead(e.target.value)} /></Field>
          <Field label="Work from"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="to"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-black/60">Link to Project / Subproject / Work</div>
          <div className="grid grid-cols-3 gap-3">
            <Select value={projectId} onChange={(e) => { setProjectId(e.target.value); setSubId(""); setWorkId(""); }}>
              <option value="">— unmapped —</option>
              {picker.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
            </Select>
            <Select value={subId} onChange={(e) => { setSubId(e.target.value); setWorkId(""); }} disabled={!proj}>
              <option value="">— whole project —</option>
              {proj?.subprojects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
            <Select value={workId} onChange={(e) => setWorkId(e.target.value)} disabled={!sub}>
              <option value="">— whole subproject —</option>
              {sub?.works.map((w) => <option key={w.id} value={w.id}>{w.name} · {fmtL(w.amount)}</option>)}
            </Select>
          </div>
        </div>

        <div>
          <div className="mb-1 text-xs font-semibold text-black/60">Particulars</div>
          <div className="space-y-1">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_70px_60px_60px_70px_90px_24px] items-center gap-1">
                <Input placeholder="Description" value={r.desc} onChange={(e) => setRow(i, { desc: e.target.value })} />
                <Input placeholder="SOR" value={r.sor ?? ""} onChange={(e) => setRow(i, { sor: e.target.value })} />
                <Input placeholder="Qty" type="number" value={r.qty ?? ""} onChange={(e) => setRow(i, { qty: parseFloat(e.target.value) || null })} />
                <Input placeholder="Unit" value={r.unit ?? ""} onChange={(e) => setRow(i, { unit: e.target.value })} />
                <Input placeholder="Rate" type="number" value={r.rate ?? ""} onChange={(e) => setRow(i, { rate: parseFloat(e.target.value) || null })} />
                <Input placeholder="Amount" type="number" value={r.amount || ""} onChange={(e) => setRow(i, { amount: parseFloat(e.target.value) || 0 })} />
                <button className="text-red-500" onClick={() => setRows((rs) => rs.filter((_, idx) => idx !== i))}>✕</button>
              </div>
            ))}
          </div>
          <button className="mt-1 text-sm font-semibold text-forest" onClick={() => setRows((rs) => [...rs, emptyRow()])}>＋ Add row</button>
        </div>

        <div className="grid grid-cols-3 gap-3">
          <Field label="Labour (mandays)"><Input type="number" value={mandays} onChange={(e) => setMandays(e.target.value)} /></Field>
          <Field label="Wage ₹/manday"><Input type="number" value={wage} onChange={(e) => setWage(e.target.value)} /></Field>
          <Field label="Labour total ₹"><Input value={labourAmount ? fmt(labourAmount) : ""} readOnly /></Field>
        </div>

        <div className="flex items-center justify-between rounded-xl border border-black/5 bg-forest-tint px-4 py-3">
          <div>
            <div className="text-[11px] uppercase tracking-wide text-black/50">Total amount</div>
            <div className="text-xs text-black/50">{rupeesWords(total)}</div>
          </div>
          <div className="text-2xl font-extrabold text-forest-dark">{fmt(total)}</div>
        </div>

        {overBudget && budget && (
          <div className="rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            ⚠ <b>Exceeds available budget by {fmt(budget.over)}</b> on {budget.level}.
            {" "}Available {fmt(budget.available)} of {fmt(budget.sanctioned)} sanctioned.
            <div className="text-xs text-amber-800/80">It will still be saved — for approvers to review.</div>
          </div>
        )}
        {budget && !overBudget && (
          <div className="px-1 text-xs text-black/45">
            Available on {budget.level}: <b>{fmt(budget.available)}</b> of {fmt(budget.sanctioned)} sanctioned.
          </div>
        )}
        {!projectId && (
          <div className="px-1 text-xs text-black/45">Not linked to a project — this voucher won’t appear in any project’s released amount.</div>
        )}

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={save} disabled={busy}>{busy ? "Saving…" : initial ? "Save Voucher" : "Raise Voucher"}</Button>
        </div>
      </div>
    </Modal>
  );
}
