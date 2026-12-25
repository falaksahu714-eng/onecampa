"use client";

import { useMemo, useState } from "react";
import { Building2, HardHat, Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { useToast, useConfirm } from "@/components/feedback";
import { saveVendor, deleteVendor } from "@/app/(app)/finance/vendors/actions";

export interface Vendor {
  id: string; name: string; contact_person: string | null; phone: string | null;
  address: string | null; pan: string | null; gstin: string | null;
  bank_account: string | null; bank_ifsc: string | null; notes: string | null; is_active: boolean;
  vendor_type?: string | null; job_card_no?: string | null; aadhaar?: string | null; guardian_name?: string | null; village?: string | null;
}

export function VendorsClient({ rows, needsMigration }: { rows: Vendor[]; needsMigration: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<{ data?: Vendor } | null>(null);
  const [vtype, setVtype] = useState<"vendor" | "labour">("vendor");
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const { lang } = useLang();
  const isHi = lang === "hi";

  function openDialog(data?: Vendor) {
    setVtype((data?.vendor_type as "labour") === "labour" ? "labour" : "vendor");
    setDialog({ data });
  }

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((v) =>
      (v.name + " " + (v.contact_person ?? "") + " " + (v.phone ?? "") + " " + (v.pan ?? "") + " " + (v.job_card_no ?? "") + " " + (v.village ?? "")).toLowerCase().includes(t));
  }, [rows, q]);

  async function submit(fd: FormData) {
    setBusy(true);
    try { await saveVendor(fd); setDialog(null); toast.success("Vendor saved"); }
    catch (e: any) { toast.error(e?.message || "Failed"); }
    finally { setBusy(false); }
  }
  async function del(v: Vendor) {
    const ok = await confirm({ title: `Delete vendor "${v.name}"?`, body: "This cannot be undone.", confirmText: "Delete", danger: true });
    if (!ok) return;
    try { await deleteVendor(v.id); toast.success("Vendor deleted"); } catch (e: any) { toast.error(e?.message || "Failed"); }
  }

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      {needsMigration && (
        <Card className="mb-4 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          ⚠ The <code>forest.vendors</code> table isn’t created yet. Run{" "}
          <code>supabase/migrations/0008_vendors.sql</code> in the Supabase SQL editor, then reload.
        </Card>
      )}

      <div className="mb-4 flex items-center gap-2">
        <Input placeholder={isHi ? "नाम, संपर्क, फ़ोन, PAN खोजें…" : "Search name, contact, phone, PAN…"} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
        <Button onClick={() => openDialog()} disabled={needsMigration} className="inline-flex shrink-0 items-center gap-1.5">
          <Plus className="h-4 w-4" /> {isHi ? "नया भुगतानकर्ता" : "New Payee"}
        </Button>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">
          {needsMigration ? "Run the migration to start adding vendors." : "No payees yet."}
        </Card>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="space-y-2.5 md:hidden">
            {filtered.map((v) => (
              <Card key={v.id} className="space-y-2 p-3.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-sm font-bold text-forest-dark">{v.name}</div>
                    {v.contact_person && <div className="truncate text-xs text-black/50">{v.contact_person}</div>}
                  </div>
                  {v.vendor_type === "labour"
                    ? <Badge className="inline-flex shrink-0 items-center gap-1 bg-amber-100 text-amber-800"><HardHat className="h-3 w-3" /> Labour</Badge>
                    : <Badge className="inline-flex shrink-0 items-center gap-1 bg-blue-100 text-blue-700"><Building2 className="h-3 w-3" /> Vendor</Badge>}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs text-black/60">
                  {v.phone && <span className="tabular-nums">{v.phone}</span>}
                  <span>{v.vendor_type === "labour" ? (v.job_card_no ? `Job-card ${v.job_card_no}` : "") : ([v.pan, v.gstin].filter(Boolean).join(" · "))}</span>
                  {v.bank_account && <span className="truncate">{v.bank_account}{v.bank_ifsc ? ` · ${v.bank_ifsc}` : ""}</span>}
                </div>
                <div className="flex items-center justify-between border-t border-black/5 pt-2">
                  {v.is_active ? <Badge className="bg-green-100 text-green-700">Active</Badge> : <Badge className="bg-gray-100 text-gray-600">Inactive</Badge>}
                  <div className="flex items-center gap-1">
                    <Button size="sm" variant="ghost" title="Edit" onClick={() => openDialog(v)}><Pencil className="h-3.5 w-3.5" /></Button>
                    <Button size="sm" variant="danger" title="Delete" onClick={() => del(v)}><Trash2 className="h-3.5 w-3.5" /></Button>
                  </div>
                </div>
              </Card>
            ))}
          </div>

          {/* Desktop table */}
          <Card className="hidden overflow-x-auto p-0 md:block">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-black/10 text-left text-[11px] uppercase tracking-wide text-black/50">
                  <th className="px-4 py-3">Name</th><th className="px-4 py-3">Type</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Phone</th>
                  <th className="px-4 py-3">ID (PAN/GSTIN · Job-card)</th><th className="px-4 py-3">Bank</th><th className="px-4 py-3">Status</th><th></th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((v) => (
                  <tr key={v.id} className="border-b border-black/5 last:border-0 hover:bg-forest-tint/30">
                    <td className="px-4 py-2.5 font-semibold text-forest-dark">{v.name}</td>
                    <td className="px-4 py-2.5">
                      {v.vendor_type === "labour"
                        ? <Badge className="inline-flex items-center gap-1 bg-amber-100 text-amber-800"><HardHat className="h-3 w-3" /> Labour</Badge>
                        : <Badge className="inline-flex items-center gap-1 bg-blue-100 text-blue-700"><Building2 className="h-3 w-3" /> Vendor</Badge>}
                    </td>
                    <td className="px-4 py-2.5">{v.contact_person ?? "—"}</td>
                    <td className="px-4 py-2.5">{v.phone ?? "—"}</td>
                    <td className="px-4 py-2.5 text-xs">{v.vendor_type === "labour" ? (v.job_card_no ? `Job-card ${v.job_card_no}` : "—") : ([v.pan, v.gstin].filter(Boolean).join(" · ") || "—")}</td>
                    <td className="px-4 py-2.5 text-xs">{v.bank_account ? `${v.bank_account}${v.bank_ifsc ? ` · ${v.bank_ifsc}` : ""}` : "—"}</td>
                    <td className="px-4 py-2.5">{v.is_active ? <Badge className="bg-green-100 text-green-700">Active</Badge> : <Badge className="bg-gray-100 text-gray-600">Inactive</Badge>}</td>
                    <td className="px-4 py-2.5 whitespace-nowrap text-right">
                      <Button size="sm" variant="ghost" title="Edit" onClick={() => openDialog(v)}><Pencil className="h-3.5 w-3.5" /></Button>
                      <Button size="sm" variant="danger" title="Delete" onClick={() => del(v)} className="ml-1"><Trash2 className="h-3.5 w-3.5" /></Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}

      <Modal open={!!dialog} onClose={() => setDialog(null)} title={dialog?.data ? "Edit Payee" : "New Payee"} wide>
        {dialog && (
          <form action={submit} className="space-y-3">
            {dialog.data && <input type="hidden" name="id" value={dialog.data.id} />}
            <div className="flex gap-4 rounded-xl border border-black/10 bg-black/[0.02] px-4 py-2.5 text-sm">
              <span className="font-semibold text-black/60">Type:</span>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" name="vendor_type" value="vendor" checked={vtype === "vendor"} onChange={() => setVtype("vendor")} /> 🏢 Vendor / Firm
              </label>
              <label className="flex cursor-pointer items-center gap-1.5">
                <input type="radio" name="vendor_type" value="labour" checked={vtype === "labour"} onChange={() => setVtype("labour")} /> 👷 Individual Labour
              </label>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={vtype === "labour" ? "Labourer name *" : "Vendor / Payee name *"}><Input name="name" defaultValue={dialog.data?.name ?? ""} required placeholder={vtype === "labour" ? "e.g. Kuwar Singh" : "e.g. M/s Green Nursery"} /></Field>
              <Field label={vtype === "labour" ? "Father / Spouse name" : "Contact person"}>
                {vtype === "labour"
                  ? <Input name="guardian_name" defaultValue={dialog.data?.guardian_name ?? ""} />
                  : <Input name="contact_person" defaultValue={dialog.data?.contact_person ?? ""} />}
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone"><Input name="phone" defaultValue={dialog.data?.phone ?? ""} inputMode="tel" /></Field>
              <Field label={vtype === "labour" ? "Village" : "Address"}>
                {vtype === "labour"
                  ? <Input name="village" defaultValue={dialog.data?.village ?? ""} />
                  : <Input name="address" defaultValue={dialog.data?.address ?? ""} />}
              </Field>
            </div>
            {vtype === "labour" ? (
              <div className="grid grid-cols-2 gap-3">
                <Field label="MGNREGA / Labour job-card no."><Input name="job_card_no" defaultValue={dialog.data?.job_card_no ?? ""} placeholder="e.g. CG-05-001-234/5678" /></Field>
                <Field label="Aadhaar no."><Input name="aadhaar" defaultValue={dialog.data?.aadhaar ?? ""} inputMode="numeric" placeholder="12-digit" /></Field>
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-3">
                <Field label="PAN"><Input name="pan" defaultValue={dialog.data?.pan ?? ""} /></Field>
                <Field label="GSTIN"><Input name="gstin" defaultValue={dialog.data?.gstin ?? ""} /></Field>
              </div>
            )}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Bank account no"><Input name="bank_account" defaultValue={dialog.data?.bank_account ?? ""} /></Field>
              <Field label="IFSC"><Input name="bank_ifsc" defaultValue={dialog.data?.bank_ifsc ?? ""} /></Field>
            </div>
            <Field label="Notes"><Input name="notes" defaultValue={dialog.data?.notes ?? ""} /></Field>
            <Field label="Status">
              <Select name="is_active" defaultValue={dialog.data?.is_active === false ? "off" : "on"}>
                <option value="on">Active</option><option value="off">Inactive</option>
              </Select>
            </Field>
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : vtype === "labour" ? "Save labourer" : "Save vendor"}</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
