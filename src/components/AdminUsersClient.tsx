"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { KeyRound, Pencil, Plus } from "lucide-react";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { useToast, useConfirm } from "@/components/feedback";
import type { Role } from "@/lib/types";
import { createUser, updateUser, setActive, resetPassword } from "@/app/(app)/admin/users/actions";

export interface RangeOpt { id: string; name: string; }
export interface UserRow {
  id: string; full_name: string; email: string; phone: string | null;
  role: Role; range_id: string | null; range_name: string | null;
  is_active: boolean; must_change_password: boolean;
}

const ROLE_LABEL: Record<Role, string> = {
  super_admin: "Super Admin", admin: "Admin", dfo: "DFO", range_maker: "Maker (RFO)", range_checker: "Checker (SDO)",
  ceo_campa: "CEO CAMPA", ccf: "CCF",
};
const ROLE_STYLE: Record<Role, string> = {
  super_admin: "bg-forest-dark text-white", admin: "bg-forest-tint text-forest-dark", dfo: "bg-amber-100 text-amber-800",
  range_maker: "bg-blue-100 text-blue-800", range_checker: "bg-purple-100 text-purple-800",
  ceo_campa: "bg-emerald-100 text-emerald-800", ccf: "bg-teal-100 text-teal-800",
};

export function AdminUsersClient({ users, ranges }: { users: UserRow[]; ranges: RangeOpt[] }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const [dialog, setDialog] = useState<{ mode: "new" } | { mode: "edit"; user: UserRow } | null>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const filtered = q.trim()
    ? users.filter((u) => (u.full_name + " " + u.email + " " + (u.range_name ?? "")).toLowerCase().includes(q.toLowerCase()))
    : users;

  async function submit(action: (fd: FormData) => Promise<void>, fd: FormData) {
    setBusy(true);
    try { await action(fd); setDialog(null); toast.success("Saved"); router.refresh(); }
    catch (e: any) { toast.error(e.message || "Failed"); }
    finally { setBusy(false); }
  }
  async function toggleActive(u: UserRow) {
    try { await setActive(u.id, !u.is_active); toast.success(u.is_active ? "User deactivated" : "User activated"); router.refresh(); } catch (e: any) { toast.error(e.message); }
  }
  async function reset(u: UserRow) {
    const ok = await confirm({ title: `Reset ${u.full_name}'s password?`, body: "A new temporary password will be generated.", confirmText: "Reset" });
    if (!ok) return;
    try {
      const pw = await resetPassword(u.id);
      await confirm({ title: "Temporary password set", body: `${pw} — they must change it on next login.`, confirmText: "Done", cancelText: "Close" });
      router.refresh();
    } catch (e: any) { toast.error(e.message); }
  }

  const editing = dialog?.mode === "edit" ? dialog.user : null;
  const { lang } = useLang();
  const isHi = lang === "hi";

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      <div className="mb-4 flex items-center gap-2">
        <Input placeholder={isHi ? "नाम, ईमेल, परिक्षेत्र खोजें…" : "Search name, email, range…"} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
        <Button onClick={() => setDialog({ mode: "new" })} className="inline-flex shrink-0 items-center gap-1.5">
          <Plus className="h-4 w-4" /> {isHi ? "नया उपयोगकर्ता" : "New User"}
        </Button>
      </div>

      {/* Mobile card list */}
      <div className="space-y-2.5 md:hidden">
        {filtered.map((u) => (
          <Card key={u.id} className="space-y-2.5 p-3.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="truncate text-sm font-bold text-forest-dark">{u.full_name}</div>
                <div className="truncate text-xs text-black/50">{u.email}</div>
              </div>
              <Badge className={`shrink-0 ${ROLE_STYLE[u.role]}`}>{ROLE_LABEL[u.role]}</Badge>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 text-xs text-black/60">
              {u.range_name && <span className="rounded-md bg-forest-tint px-2 py-0.5 text-[11px] font-medium text-forest-dark">{u.range_name}</span>}
              {u.phone && <span className="tabular-nums">{u.phone}</span>}
              {u.is_active
                ? <Badge className="bg-green-100 text-green-800">Active</Badge>
                : <Badge className="bg-gray-200 text-gray-600">Inactive</Badge>}
              {u.must_change_password && <Badge className="bg-amber-100 text-amber-700">temp pw</Badge>}
            </div>
            <div className="flex flex-wrap items-center gap-1.5 border-t border-black/5 pt-2">
              <Button size="sm" variant="ghost" onClick={() => setDialog({ mode: "edit", user: u })} className="inline-flex items-center gap-1"><Pencil className="h-3.5 w-3.5" /> Edit</Button>
              <Button size="sm" variant="outline" onClick={() => reset(u)} className="inline-flex items-center gap-1"><KeyRound className="h-3.5 w-3.5" /> Reset</Button>
              <Button size="sm" variant={u.is_active ? "danger" : "outline"} onClick={() => toggleActive(u)}>
                {u.is_active ? "Deactivate" : "Activate"}
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Desktop table */}
      <Card className="hidden overflow-hidden md:block">
        <table className="w-full text-sm">
          <thead className="bg-black/[.03] text-left text-[11px] uppercase text-black/45">
            <tr>
              <th className="px-4 py-2 font-semibold">Name</th>
              <th className="px-4 py-2 font-semibold">Role</th>
              <th className="px-4 py-2 font-semibold">Range</th>
              <th className="px-4 py-2 font-semibold">Contact</th>
              <th className="px-4 py-2 font-semibold">Status</th>
              <th className="px-4 py-2"></th>
            </tr>
          </thead>
          <tbody>
            {filtered.map((u) => (
              <tr key={u.id} className="border-t border-black/5">
                <td className="px-4 py-2">
                  <div className="font-semibold text-forest-dark">{u.full_name}</div>
                  <div className="text-xs text-black/45">{u.email}</div>
                </td>
                <td className="px-4 py-2"><Badge className={ROLE_STYLE[u.role]}>{ROLE_LABEL[u.role]}</Badge></td>
                <td className="px-4 py-2 text-black/70">{u.range_name ?? <span className="text-black/30">—</span>}</td>
                <td className="px-4 py-2 text-black/70">{u.phone ?? <span className="text-black/30">—</span>}</td>
                <td className="px-4 py-2">
                  {u.is_active
                    ? <Badge className="bg-green-100 text-green-800">Active</Badge>
                    : <Badge className="bg-gray-200 text-gray-600">Inactive</Badge>}
                  {u.must_change_password && <Badge className="ml-1 bg-amber-100 text-amber-700">temp pw</Badge>}
                </td>
                <td className="px-4 py-2 text-right whitespace-nowrap">
                  <Button size="sm" variant="ghost" onClick={() => setDialog({ mode: "edit", user: u })} className="inline-flex items-center gap-1"><Pencil className="h-3.5 w-3.5" /> Edit</Button>
                  <Button size="sm" variant="outline" onClick={() => reset(u)} className="ml-1 inline-flex items-center gap-1"><KeyRound className="h-3.5 w-3.5" /> Reset</Button>
                  <Button size="sm" variant={u.is_active ? "danger" : "outline"} onClick={() => toggleActive(u)} className="ml-1">
                    {u.is_active ? "Deactivate" : "Activate"}
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </Card>

      <Modal open={dialog !== null} onClose={() => setDialog(null)} title={editing ? `Edit ${editing.full_name}` : "New User"}>
        {dialog && (
          <UserForm
            key={editing?.id ?? "new"}
            editing={editing}
            ranges={ranges}
            busy={busy}
            onSubmit={(fd) => submit(editing ? updateUser : createUser, fd)}
          />
        )}
      </Modal>
    </div>
  );
}

function UserForm({
  editing, ranges, busy, onSubmit,
}: { editing: UserRow | null; ranges: RangeOpt[]; busy: boolean; onSubmit: (fd: FormData) => void; }) {
  const [role, setRole] = useState<Role>(editing?.role ?? "range_maker");
  const needsRange = role === "range_maker" || role === "range_checker";
  return (
    <form action={onSubmit} className="space-y-3">
      {editing && <input type="hidden" name="id" value={editing.id} />}
      <Field label="Full name *"><Input name="full_name" defaultValue={editing?.full_name ?? ""} required /></Field>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Login email *">
          <Input name="email" type="email" defaultValue={editing?.email ?? ""} required disabled={!!editing} />
        </Field>
        <Field label="Phone"><Input name="phone" defaultValue={editing?.phone ?? ""} /></Field>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <Field label="Role *">
          <Select name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}>
            <option value="range_maker">Maker (RFO)</option>
            <option value="range_checker">Checker (SDO)</option>
            <option value="dfo">DFO</option>
            <option value="admin">Admin</option>
            <option value="ceo_campa">CEO CAMPA (read-only, all districts)</option>
            <option value="ccf">CCF (read-only, all districts)</option>
          </Select>
        </Field>
        <Field label={needsRange ? "Range *" : "Range (n/a)"}>
          <Select name="range_id" defaultValue={editing?.range_id ?? ""} disabled={!needsRange}>
            <option value="">—</option>
            {ranges.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
          </Select>
        </Field>
      </div>
      {editing ? (
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="is_active" defaultChecked={editing.is_active} /> Active
        </label>
      ) : (
        <Field label="Temporary password (blank = Forest@2026)">
          <Input name="password" placeholder="Forest@2026" />
        </Field>
      )}
      <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : editing ? "Save User" : "Create User"}</Button>
    </form>
  );
}
