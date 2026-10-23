"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, StatusBadge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { fmt, fmtL, rupeesWords, todayISO } from "@/lib/utils";
import type { Role, VoucherParticular, WorkCategory } from "@/lib/types";
import type { ExtractedVoucher } from "@/lib/gemini";
import { raiseVoucher, editVoucher, certifyVoucher, passVoucher, returnVoucher, cancelVoucher, markVoucherPaid, unmarkVoucherPaid } from "@/app/(app)/finance/vouchers/actions";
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
  allocations?: { project_id: string | null; subproject_id: string | null; work_id: string | null; amount: number }[] | null;
  work_category?: WorkCategory | null;
  return_remark: string | null; created_at: string; passed_at?: string | null;
}

const FILTERS = ["all", "pending", "raised", "certified", "passed", "returned", "cancelled"] as const;
type Filter = (typeof FILTERS)[number];
const isPending = (v: Voucher) => v.status === "raised" || v.status === "certified";
const monthOf = (v: Voucher) => String(v.passed_at || v.created_at).slice(0, 7);
const countFor = (vs: Voucher[], f: Filter) =>
  f === "all" ? vs.length : f === "pending" ? vs.filter(isPending).length : vs.filter((v) => v.status === f).length;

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
  // AI voucher upload (image/PDF → Gemini extract → prefill builder, keep original as attachment)
  const uploadRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [extractedDraft, setExtractedDraft] = useState<{ data: ExtractedVoucher; file: File } | null>(null);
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

  function openNew() { setEditing(null); setExtractedDraft(null); setShowBuilder(true); }
  function openEdit(v: Voucher) { setEditing(v); setExtractedDraft(null); setShowBuilder(true); }
  async function onUploadVoucher(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0]; if (file) {
      setUploading(true);
      try {
        const fd = new FormData(); fd.set("file", file);
        const res = await fetch("/api/vouchers/extract", { method: "POST", body: fd });
        const data = await res.json();
        if (!res.ok) { toast.error(data.error || "Couldn't read the voucher"); return; }
        setEditing(null); setExtractedDraft({ data: data.voucher ?? {}, file }); setShowBuilder(true);
        toast.success("Read the voucher — review & save");
      } finally { setUploading(false); if (uploadRef.current) uploadRef.current.value = ""; }
    }
  }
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
        {perms.raise && (
          <div className="flex items-center gap-2">
            <input ref={uploadRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onUploadVoucher} />
            <Button variant="outline" disabled={uploading} onClick={() => uploadRef.current?.click()}>{uploading ? "Reading…" : "⬆ Upload voucher"}</Button>
            <Button onClick={openNew}>＋ New Voucher</Button>
          </div>
        )}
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
        <Builder key={editing?.id ?? (extractedDraft ? "extracted" : "new")} picker={picker} ranges={ranges} vendors={vendors} needsRange={!rangeId}
          initial={editing} prefill={editing ? null : prefill}
          extracted={extractedDraft?.data ?? null} attachFile={extractedDraft?.file ?? null}
          onClose={() => { setExtractedDraft(null); closeBuilder(); }} onSaved={() => { setExtractedDraft(null); closeBuilder(); router.refresh(); }} />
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
  picker, ranges, needsRange, initial, prefill, extracted, attachFile, onClose, onSaved,
}: { picker: PickerProject[]; ranges: RangeOpt[]; vendors: Vendor[]; needsRange: boolean; initial: Voucher | null; prefill: Prefill | null; extracted?: ExtractedVoucher | null; attachFile?: File | null; onClose: () => void; onSaved: () => void; }) {
  const toast = useToast();

  // compose a content draft + amount from an uploaded (OCR'd) voucher
  const extractedContent = extracted
    ? [extracted.narrative, ...(extracted.particulars ?? []).map((p) => `${p.desc ?? ""}${p.qty ? ` — ${p.qty} ${p.unit ?? ""} @ ₹${p.rate ?? ""}` : ""}${p.amount ? ` = ₹${p.amount}` : ""}`)].filter(Boolean).join("\n")
    : "";
  const extractedAmount = extracted?.particulars?.length ? extracted.particulars.reduce((s, p) => s + (Number(p.amount) || 0), 0) : 0;

  const [head, setHead] = useState(initial?.head_of_service ?? extracted?.head_of_service ?? "");
  const [content, setContent] = useState(initial?.narrative ?? extractedContent ?? "");
  const [amount, setAmount] = useState<string>(initial?.total_amount != null ? String(initial.total_amount) : (extractedAmount ? String(extractedAmount) : ""));
  const [from] = useState(initial?.work_from ?? extracted?.work_from ?? todayISO());
  const [rangeSel, setRangeSel] = useState("");
  // allocations: a voucher can be split across projects/subprojects/works
  const [allocs, setAllocs] = useState<{ project_id: string; subproject_id: string; work_id: string; amount: string }[]>(
    initial?.allocations?.length
      ? initial.allocations.map((a) => ({ project_id: a.project_id ?? "", subproject_id: a.subproject_id ?? "", work_id: a.work_id ?? "", amount: String(a.amount ?? "") }))
      : [{ project_id: prefill?.project_id ?? "", subproject_id: prefill?.subproject_id ?? "", work_id: prefill?.work_id ?? "", amount: "" }]
  );
  const [busy, setBusy] = useState(false);

  const proj0 = picker.find((p) => p.id === allocs[0]?.project_id);
  const total = parseFloat(amount) || 0;

  const singleAlloc = allocs.length === 1;
  const allocatedTotal = singleAlloc ? total : allocs.reduce((s, a) => s + (parseFloat(a.amount) || 0), 0);
  const allocMismatch = !singleAlloc && Math.abs(allocatedTotal - total) > 0.5;
  const anyLink = allocs.some((a) => a.project_id || a.subproject_id || a.work_id);

  // budget warn (single-allocation only — multi shows the allocated-vs-total check instead)
  const budget = useMemo(() => {
    if (!singleAlloc) return null;
    const rp = picker.find((p) => p.id === allocs[0]?.project_id);
    const rs = rp?.subprojects.find((s) => s.id === allocs[0]?.subproject_id);
    const rw = rs?.works.find((w) => w.id === allocs[0]?.work_id);
    let level: string | null = null, sanctioned = 0, disbursed = 0, self = 0;
    if (rw) { level = `work "${rw.name}"`; sanctioned = rw.amount; disbursed = rw.disbursed; if (initial?.work_id === rw.id) self = Number(initial.total_amount || 0); }
    else if (rs) { level = `subproject "${rs.name}"`; sanctioned = rs.sanctioned; disbursed = rs.disbursed; if (initial?.subproject_id === rs.id && !initial?.work_id) self = Number(initial.total_amount || 0); }
    else if (rp) { level = `project "${rp.name}"`; sanctioned = rp.sanctioned; disbursed = rp.disbursed; if (initial?.project_id === rp.id && !initial?.subproject_id) self = Number(initial.total_amount || 0); }
    if (!level || sanctioned <= 0) return null;
    const available = sanctioned - disbursed + self;
    return { level, sanctioned, available, over: total - available };
  }, [singleAlloc, allocs, picker, total, initial]);
  const overBudget = !!budget && budget.over > 0;

  function setAlloc(i: number, patch: Partial<{ project_id: string; subproject_id: string; work_id: string; amount: string }>) {
    setAllocs((as) => as.map((a, idx) => {
      if (idx !== i) return a;
      const na = { ...a, ...patch };
      if (patch.project_id !== undefined) { na.subproject_id = ""; na.work_id = ""; if (i === 0) { const np = picker.find((p) => p.id === patch.project_id); setHead((h) => h || (np?.name ?? "")); } }
      if (patch.subproject_id !== undefined) na.work_id = "";
      return na;
    }));
  }

  // prefill case (opened from a project row, or extracted): auto-fill Head of Service once on mount
  useEffect(() => {
    const p0 = allocs[0]?.project_id;
    if (p0 && !head) { const np = picker.find((p) => p.id === p0); if (np) setHead(np.name); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function save() {
    if (needsRange && !rangeSel) { toast.error("Please select a range for this voucher."); return; }
    if (!content.trim()) { toast.error("Enter the voucher content."); return; }
    setBusy(true);
    const linked = allocs.filter((a) => a.project_id || a.subproject_id || a.work_id);
    const allocations = linked.map((a) => ({
      project_id: a.project_id || null, subproject_id: a.subproject_id || null, work_id: a.work_id || null,
      amount: linked.length === 1 ? total : (parseFloat(a.amount) || 0),
    }));
    const first = allocs[0] ?? { project_id: "", subproject_id: "", work_id: "" };
    const payload = {
      project_id: first.project_id || null, subproject_id: first.subproject_id || null, work_id: first.work_id || null,
      project_name: proj0?.name ?? null, head_of_service: head || null, narrative: content || null,
      payee_name: null, payee_contact: null, work_from: from || null, work_to: null,
      particulars: [], total_amount: total,
      labour_mandays: null, labour_rate: null, labour_amount: null,
      gst_rate: null, gst_amount: null, tds_rate: null, tds_amount: null,
      range_id: needsRange ? rangeSel : null, allocations,
    };
    const res = initial ? await editVoucher(initial.id, payload) : await raiseVoucher(payload);
    if (!res.ok) { toast.error(res.error || "Couldn't save voucher"); setBusy(false); return; }
    // keep the uploaded source document as the voucher's attachment
    if (!initial && attachFile && (res as { data?: string }).data) {
      try {
        const fd = new FormData(); fd.set("file", attachFile);
        await fetch(`/api/vouchers/${(res as { data?: string }).data}/attachments`, { method: "POST", body: fd });
      } catch { /* non-fatal */ }
    }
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
          <div className="mb-1 flex items-center justify-between">
            <span className="text-xs font-semibold text-black/60">Allocate to project(s){allocs.length > 1 ? ` · split across ${allocs.length}` : ""}</span>
            <button type="button" onClick={() => setAllocs((as) => [...as, { project_id: "", subproject_id: "", work_id: "", amount: "" }])} className="text-xs font-semibold text-forest hover:underline">＋ Split to another project</button>
          </div>
          <div className="space-y-1">
            {allocs.map((a, i) => {
              const rp = picker.find((p) => p.id === a.project_id);
              const rs = rp?.subprojects.find((s) => s.id === a.subproject_id);
              return (
                <div key={i} className={`grid items-center gap-1 ${singleAlloc ? "grid-cols-3" : "grid-cols-[1fr_1fr_1fr_90px_24px]"}`}>
                  <Select value={a.project_id} onChange={(e) => setAlloc(i, { project_id: e.target.value })}>
                    <option value="">— unmapped —</option>
                    {picker.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                  </Select>
                  <Select value={a.subproject_id} onChange={(e) => setAlloc(i, { subproject_id: e.target.value })} disabled={!rp}>
                    <option value="">— whole project —</option>
                    {rp?.subprojects.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                  </Select>
                  <Select value={a.work_id} onChange={(e) => setAlloc(i, { work_id: e.target.value })} disabled={!rs}>
                    <option value="">— whole subproject —</option>
                    {rs?.works.map((w) => <option key={w.id} value={w.id}>{w.name} · {fmtL(w.amount)}</option>)}
                  </Select>
                  {!singleAlloc && <Input placeholder="₹ amount" type="number" value={a.amount} onChange={(e) => setAlloc(i, { amount: e.target.value })} />}
                  {!singleAlloc && <button className="text-red-500" onClick={() => setAllocs((as) => as.filter((_, idx) => idx !== i))}>✕</button>}
                </div>
              );
            })}
          </div>
          {!singleAlloc && (
            <div className={`mt-1 px-1 text-xs ${allocMismatch ? "font-semibold text-amber-700" : "text-black/45"}`}>
              Allocated <b>{fmt(allocatedTotal)}</b> of {fmt(total)}{allocMismatch ? ` · ${fmt(Math.abs(total - allocatedTotal))} ${allocatedTotal > total ? "over" : "unallocated"}` : " ✓"}
            </div>
          )}
        </div>

        <Field label="Head of Service (auto-filled from the project — editable)">
          <Input value={head} onChange={(e) => setHead(e.target.value)} placeholder="e.g. राज्य केम्पा योजना — दमगढ़ नाला…" />
        </Field>

        {/* the whole particulars go here as free text, exactly as written on the voucher */}
        <div className="rounded-xl border border-forest/30 bg-forest-tint/50 px-4 py-3">
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-forest-dark">Voucher content (particulars)</div>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={10}
            className="w-full rounded-lg border border-black/10 px-3 py-2 text-sm leading-relaxed outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
            placeholder={"Type the full particulars exactly as on the voucher — payee, work description, item/rate/amount lines, GST/TDS breakdown, etc.\n\ne.g. राशि भुगतान किया गया GEETA AROGYA AGENCY … के बिल क्रं 0519 दिनांक 02.06.2026 के द्वारा …\n1. FIRST AID BOX — 115 × 2169.50 = 249492.50\nCGST 9% / SGST 9% …  TDS 2% …"} />
        </div>

        <div className="flex items-center justify-between rounded-xl border border-black/5 bg-forest-tint px-4 py-3">
          <div className="flex-1">
            <div className="text-[11px] uppercase tracking-wide text-black/50">Amount ₹ (payable)</div>
            <div className="text-xs text-black/50">{total ? rupeesWords(total) : "—"}</div>
          </div>
          <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="max-w-[180px] text-right text-lg font-extrabold" />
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
        {!anyLink && (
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
