"use client";

import { useEffect, useMemo, useRef, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Ban,
  Banknote,
  Calendar,
  CheckCircle2,
  CreditCard,
  Folder,
  FolderPlus,
  MessageSquare,
  Paperclip,
  Pencil,
  Plus,
  PlusCircle,
  Printer,
  RotateCcw,
  SlidersHorizontal,
  Undo2,
  Upload,
} from "lucide-react";
import { Button, Card, StatusBadge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast } from "@/components/feedback";
import { fmt, fmtL, rupeesWords, todayISO } from "@/lib/utils";
import { useLang } from "@/lib/lang";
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
const FILTER_HI: Record<Filter, string> = {
  all: "सभी",
  pending: "लंबित",
  raised: "प्रस्तुत",
  certified: "सत्यापित",
  passed: "स्वीकृत",
  returned: "लौटाया गया",
  cancelled: "रद्द",
};
const isPending = (v: Voucher) => v.status === "raised" || v.status === "certified";
const monthOf = (v: Voucher) => String(v.passed_at || v.created_at).slice(0, 7);
const countFor = (vs: Voucher[], f: Filter) =>
  f === "all" ? vs.length : f === "pending" ? vs.filter(isPending).length : vs.filter((v) => v.status === f).length;

export function VouchersClient({
  vouchers, picker, ranges, vendors, role, rangeId, perms, prefill, initialOpenNew = false,
  initialFilter = null, initialMonth = null, initialProjectFilter = null, initialSubprojectFilter = null,
}: {
  vouchers: Voucher[]; picker: PickerProject[]; ranges: RangeOpt[]; vendors: Vendor[]; role: Role; rangeId: string | null;
  perms: { raise: boolean; certify: boolean; pass: boolean }; prefill: Prefill | null; initialOpenNew?: boolean;
  initialFilter?: string | null; initialMonth?: string | null;
  initialProjectFilter?: string | null; initialSubprojectFilter?: string | null;
}) {
  const router = useRouter();
  const toast = useToast();
  const { lang } = useLang();
  const isHi = lang === "hi";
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
  const [showBuilder, setShowBuilder] = useState((!!prefill || !!initialOpenNew) && perms.raise);
  const [fabOpen, setFabOpen] = useState(false);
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
  const advActive = [filter !== "all" ? "1" : "", rangeF, typeF, dateFrom, dateTo, amtOp !== "any" ? "1" : ""].filter(Boolean).length;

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
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      {perms.raise && (
        <input ref={uploadRef} type="file" accept="image/*,application/pdf" className="hidden" onChange={onUploadVoucher} />
      )}

      <div className="mb-3 flex items-center gap-2">
        <Input placeholder={isHi ? "भुगतानकर्ता, चालान, परियोजना खोजें…" : "Search payee, challan, project…"} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1 sm:max-w-sm" />
        <button onClick={() => setShowFilters((s) => !s)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-2 text-sm font-semibold transition ${showFilters || advActive ? "border-forest bg-forest-tint text-forest-dark" : "border-black/10 bg-white text-black/60 hover:bg-forest-tint"}`}>
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isHi ? "फ़िल्टर" : "Filters"}{advActive ? ` (${advActive})` : ""}
        </button>
        {(q || advActive || month) && (
          <button onClick={() => { setQ(""); setFilter("all"); setRangeF(""); setTypeF(""); setDateFrom(""); setDateTo(""); setAmtOp("any"); setAmtA(""); setAmtB(""); setMonth(null); }} className="shrink-0 text-xs font-semibold text-forest hover:underline">{isHi ? "साफ़ करें" : "Clear"}</button>
        )}
      </div>

      {/* Desktop status tab bar */}
      <div className="mb-4 hidden flex-nowrap items-center gap-1 border-b border-black/10 md:flex">
        {FILTERS.map((f) => {
          const active = filter === f;
          const cnt = countFor(scoped, f);
          return (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`shrink-0 whitespace-nowrap border-b-2 px-3 py-2.5 text-sm capitalize transition ${
                active
                  ? "border-forest font-bold text-forest-dark"
                  : "border-transparent font-medium text-black/55 hover:text-forest-dark"
              }`}
            >
              {isHi ? FILTER_HI[f] : f} <span className="tabular-nums text-xs opacity-75">({cnt})</span>
            </button>
          );
        })}
      </div>

      {(projectFilter || month) && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5">
          {projectFilter && (
            <button onClick={() => { setProjectFilter(null); setSubFilter(null); router.replace("/finance/vouchers"); }} title="Clear project filter"
              className="inline-flex items-center gap-1.5 rounded-full bg-forest-tint px-3 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/20">
              <Folder className="h-3 w-3" /> {projectFilterName}{subFilter ? " · subproject" : ""} ✕
            </button>
          )}
          {month && (
            <button onClick={() => setMonth(null)} title="Clear month filter"
              className="inline-flex items-center gap-1.5 rounded-full bg-forest-tint px-3 py-1 text-xs font-semibold text-forest-dark hover:bg-forest/20">
              <Calendar className="h-3 w-3" /> {month} ✕
            </button>
          )}
        </div>
      )}

      {showFilters && (
        <div
          className="fixed inset-0 z-[55] grid place-items-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => setShowFilters(false)}
        >
          <Card
            className="w-full max-w-lg space-y-4 p-5 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-forest-dark">{isHi ? "फ़िल्टर" : "Filters"}</h2>
              <button
                type="button"
                onClick={() => setShowFilters(false)}
                aria-label="Close filters"
                className="rounded-md px-1.5 py-0.5 text-sm text-black/45 hover:bg-black/5 hover:text-black"
              >
                ✕
              </button>
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div className="sm:col-span-2">
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "स्थिति" : "Status"}</div>
                <Select
                  value={filter}
                  onChange={(e) => setFilter(e.target.value as Filter)}
                  className="font-semibold capitalize text-forest-dark"
                >
                  {FILTERS.map((f) => (
                    <option key={f} value={f} className="capitalize">
                      {isHi ? FILTER_HI[f] : f[0].toUpperCase() + f.slice(1)} ({countFor(scoped, f)})
                    </option>
                  ))}
                </Select>
              </div>
              <div className="sm:col-span-2">
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "राशि (₹)" : "Amount (₹)"}</div>
                <div className="flex gap-1.5">
                  <Select value={amtOp} onChange={(e) => setAmtOp(e.target.value)} className="max-w-[120px]">
                    <option value="any">{isHi ? "कोई भी" : "Any"}</option>
                    <option value="gt">{isHi ? "से अधिक" : "Greater than"}</option>
                    <option value="lt">{isHi ? "से कम" : "Less than"}</option>
                    <option value="between">{isHi ? "के बीच" : "Between"}</option>
                  </Select>
                  {amtOp !== "any" && <Input type="number" placeholder={amtOp === "between" ? (isHi ? "न्यूनतम" : "min") : (isHi ? "राशि" : "amount")} value={amtA} onChange={(e) => setAmtA(e.target.value)} />}
                  {amtOp === "between" && <Input type="number" placeholder={isHi ? "अधिकतम" : "max"} value={amtB} onChange={(e) => setAmtB(e.target.value)} />}
                </div>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "प्रारंभ तिथि" : "Date from"}</div>
                <Input type="date" value={dateFrom} onChange={(e) => setDateFrom(e.target.value)} />
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "अंतिम तिथि" : "Date to"}</div>
                <Input type="date" value={dateTo} onChange={(e) => setDateTo(e.target.value)} />
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "परिक्षेत्र" : "Range"}</div>
                <Select value={rangeF} onChange={(e) => setRangeF(e.target.value)}>
                  <option value="">{isHi ? "सभी परिक्षेत्र" : "All ranges"}</option>
                  {ranges.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </Select>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "कार्य प्रकार" : "Work type"}</div>
                <Select value={typeF} onChange={(e) => setTypeF(e.target.value)}>
                  <option value="">{isHi ? "सभी प्रकार" : "All types"}</option>
                  <option value="labour">{isHi ? "श्रम" : "Labour"}</option>
                  <option value="composite">{isHi ? "मिश्रित" : "Composite"}</option>
                  <option value="material">{isHi ? "सामग्री" : "Material"}</option>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {advActive > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => { setFilter("all"); setRangeF(""); setTypeF(""); setDateFrom(""); setDateTo(""); setAmtOp("any"); setAmtA(""); setAmtB(""); }}
                >
                  {isHi ? "रीसेट" : "Reset"}
                </Button>
              )}
              <Button type="button" onClick={() => setShowFilters(false)}>{isHi ? "हो गया" : "Done"}</Button>
            </div>
          </Card>
        </div>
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
              <Card key={v.id} className="flex flex-col gap-2.5 p-3.5 md:flex-row md:items-center md:justify-between md:gap-4 md:px-4 md:py-3">
                <div className="min-w-0 flex-1">
                  <div className="flex items-start justify-between gap-2 md:block">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-bold tabular-nums text-forest-dark">{v.challan_no}</span>
                      <StatusBadge status={v.status} />
                      {v.bank_paid && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-700" title={v.bank_ref ? `UTR/Ref: ${v.bank_ref}` : "Paid in bank"}>
                          <CreditCard className="h-3 w-3" /> Paid in bank
                        </span>
                      )}
                    </div>
                    <div className="shrink-0 text-right md:hidden">
                      <div className="text-sm font-extrabold tabular-nums text-forest-dark">{fmt(v.total_amount)}</div>
                      <div className="text-[11px] tabular-nums text-black/40">{new Date(v.created_at).toLocaleDateString("en-IN")}</div>
                    </div>
                  </div>
                  <div className="mt-1 line-clamp-2 text-xs text-black/55">
                    {v.payee_name || (v.narrative ? v.narrative.split("\n")[0].slice(0, 80) : "—")}
                    {v.return_remark ? <span className={v.status === "cancelled" ? "text-slate-600" : "text-red-600"}> · {v.status === "cancelled" ? "cancelled" : "returned"}: {v.return_remark}</span> : ""}
                  </div>
                </div>
                <div className="hidden shrink-0 text-right md:block">
                  <div className="font-extrabold tabular-nums">{fmt(v.total_amount)}</div>
                  <div className="text-[11px] tabular-nums text-black/40">{new Date(v.created_at).toLocaleDateString("en-IN")}</div>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-2 md:border-t-0 md:pt-0">
                  <a href={`/finance/vouchers/${v.id}/print`} target="_blank" rel="noreferrer"><Button size="sm" variant="outline" className="inline-flex items-center gap-1.5"><Printer className="h-3.5 w-3.5" />{isHi ? "प्रिंट" : "Print"}</Button></a>
                  <a href={`/clarifications?${v.project_id ? `project=${v.project_id}&` : ""}subject=${encodeURIComponent(`Voucher ${v.challan_no}: `)}`} title="Raise a clarification about this voucher"><Button size="sm" variant="ghost" className="inline-flex items-center gap-1.5"><MessageSquare className="h-3.5 w-3.5" />{isHi ? "स्पष्टीकरण" : "Clarify"}</Button></a>
                  {canAttach && <Button size="sm" variant="ghost" onClick={() => setAttachFor(v)} className="inline-flex items-center gap-1.5"><Paperclip className="h-3.5 w-3.5" />{isHi ? "फ़ाइलें" : "Files"}{v.attachments?.length ? ` (${v.attachments.length})` : ""}</Button>}
                  {canEdit && <Button size="sm" variant="ghost" onClick={() => openEdit(v)} className="inline-flex items-center gap-1.5"><Pencil className="h-3.5 w-3.5" />{isHi ? "संपादित करें" : "Edit"}</Button>}
                  {canCertify && <Button size="sm" variant="outline" disabled={busy} onClick={() => run(() => certifyVoucher(v.id), "Voucher certified", { id: v.id, patch: { status: "certified" } })} className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-3.5 w-3.5" />{isHi ? "सत्यापित करें" : "Certify"}</Button>}
                  {canPass && <Button size="sm" disabled={busy} onClick={() => run(() => passVoucher(v.id), "Voucher passed & disbursed", { id: v.id, patch: { status: "passed" } })} className="inline-flex items-center gap-1.5"><Banknote className="h-3.5 w-3.5" />{isHi ? "स्वीकृत करें" : "Pass"}</Button>}
                  {canBank && !v.bank_paid && <Button size="sm" variant="outline" disabled={busy} onClick={() => openBank(v)} className="inline-flex items-center gap-1.5"><CreditCard className="h-3.5 w-3.5" />{isHi ? "भुगतान दर्ज करें" : "Mark paid"}</Button>}
                  {canBank && v.bank_paid && <Button size="sm" variant="ghost" disabled={busy} onClick={() => run(() => unmarkVoucherPaid(v.id), "Bank payment cleared", { id: v.id, patch: { bank_paid: false, bank_ref: null, bank_paid_at: null } })} className="inline-flex items-center gap-1.5"><RotateCcw className="h-3.5 w-3.5" />{isHi ? "भुगतान हटाएं" : "Undo paid"}</Button>}
                  {canReturn && (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => { setReturnRemark(""); setReturnFor(v); }} className="inline-flex items-center gap-1.5"><Undo2 className="h-3.5 w-3.5" />{isHi ? "लौटाएं" : "Return"}</Button>
                  )}
                  {canCancel && (
                    <Button size="sm" variant="danger" disabled={busy} onClick={() => { setCancelReason(""); setCancelFor(v); }} className="inline-flex items-center gap-1.5"><Ban className="h-3.5 w-3.5" />{isHi ? "रद्द करें" : "Cancel"}</Button>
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

      {perms.raise && (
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
                <button
                  type="button"
                  onClick={() => { setFabOpen(false); openNew(); }}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <PlusCircle className="h-4 w-4 text-forest" />
                  {isHi ? "नया वाउचर" : "New Voucher"}
                </button>
                <Link
                  href="/finance/projects?new=1"
                  onClick={() => setFabOpen(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <FolderPlus className="h-4 w-4 text-forest" />
                  {isHi ? "नई परियोजना" : "New Project"}
                </Link>
                <button
                  type="button"
                  disabled={uploading}
                  onClick={() => { setFabOpen(false); uploadRef.current?.click(); }}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95 disabled:opacity-50"
                >
                  <Upload className="h-4 w-4 text-forest" />
                  {uploading ? (isHi ? "पढ़ रहा है…" : "Reading…") : (isHi ? "वाउचर अपलोड करें" : "Upload voucher")}
                </button>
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
    <Modal open onClose={onClose} title={initial ? `Edit ${initial.challan_no}` : "New Voucher"} wide>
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
                <div key={i} className={`grid items-center gap-2 ${singleAlloc ? "grid-cols-1 sm:grid-cols-3" : "grid-cols-1 sm:grid-cols-[1fr_1fr_1fr_90px_24px]"}`}>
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
        <div className="rounded-xl border border-forest/30 bg-forest-tint/50 p-3 sm:px-4">
          <div className="mb-1 text-xs font-bold uppercase tracking-wide text-forest-dark">Voucher content (particulars)</div>
          <textarea value={content} onChange={(e) => setContent(e.target.value)} rows={6}
            className="w-full rounded-lg border border-black/10 bg-white px-3 py-2 text-sm leading-relaxed outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
            placeholder={"Type the full particulars exactly as on the voucher — payee, work description, item/rate/amount lines, GST/TDS breakdown, etc.\n\ne.g. राशि भुगतान किया गया GEETA AROGYA AGENCY … के बिल क्रं 0519 दिनांक 02.06.2026 के द्वारा …\n1. FIRST AID BOX — 115 × 2169.50 = 249492.50\nCGST 9% / SGST 9% …  TDS 2% …"} />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-black/5 bg-forest-tint px-3.5 py-3 sm:px-4">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] uppercase tracking-wide text-black/50">Amount ₹ (payable)</div>
            <div className="text-xs text-black/50">{total ? rupeesWords(total) : "—"}</div>
          </div>
          <Input type="number" value={amount} onChange={(e) => setAmount(e.target.value)} placeholder="0" className="w-36 text-right text-lg font-extrabold sm:max-w-[180px]" />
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
