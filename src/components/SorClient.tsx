"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { Button, Card, Badge, Modal, Field, Input } from "@/components/ui";
import { useToast, useConfirm } from "@/components/feedback";
import { fmt } from "@/lib/utils";
import { useLang } from "@/lib/lang";
import { saveSor, deleteSor } from "@/app/(app)/admin/sor/actions";

export interface SorRow {
  id: string; sor_no: string | null; description: string; description_hi: string | null;
  unit: string | null; rate: number | null; effective_year: string | null; active: boolean;
}

export function SorClient({ rows }: { rows: SorRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<{ row: SorRow | null } | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const { lang } = useLang();
  const isHi = lang === "hi";

  const filtered = q.trim() ? rows.filter((r) => (r.description + " " + (r.sor_no ?? "")).toLowerCase().includes(q.toLowerCase())) : rows;

  async function submit(fd: FormData) {
    setBusy(true);
    try { await saveSor(fd); setDialog(null); toast.success("Rate saved"); router.refresh(); }
    catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  }
  async function del(id: string) {
    const ok = await confirm({ title: "Delete this SOR rate?", confirmText: "Delete", danger: true });
    if (!ok) return;
    try { await deleteSor(id); toast.success("Rate deleted"); router.refresh(); } catch (e: any) { toast.error(e.message); }
  }

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      <div className="mb-4 flex items-center gap-2">
        <Input placeholder={isHi ? "विवरण या SOR क्रमांक खोजें…" : "Search description or SOR no…"} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
        <Button onClick={() => setDialog({ row: null })} className="inline-flex shrink-0 items-center gap-1.5">
          <Plus className="h-4 w-4" /> {isHi ? "नई दर" : "New Rate"}
        </Button>
      </div>

      {/* Mobile card list */}
      <div className="space-y-2.5 md:hidden">
        {filtered.length === 0 ? (
          <Card className="p-8 text-center text-sm text-black/40">No SOR rates yet.</Card>
        ) : filtered.map((r) => (
          <Card key={r.id} className="space-y-2 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  {r.sor_no && <span className="rounded bg-forest-tint px-1.5 py-0.5 font-mono text-[11px] font-bold text-forest-dark">{r.sor_no}</span>}
                  {!r.active && <Badge className="bg-gray-200 text-gray-500">inactive</Badge>}
                </div>
                <div className="mt-1 text-sm font-semibold text-forest-dark">{r.description}</div>
              </div>
              <div className="shrink-0 text-right">
                <div className="text-sm font-extrabold tabular-nums text-forest-dark">{r.rate != null ? fmt(r.rate) : "—"}</div>
                <div className="text-[11px] text-black/45">{r.unit ?? "—"}</div>
              </div>
            </div>
            <div className="flex items-center justify-between border-t border-black/5 pt-2 text-xs text-black/45">
              <span>{r.effective_year ?? "—"}</span>
              <div className="flex items-center gap-1">
                <Button size="sm" variant="ghost" onClick={() => setDialog({ row: r })} title="Edit rate"><Pencil className="h-3.5 w-3.5" /></Button>
                <Button size="sm" variant="danger" onClick={() => del(r.id)} title="Delete rate"><Trash2 className="h-3.5 w-3.5" /></Button>
              </div>
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop table */}
      <Card className="hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead className="bg-black/[.03] text-left text-[11px] uppercase text-black/45">
            <tr><th className="px-4 py-2">SOR No</th><th className="px-4 py-2">Description</th><th className="px-4 py-2">Unit</th><th className="px-4 py-2 text-right">Rate</th><th className="px-4 py-2">Year</th><th></th></tr>
          </thead>
          <tbody>
            {filtered.length === 0 ? (
              <tr><td colSpan={6} className="px-4 py-8 text-center text-black/40">No SOR rates yet.</td></tr>
            ) : filtered.map((r) => (
              <tr key={r.id} className="border-t border-black/5">
                <td className="px-4 py-2 font-mono text-xs">{r.sor_no ?? "—"}</td>
                <td className="px-4 py-2">{r.description}{!r.active && <Badge className="ml-2 bg-gray-200 text-gray-500">inactive</Badge>}</td>
                <td className="px-4 py-2 text-black/60">{r.unit ?? "—"}</td>
                <td className="px-4 py-2 text-right font-semibold">{r.rate != null ? fmt(r.rate) : "—"}</td>
                <td className="px-4 py-2 text-black/60">{r.effective_year ?? "—"}</td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <Button size="sm" variant="ghost" onClick={() => setDialog({ row: r })} title="Edit rate"><Pencil className="h-3.5 w-3.5" /></Button>
                  <Button size="sm" variant="danger" onClick={() => del(r.id)} title="Delete rate" className="ml-1"><Trash2 className="h-3.5 w-3.5" /></Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={dialog !== null} onClose={() => setDialog(null)} title={dialog?.row ? "Edit SOR Rate" : "New SOR Rate"}>
        {dialog && (
          <form action={submit} className="space-y-3">
            {dialog.row && <input type="hidden" name="id" value={dialog.row.id} />}
            <div className="grid grid-cols-2 gap-3">
              <Field label="SOR No"><Input name="sor_no" defaultValue={dialog.row?.sor_no ?? ""} placeholder="SOR-12.3" /></Field>
              <Field label="Effective year"><Input name="effective_year" defaultValue={dialog.row?.effective_year ?? "2025-26"} /></Field>
            </div>
            <Field label="Description *"><Input name="description" defaultValue={dialog.row?.description ?? ""} required /></Field>
            <Field label="Description (Hindi)"><Input name="description_hi" defaultValue={dialog.row?.description_hi ?? ""} /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Unit"><Input name="unit" defaultValue={dialog.row?.unit ?? ""} placeholder="manday / nos / rmt" /></Field>
              <Field label="Rate ₹"><Input name="rate" type="number" step="any" defaultValue={dialog.row?.rate ?? ""} /></Field>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="active" defaultChecked={dialog.row?.active ?? true} /> Active</label>
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save Rate"}</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
