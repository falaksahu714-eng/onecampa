"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, StatusBadge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { fmt, fmtL, rupeesWords, todayISO } from "@/lib/utils";
import type { Role, VoucherParticular, WorkCategory } from "@/lib/types";
import { raiseVoucher, editVoucher, certifyVoucher, passVoucher, returnVoucher, cancelVoucher, markVoucherPaid, unmarkVoucherPaid } from "@/app/(app)/finance/vouchers/actions";
import { createVendorInline } from "@/app/(app)/finance/vendors/actions";
import { VoucherAttachments } from "@/components/VoucherAttachments";

export interface PickerWork { id: string; name: string; amount: number; disbursed: number; category?: WorkCategory | null; }
export interface PickerSub { id: string; name: string; sanctioned: number; disbursed: number; works: PickerWork[]; }
export interface PickerProject { id: string; name: string; sanctioned: number; disbursed: number; subprojects: PickerSub[]; }
export interface Vendor { id: string; name: string; phone: string | null; contact_person: string | null; }
interface RangeOpt { id: string; name: string; }
interface Prefill { project_id: string; subproject_id: string | null; work_id: string | null; }
interface Voucher {
  id: string; challan_no: string; status: string; payee_name: string; total_amount: number;
  project_name: string | null; range_id: string;
  head_of_service?: string | null; narrative?: string | null;
  project_id: string | null; subproject_id: string | null; work_id: string | null;
  payee_contact: string | null; work_from: string | null; work_to: string | null;
  particulars: VoucherParticular[]; labour_mandays: number | null; labour_rate: number | null; labour_amount: number | null;
  gst_rate: number | null; gst_amount: number | null; tds_rate: number | null; tds_amount: number | null; net_payable: number | null;
  bank_paid?: boolean | null; bank_ref?: string | null; bank_paid_at?: string | null;
  attachments?: { path: string }[] | null;
  work_category?: WorkCategory | null;
  return_remark: string | null; created_at: string; passed_at?: string | null;
}

const FILTERS = ["all", "pending", "raised", "certified", "passed", "returned", "cancelled"] as const;
type Filter = (typeof FILTERS)[number];
const isPending = (v: Voucher) => v.status === "raised" || v.status === "certified";
const monthOf = (v: Voucher) => String(v.passed_at || v.created_at).slice(0, 7);
const countFor = (vs: Voucher[], f: Filter) =>
  f === "all" ? vs.length : f === "pending" ? vs.filter(isPending).length : vs.filter((v) => v.status === f).length;
const emptyRow = (): VoucherParticular => ({ sno: 0, desc: "", qty: null, unit: "", rate: null, amount: 0 });

export function VouchersClient({
  vouchers, picker, ranges, vendors, role, rangeId, perms, prefill,
  initialFilter = null, initialMonth = null, initialProjectFilter = null, initialSubprojectFilter = null,
}: {
  vouchers: Voucher[]; picker: PickerProject[]; ranges: RangeOpt[]; vendors: Vendor[]; role: Role; rangeId: string | null;
  perms: { raise: boolean; certify: boolean; pass: boolean }; prefill: Prefill | null;
  initialFilter?: string | null; initialMonth?: string | null;
  initialProjectFilter?: string | null; initialSubprojectFilter?: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const isAdmin = role === "admin" || role === "super_admin";
  const canAttach = role !== "ceo_campa" && role !== "ccf";
  const [attachFor, setAttachFor] = useState<Voucher | null>(null);
  const [returnFor, setReturnFor] = useState<Voucher | null>(null);
  const [returnRemark, setReturnRemark] = useState("");
  const [cancelFor, setCancelFor] = useState<Voucher | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [bankFor, setBankFor] = useState<Voucher | null>(null);
  const [bankRef, setBankRef] = useState("");
  const [bankDate, setBankDate] = useState(todayISO());
  // optimistic status overrides so a click flips the row instantly; cleared when fresh data arrives
  const [overrides, setOverrides] = useState<Record<string, Partial<Voucher>>>({});
  const [, startTransition] = useTransition();
  useEffect(() => { setOverrides({}); }, [vouchers]);
  const [projectFilter, setProjectFilter] = useState<string | null>(initialProjectFilter);
  const [subFilter, setSubFilter] = useState<string | null>(initialSubprojectFilter);
  const projectFilterName = projectFilter ? (picker.find((p) => p.id === projectFilter)?.name ?? "project") : null;
  const [filter, setFilter] = useState<Filter>(
    (FILTERS as readonly string[]).includes(initialFilter ?? "") ? (initialFilter as Filter) : "all"
  );
  const [month, setMonth] = useState<string | null>(initialMonth);
  const [editing, setEditing] = useState<Voucher | null>(null);
  const [showBuilder, setShowBuilder] = useState(!!prefill && perms.raise);
  const [busy, setBusy] = useState(false);
  // search + advanced filters
  const [q, setQ] = useState("");
  const [rangeF, setRangeF] = useState("");
  const [typeF, setTypeF] = useState("");          // "" | labour | composite | material
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [amtOp, setAmtOp] = useState("any");       // any | gt | lt | between
  const [amtA, setAmtA] = useState("");
  const [amtB, setAmtB] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const advActive = [rangeF, typeF, dateFrom, dateTo, amtOp !== "any" ? "1" : ""].filter(Boolean).length;

  // apply optimistic overrides on top of server data
  const vdata = useMemo(
    () => vouchers.map((v) => (overrides[v.id] ? { ...v, ...overrides[v.id] } : v)),
    [vouchers, overrides]
  );

  // scope to the active project/subproject filter so the status-tab counts match what's shown
  const scoped = useMemo(() => {
    let out = vdata;
    if (projectFilter) out = out.filter((v) => v.project_id === projectFilter);
    if (subFilter) out = out.filter((v) => v.subproject_id === subFilter);
    return out;
  }, [vdata, projectFilter, subFilter]);

  const list = useMemo(() => {
    let out = filter === "all" ? scoped : filter === "pending" ? scoped.filter(isPending) : scoped.filter((v) => v.status === filter);
    if (month) out = out.filter((v) => monthOf(v) === month);
    if (rangeF) out = out.filter((v) => v.range_id === rangeF);
    if (typeF) out = out.filter((v) => v.work_category === typeF);
    if (dateFrom) out = out.filter((v) => String(v.created_at).slice(0, 10) >= dateFrom);
    if (dateTo) out = out.filter((v) => String(v.created_at).slice(0, 10) <= dateTo);
    const a = parseFloat(amtA), b = parseFloat(amtB);
    if (amtOp === "gt") out = out.filter((v) => isNaN(a) || v.total_amount > a);
    else if (amtOp === "lt") out = out.filter((v) => isNaN(a) || v.total_amount < a);
    else if (amtOp === "between") out = out.filter((v) => (isNaN(a) || v.total_amount >= a) && (isNaN(b) || v.total_amount <= b));
    if (q.trim()) {
      const s = q.toLowerCase();
      out = out.filter((v) => `${v.payee_name ?? ""} ${v.challan_no ?? ""} ${v.project_name ?? ""}`.toLowerCase().includes(s));
    }
    return out;
  }, [scoped, filter, month, rangeF, typeF, dateFrom, dateTo, amtOp, amtA, amtB, q]);

  async function run(fn: () => Promise<{ ok: boolean; error?: string }>, okMsg?: string, optimistic?: { id: string; patch: Partial<Voucher> }) {
    if (optimistic) setOverrides((o) => ({ ...o, [optimistic.id]: { ...o[optimistic.id], ...optimistic.patch } }));
    setBusy(true);
    try {
      const res = await fn();
      if (!res.ok) {
        toast.error(res.error || "Failed");
        if (optimistic) setOverrides((o) => { const n = { ...o }; delete n[optimistic.id]; return n; });
      } else {
        if (okMsg) toast.success(okMsg);
        startTransition(() => router.refresh());
      }
    } catch (e: any) {
      toast.error(e?.message || "Failed");
      if (optimistic) setOverrides((o) => { const n = { ...o }; delete n[optimistic.id]; return n; });
    } finally { setBusy(false); }
  }
  async function submitReturn() {
    if (!returnFor) return;
    const v = returnFor;
    setReturnFor(null);
    await run(() => returnVoucher(v.id, returnRemark), "Voucher returned", { id: v.id, patch: { status: "raised", return_remark: returnRemark || "Returned for correction" } });
    setReturnRemark("");
  }
  async function submitCancel() {
    if (!cancelFor) return;
    const v = cancelFor;
    setCancelFor(null);
    await run(() => cancelVoucher(v.id, cancelReason), "Voucher cancelled", { id: v.id, patch: { status: "cancelled", return_remark: cancelReason || "Cancelled" } });
    setCancelReason("");
  }
  function openBank(v: Voucher) { setBankRef(v.bank_ref ?? ""); setBankDate(v.bank_paid_at ? String(v.bank_paid_at).slice(0, 10) : todayISO()); setBankFor(v); }
  async function submitBank() {
    if (!bankFor) return;
    const v = bankFor;
    setBankFor(null);
    await run(() => markVoucherPaid(v.id, bankRef || null, bankDate || null), "Marked paid in bank", { id: v.id, patch: { bank_paid: true, bank_ref: bankRef || null, bank_paid_at: bankDate || null } });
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

      <div className="mb-4 flex flex-wrap items-center gap-1">
        {FILTERS.map((f) => (
          <button key={f} onClick={() => setFilter(f)}
            className={`rounded-lg px-3 py-1.5 text-sm font-semibold capitalize ${filter === f ? "bg-forest text-white" : "bg-white text-black/60 hover:bg-forest-tint"}`}>
            {f} ({countFor(scoped, f)})
          </button>
        ))}
        {projectFilter && (
          <button onClick={() => { setProjectFilter(null); setSubFilter(null); router.replace("/finance/vouchers"); }} title="Clear project filter"
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-forest-tint px-3 py-1.5 text-sm font-semibold text-forest-dark hover:bg-forest/20">
            📁 {projectFilterName}{subFilter ? " · subproject" : ""} ✕
          </button>
        )}
        {month && (
          <button onClick={() => setMonth(null)} title="Clear month filter"
            className="ml-1 inline-flex items-center gap-1 rounded-full bg-forest-tint px-3 py-1.5 text-sm font-semibold text-forest-dark hover:bg-forest/20">
            📅 {month} ✕
          </button>
        )}
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input placeholder="Search payee, challan, project…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <button onClick={() => setShowFilters((s) => !s)}
          className={`rounded-lg border px-3 py-2 text-sm font-semibold transition ${showFilters || advActive ? "border-forest bg-forest-tint text-forest-dark" : "border-black/10 bg-white text-black/60 hover:bg-forest-tint"}`}>
          ⚙ Filters{advActive ? ` (${advActive})` : ""}
        </button>
        {(q || advActive || month) && (
          <button onClick={() => { setQ(""); setRangeF(""); setTypeF(""); setDateFrom(""); setDateTo(""); setAmtOp("any"); setAmtA(""); setAmtB(""); setMonth(null); }} className="text-xs font-semibold text-forest hover:underline">Clear all</button>
        )}
      </div>

      {showFilters && (
        <Card className="mb-4 grid grid-cols-1 gap-4 p-4 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <div className="mb-1 text-xs font-semibold text-black/60">Amount (₹)</div>
            <div className="flex gap-1.5">
              <Select value={amtOp} onChange={(e) => setAmtOp(e.target.value)} className="max-w-[110px]">
                <option value="any">Any</option>
                <option value="gt">Greater than</option>
                <option value="lt">Less than</option>
                <option value="between">Between</option>
              </Select>
              {amtOp !== "any" && <Input type="number" placeholder={amtOp === "between" ? "min" : "amount"} value={amtA} onChange={(e) => setAmtA(e.target.value)} />}
              {amtOp === "between" && <Input type="number" placeholder="max" value={amtB} onChange={(e) => setAmtB(e.target.value)} />}
            </div>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-black/60">Date from</div>
            <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-black/60">Date to</div>
            <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-black/60">Range</div>
            <Select value={rangeF} onChange={(e) => setRangeF(e.target.value)}>
              <option value="">All ranges</option>
              {ranges.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold text-black/60">Work type</div>
            <Select value={typeF} onChange={(e) => setTypeF(e.target.value)}>
              <option value="">All types</option>
              <option value="labour">Labour</option>
              <option value="composite">Composite</option>
              <option value="material">Material</option>
            </Select>
          </div>
        </Card>
      )}

      {list.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No vouchers in this filter.</Card>
      ) : (
        <div className="space-y-2">
          {list.map((v) => {
            const canCertify = perms.certify && v.status === "raised";
            const canPass = perms.pass && v.status === "certified";
            const canReturn = (perms.certify || perms.pass) && (v.status === "raised" || v.status === "certified");
            const canEdit = perms.raise && v.status === "raised";
            const canBank = perms.pass && v.status === "passed";
            const canCancel = isAdmin && v.status !== "cancelled";
            return (
              <Card key={v.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
                <div className="min-w-[180px] flex-1">
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-forest-dark">{v.challan_no}</span>
                    <StatusBadge status={v.status} />
                    {v.bank_paid && (
                      <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700" title={v.bank_ref ? `UTR/Ref: ${v.bank_ref}` : "Paid in bank"}>
                        💳 Paid in bank
                      </span>
                    )}
                  </div>
                  <div className="text-xs text-black/50">
                    {v.payee_name || (v.narrative ? v.narrative.split("\n")[0].slice(0, 60) : "—")}
                    {v.return_remark ? <span className={v.status === "cancelled" ? "text-slate-600" : "text-red-600"}> · {v.status === "cancelled" ? "cancelled" : "returned"}: {v.return_remark}</span> : ""}
                  </div>
                </div>
                <div className="text-right">
                  <div className="font-extrabold">{fmt(v.total_amount)}</div>
                  <div className="text-[11px] text-black/40">{new Date(v.created_at).toLocaleDateString("en-IN")}</div>
                </div>
                <div className="flex flex-wrap gap-1">
                  <a href={`/finance/vouchers/${v.id}/print`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline">🖨 Print</Button></a>
                  <a href={`/clarifications?${v.project_id ? `project=${v.project_id}&` : ""}subject=${encodeURIComponent(`Voucher ${v.challan_no}: `)}`} title="Raise a clarification about this voucher"><Button size="sm" variant="ghost">💬 Clarify</Button></a>
                  {canAttach && <Button size="sm" variant="ghost" onClick={() => setAttachFor(v)}>📎 Files{v.attachments?.length ? ` (${v.attachments.length})` : ""}</Button>}
                  {canEdit && <Button size="sm" variant="ghost" onClick={() => openEdit(v)}>✎ Edit</Button>}
                  {canCertify && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => certifyVoucher(v.id), "Voucher certified", { id: v.id, patch: { status: "certified" } })}>✅ Certify</Button>}
                  {canPass && <Button size="sm" disabled={busy} onClick={() => run(() => passVoucher(v.id), "Voucher passed & disbursed", { id: v.id, patch: { status: "passed" } })}>💵 Pass</Button>}
                  {canBank && !v.bank_paid && <Button size="sm" variant="outline" disabled={busy} onClick={() => openBank(v)}>💳 Mark paid</Button>}
                  {canBank && v.bank_paid && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => unmarkVoucherPaid(v.id), "Bank payment cleared", { id: v.id, patch: { bank_paid: false, bank_ref: null, bank_paid_at: null } })}>↺ Undo paid</Button>}
                  {canReturn && (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => { setReturnRemark(""); setReturnFor(v); }}>↩ Return</Button>
                  )}
                  {canCancel && (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => { setCancelReason(""); setCancelFor(v); }}>⊘ Cancel</Button>
                  )}
                </div>
              </Card>
            );
          })}
        </div>
      )}

      {showBuilder && (
        <Builder key={editing?.id ?? "new"} picker={picker} ranges={ranges} vendors={vendors} needsRange={!rangeId}
          initial={editing} prefill={editing ? null : prefill}
          onClose={closeBuilder} onSaved={() => { closeBuilder(); router.refresh(); }} />
      )}

      <Modal open={!!returnFor} onClose={() => setReturnFor(null)} title={`Return ${returnFor?.challan_no ?? "voucher"}`}>
        <div className="space-y-3">
          <Field label="Reason (shown to the maker)">
            <textarea value={returnRemark} onChange={(e) => setReturnRemark(e.target.value)} rows={3} autoFocus
              className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
              placeholder="e.g. Attach SOR reference for item 2" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setReturnFor(null)}>Cancel</Button>
            <Button variant="danger" disabled={busy} onClick={submitReturn}>↩ Return voucher</Button>
          </div>
        </div>
      </Modal>

      {attachFor && (
        <VoucherAttachments voucherId={attachFor.id} challan={attachFor.challan_no} canEdit={canAttach} onClose={() => { setAttachFor(null); router.refresh(); }} />
      )}

      <Modal open={!!cancelFor} onClose={() => setCancelFor(null)} title={`Cancel ${cancelFor?.challan_no ?? "voucher"}`}>
        <div className="space-y-3">
          <div className="rounded-lg border border-amber-300 bg-amber-50 px-3 py-2 text-xs text-amber-900">
            Cancelling permanently voids this voucher. If it was passed, its amount is <b>released back to the budget</b>. This cannot be undone.
          </div>
          <Field label="Reason for cancellation">
            <textarea value={cancelReason} onChange={(e) => setCancelReason(e.target.value)} rows={3} autoFocus
              className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
              placeholder="e.g. Duplicate voucher / wrong payee" />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setCancelFor(null)}>Keep voucher</Button>
            <Button variant="danger" disabled={busy} onClick={submitCancel}>⊘ Cancel voucher</Button>
          </div>
        </div>
      </Modal>

      <Modal open={!!bankFor} onClose={() => setBankFor(null)} title={`Mark ${bankFor?.challan_no ?? "voucher"} paid in bank`}>
        <div className="space-y-3">
          <Field label="UTR / Bank reference (optional)">
            <Input value={bankRef} onChange={(e) => setBankRef(e.target.value)} placeholder="e.g. NEFT UTR / cheque no." autoFocus />
          </Field>
          <Field label="Payment date">
            <Input type="date" value={bankDate} onChange={(e) => setBankDate(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setBankFor(null)}>Cancel</Button>
            <Button disabled={busy} onClick={submitBank}>💳 Confirm paid</Button>
          </div>
        </div>
      </Modal>
    </div>
  );
}

function Builder({
  picker, ranges, vendors, needsRange, initial, prefill, onClose, onSaved,
}: { picker: PickerProject[]; ranges: RangeOpt[]; vendors: Vendor[]; needsRange: boolean; initial: Voucher | null; prefill: Prefill | null; onClose: () => void; onSaved: () => void; }) {
  const toast = useToast();
  const [vendorList, setVendorList] = useState<Vendor[]>(vendors);
  const [payee, setPayee] = useState(initial?.payee_name ?? "");
  const [contact, setContact] = useState(initial?.payee_contact ?? "");
  const [savingVendor, setSavingVendor] = useState(false);

  // does the current payee already match a vendor in the list?
  const payeeMatches = (name: string) => vendorList.some((v) => v.name.toLowerCase() === name.trim().toLowerCase());

  function pickVendor(id: string) {
    const v = vendorList.find((x) => x.id === id);
    if (!v) return;
    setPayee(v.name);
    setContact(v.phone || v.contact_person || "");
  }

  async function saveAsVendor() {
    const name = payee.trim();
    if (!name) return;
    setSavingVendor(true);
    try {
      const res = await createVendorInline({ name, phone: contact || null });
      if (!res.ok) { toast.error(res.error || "Couldn't save vendor"); return; }
      setVendorList((list) => [...list.filter((v) => v.id !== res.data!.id), res.data!].sort((a, b) => a.name.localeCompare(b.name)));
      toast.success(`Saved "${name}" to vendors`);
    } finally { setSavingVendor(false); }
  }

  const [head, setHead] = useState(initial?.head_of_service ?? "");
  const [narrative, setNarrative] = useState(initial?.narrative ?? "");
  const [pasteOpen, setPasteOpen] = useState(false);
  const [pasteText, setPasteText] = useState("");
  const [from, setFrom] = useState(initial?.work_from ?? todayISO());
  const [to, setTo] = useState(initial?.work_to ?? todayISO());
  const [rangeSel, setRangeSel] = useState("");
  const [projectId, setProjectId] = useState(initial?.project_id ?? prefill?.project_id ?? "");
  const [subId, setSubId] = useState(initial?.subproject_id ?? prefill?.subproject_id ?? "");
  const [workId, setWorkId] = useState(initial?.work_id ?? prefill?.work_id ?? "");
  const [rows, setRows] = useState<VoucherParticular[]>(initial?.particulars?.length ? initial.particulars : [emptyRow()]);
  const [mandays, setMandays] = useState<string>(initial?.labour_mandays?.toString() ?? "");
  const [wage, setWage] = useState<string>(initial?.labour_rate?.toString() ?? "");
  const [gstRate, setGstRate] = useState<string>(initial?.gst_rate?.toString() ?? "");
  const [tdsRate, setTdsRate] = useState<string>(initial?.tds_rate?.toString() ?? "");
  const [busy, setBusy] = useState(false);

  const proj = picker.find((p) => p.id === projectId);
  const sub = proj?.subprojects.find((s) => s.id === subId);
  const work = sub?.works.find((w) => w.id === workId);
  const labourAmount = (parseFloat(mandays) || 0) * (parseFloat(wage) || 0);
  const total = useMemo(() => rows.reduce((s, r) => s + (Number(r.amount) || 0), 0) + labourAmount, [rows, labourAmount]);
  const gstAmount = Math.round(total * (parseFloat(gstRate) || 0)) / 100;
  const tdsAmount = Math.round(total * (parseFloat(tdsRate) || 0)) / 100;
  const netPayable = total - gstAmount - tdsAmount;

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

  // prefill case (opened from a project row): auto-fill Head of Service once on mount
  useEffect(() => {
    if (projectId && !head) { const np = picker.find((p) => p.id === projectId); if (np) setHead(np.name); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // picking a project auto-fills Head of Service from the project name (editable)
  function selectProject(id: string) {
    setProjectId(id); setSubId(""); setWorkId("");
    const np = picker.find((p) => p.id === id);
    setHead(np ? np.name : "");
  }

  // paste rows from Excel/CSV: each line → a particular (tab- or comma-separated)
  function parsePaste() {
    const num = (x?: string) => { const n = parseFloat((x || "").replace(/[₹,\s]/g, "")); return Number.isFinite(n) ? n : null; };
    const lines = pasteText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const parsed: VoucherParticular[] = lines.map((line, idx) => {
      const cols = line.split(line.includes("\t") ? "\t" : ",").map((c) => c.trim());
      let desc = cols[0] || "", qty: number | null = null, unit: string | null = null, rate: number | null = null, amount = 0;
      if (cols.length >= 5) { qty = num(cols[1]); unit = cols[2] || null; rate = num(cols[3]); amount = num(cols[4]) || 0; }
      else if (cols.length === 4) { qty = num(cols[1]); rate = num(cols[2]); amount = num(cols[3]) || 0; }
      else if (cols.length === 3) { qty = num(cols[1]); rate = num(cols[2]); amount = 0; }
      else if (cols.length === 2) { amount = num(cols[1]) || 0; }
      if (!amount && qty != null && rate != null) amount = qty * rate;
      return { sno: idx + 1, desc, qty, unit, rate, amount };
    });
    if (!parsed.length) return;
    setRows((rs) => ((rs.length === 1 && !rs[0].desc && !rs[0].amount) ? parsed : [...rs, ...parsed]));
    setPasteText(""); setPasteOpen(false);
  }

  async function save() {
    if (needsRange && !rangeSel) { toast.error("Please select a range for this voucher."); return; }
    setBusy(true);
    const particulars = rows.filter((r) => r.desc || r.amount).map((r, i) => ({ ...r, sno: i + 1, amount: Number(r.amount) || 0 }));
    const payload = {
      project_id: projectId || null, subproject_id: subId || null, work_id: workId || null,
      project_name: proj?.name ?? null, head_of_service: head || null, narrative: narrative || null,
      payee_name: payee || null, payee_contact: contact || null, work_from: from || null, work_to: to || null,
      particulars, labour_mandays: parseFloat(mandays) || null, labour_rate: parseFloat(wage) || null,
      labour_amount: labourAmount || null,
      gst_rate: parseFloat(gstRate) || null, gst_amount: gstAmount || null,
      tds_rate: parseFloat(tdsRate) || null, tds_amount: tdsAmount || null,
      range_id: needsRange ? rangeSel : null,
    };
    const res = initial ? await editVoucher(initial.id, payload) : await raiseVoucher(payload);
    if (!res.ok) { toast.error(res.error || "Couldn't save voucher"); setBusy(false); return; }
    toast.success(initial ? "Voucher updated" : "Voucher raised");
    onSaved();
  }

  return (
    <Modal open onClose={onClose} title={initial ? `Edit ${initial.challan_no}` : "New Voucher (IX-59)"} wide>
      <div className="space-y-3">
        {needsRange && (
          <Field label="Range * (you are division-level, choose the range)">
            <Select value={rangeSel} onChange={(e) => setRangeSel(e.target.value)}>
              <option value="">— select range —</option>
              {ranges.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
            </Select>
          </Field>
        )}

        <div>
          <div className="mb-1 text-xs font-semibold text-black/60">Link to Project / Subproject / Work</div>
          <div className="grid grid-cols-3 gap-3">
            <Select value={projectId} onChange={(e) => selectProject(e.target.value)}>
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

        <Field label="Head of Service (auto-filled from the project — editable)">
          <Input value={head} onChange={(e) => setHead(e.target.value)} placeholder="e.g. State CAMPA — Damgarh Nala…" />
        </Field>

        <div className="grid grid-cols-2 gap-3">
          <Field label="Work from"><Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></Field>
          <Field label="to"><Input type="date" value={to} onChange={(e) => setTo(e.target.value)} /></Field>
        </div>

        {/* voucher content: the narrative names the payee and describes the work, as on the real IX-59 */}
        <div className="rounded-xl border border-forest/30 bg-forest-tint/50 px-4 py-3">
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-forest-dark">Voucher content</div>
          <Field label="Narrative (printed above the particulars — name the payee & describe the work)">
            <textarea value={narrative} onChange={(e) => setNarrative(e.target.value)} rows={3}
              className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
              placeholder="e.g. राशि भुगतान किया गया GEETA AROGYA AGENCY … के बिल क्रं 0519 दिनांक 02.06.2026 के द्वारा …" />
          </Field>
          <div className="mt-2 grid grid-cols-2 gap-3">
            <Field label="Paid to (name, for the list)"><Input value={payee} onChange={(e) => setPayee(e.target.value)} placeholder="e.g. Kuwar Singh / M/s …" /></Field>
            {vendorList.length > 0 && (
              <Field label="…or pick a saved vendor / payee">
                <Select value={vendorList.find((v) => v.name.toLowerCase() === payee.trim().toLowerCase())?.id ?? ""} onChange={(e) => pickVendor(e.target.value)}>
                  <option value="">— pick from list —</option>
                  {vendorList.map((v) => <option key={v.id} value={v.id}>{v.name}{v.phone ? ` · ${v.phone}` : ""}</option>)}
                </Select>
              </Field>
            )}
          </div>
          {payee.trim() && !payeeMatches(payee) && (
            <button type="button" onClick={saveAsVendor} disabled={savingVendor} className="mt-2 text-xs font-semibold text-forest hover:underline disabled:opacity-50">
              {savingVendor ? "Saving…" : `＋ Save "${payee.trim()}" to the vendor list`}
            </button>
          )}
        </div>

        <div>
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-black/60">Particulars</span>
            <button type="button" onClick={() => setPasteOpen((o) => !o)} className="text-xs font-semibold text-forest hover:underline">📋 Paste from Excel/CSV</button>
          </div>
          {pasteOpen && (
            <div className="mb-2 rounded-lg border border-black/10 bg-black/[0.02] p-2">
              <textarea value={pasteText} onChange={(e) => setPasteText(e.target.value)} rows={3}
                className="w-full rounded border border-black/10 px-2 py-1.5 font-mono text-xs outline-none focus:border-forest"
                placeholder={"Paste rows — tab or comma separated:\nDescription\tQty\tUnit\tRate\tAmount\nFirst Aid Box\t115\tNos\t2169.50\t249492.50"} />
              <div className="mt-1 flex justify-end gap-2">
                <button type="button" onClick={() => { setPasteText(""); setPasteOpen(false); }} className="text-xs text-black/50 hover:underline">Cancel</button>
                <Button size="sm" onClick={parsePaste} disabled={!pasteText.trim()}>Add rows</Button>
              </div>
            </div>
          )}
          <div className="space-y-1">
            {rows.map((r, i) => (
              <div key={i} className="grid grid-cols-[1fr_60px_60px_70px_90px_24px] items-center gap-1">
                <Input placeholder="Description" value={r.desc} onChange={(e) => setRow(i, { desc: e.target.value })} />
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

        <div className="rounded-xl border border-black/10 bg-black/[0.02] px-4 py-3">
          <div className="mb-2 text-xs font-semibold text-black/60">GST &amp; TDS deductions {work?.category ? `· work type: ${work.category}` : ""}</div>
          <div className="grid grid-cols-4 gap-3">
            <Field label="GST %"><Input type="number" value={gstRate} onChange={(e) => setGstRate(e.target.value)} placeholder="0" /></Field>
            <Field label="GST ₹"><Input value={gstAmount ? fmt(gstAmount) : ""} readOnly /></Field>
            <Field label="TDS %"><Input type="number" value={tdsRate} onChange={(e) => setTdsRate(e.target.value)} placeholder="0" /></Field>
            <Field label="TDS ₹"><Input value={tdsAmount ? fmt(tdsAmount) : ""} readOnly /></Field>
          </div>
          {(gstAmount > 0 || tdsAmount > 0) && (
            <div className="mt-2 flex items-center justify-between text-sm">
              <span className="text-black/50">Net payable after deductions</span>
              <span className="font-bold text-forest-dark">{fmt(netPayable)}</span>
            </div>
          )}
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
