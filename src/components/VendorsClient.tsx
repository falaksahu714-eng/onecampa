"use client";

import { useMemo, useState } from "react";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast, useConfirm } from "@/components/feedback";
import { saveVendor, deleteVendor } from "@/app/(app)/finance/vendors/actions";

export interface Vendor {
  id: string; name: string; contact_person: string | null; phone: string | null;
  address: string | null; pan: string | null; gstin: string | null;
  bank_account: string | null; bank_ifsc: string | null; notes: string | null; is_active: boolean;
}

export function VendorsClient({ rows, needsMigration }: { rows: Vendor[]; needsMigration: boolean }) {
  const toast = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<{ data?: Vendor } | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const filtered = useMemo(() => {
    const t = q.trim().toLowerCase();
    if (!t) return rows;
    return rows.filter((v) =>
      (v.name + " " + (v.contact_person ?? "") + " " + (v.phone ?? "") + " " + (v.pan ?? "")).toLowerCase().includes(t));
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
    <div className="p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Vendors / Payees</h1>
          <p className="text-sm text-black/50">Master list of payees — pick these from a dropdown when raising a voucher.</p>
        </div>
        <Button onClick={() => setDialog({})} disabled={needsMigration}>＋ New Vendor</Button>
      </header>

      {needsMigration && (
        <Card className="mb-4 border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">
          ⚠ The <code>forest.vendors</code> table isn’t created yet. Run{" "}
          <code>supabase/migrations/0008_vendors.sql</code> in the Supabase SQL editor, then reload.
        </Card>
      )}

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input placeholder="Search name, contact, phone, PAN…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <span className="text-xs text-black/40">{filtered.length} of {rows.length}</span>
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">
          {needsMigration ? "Run the migration to start adding vendors." : "No vendors yet. Click ＋ New Vendor."}
        </Card>
      ) : (
        <Card className="overflow-x-auto p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-black/10 text-left text-[11px] uppercase tracking-wide text-black/50">
                <th className="px-4 py-3">Name</th><th className="px-4 py-3">Contact</th><th className="px-4 py-3">Phone</th>
                <th className="px-4 py-3">PAN / GSTIN</th><th className="px-4 py-3">Bank</th><th className="px-4 py-3">Status</th><th></th>
              </tr>
            </thead>
            <tbody>
              {filtered.map((v) => (
                <tr key={v.id} className="border-b border-black/5 last:border-0 hover:bg-forest-tint/30">
                  <td className="px-4 py-2.5 font-semibold text-forest-dark">{v.name}</td>
                  <td className="px-4 py-2.5">{v.contact_person ?? "—"}</td>
                  <td className="px-4 py-2.5">{v.phone ?? "—"}</td>
                  <td className="px-4 py-2.5 text-xs">{[v.pan, v.gstin].filter(Boolean).join(" · ") || "—"}</td>
                  <td className="px-4 py-2.5 text-xs">{v.bank_account ? `${v.bank_account}${v.bank_ifsc ? ` · ${v.bank_ifsc}` : ""}` : "—"}</td>
                  <td className="px-4 py-2.5">{v.is_active ? <Badge className="bg-green-100 text-green-700">Active</Badge> : <Badge className="bg-gray-100 text-gray-600">Inactive</Badge>}</td>
                  <td className="px-4 py-2.5 whitespace-nowrap text-right">
                    <button className="px-1 text-forest" title="Edit" onClick={() => setDialog({ data: v })}>✎</button>
                    <button className="px-1 text-red-500" title="Delete" onClick={() => del(v)}>🗑</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </Card>
      )}

      <Modal open={!!dialog} onClose={() => setDialog(null)} title={dialog?.data ? "Edit Vendor" : "New Vendor"} wide>
        {dialog && (
          <form action={submit} className="space-y-3">
            {dialog.data && <input type="hidden" name="id" value={dialog.data.id} />}
            <div className="grid grid-cols-2 gap-3">
              <Field label="Vendor / Payee name *"><Input name="name" defaultValue={dialog.data?.name ?? ""} required placeholder="e.g. Kuwar Singh / M/s Green Nursery" /></Field>
              <Field label="Contact person"><Input name="contact_person" defaultValue={dialog.data?.contact_person ?? ""} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Phone"><Input name="phone" defaultValue={dialog.data?.phone ?? ""} inputMode="tel" /></Field>
              <Field label="Address"><Input name="address" defaultValue={dialog.data?.address ?? ""} /></Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label="PAN"><Input name="pan" defaultValue={dialog.data?.pan ?? ""} /></Field>
              <Field label="GSTIN"><Input name="gstin" defaultValue={dialog.data?.gstin ?? ""} /></Field>
            </div>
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
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save Vendor"}</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
