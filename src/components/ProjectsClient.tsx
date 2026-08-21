"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { fmt, fmtL } from "@/lib/utils";
import {
  createProject, updateProject, deleteProject,
  createSubproject, updateSubproject, deleteSubproject,
  createWork, updateWork, deleteWork,
} from "@/app/(app)/finance/projects/actions";

export interface WorkNode {
  id: string; name: string; category: string; amount: number;
  qty: number | null; unit: string | null; rate: number | null; sor_no: string | null;
}
export interface SubNode {
  id: string; project_id: string; name: string; description: string | null;
  sanctioned: number | null; sanctioned_calc: number; disbursed: number; works: WorkNode[];
}
export interface ProjectNode {
  id: string; name: string; scheme: string | null; year: string | null; kind: string | null;
  area_ha: number | null; description: string | null; source_pdf: string | null; range_name: string | null;
  sanctioned: number; disbursed: number; subprojects: SubNode[];
}

const CAT_STYLE: Record<string, string> = {
  composite: "bg-purple-100 text-purple-700",
  material: "bg-amber-100 text-amber-700",
  labour: "bg-blue-100 text-blue-700",
};

type Dialog =
  | { t: "project"; data?: ProjectNode }
  | { t: "subproject"; projectId: string; data?: SubNode }
  | { t: "work"; projectId: string; subprojectId: string; data?: WorkNode }
  | null;

export function ProjectsClient({ projects, canEdit }: { projects: ProjectNode[]; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");

  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  const filtered = q.trim()
    ? projects.filter((p) =>
        (p.name + " " + p.subprojects.map((s) => s.name + " " + s.works.map((w) => w.name).join(" ")).join(" "))
          .toLowerCase().includes(q.toLowerCase()))
    : projects;

  async function submit(action: (fd: FormData) => Promise<{ ok: boolean; error?: string }>, fd: FormData) {
    setBusy(true);
    try { const res = await action(fd); if (!res.ok) { alert(res.error || "Failed"); return; } setDialog(null); }
    catch (e: any) { alert(e?.message || "Failed"); }
    finally { setBusy(false); }
  }
  async function del(fn: (id: string) => Promise<{ ok: boolean; error?: string }>, id: string, label: string) {
    if (!confirm(`Delete ${label}? This cannot be undone.`)) return;
    try { const res = await fn(id); if (!res.ok) alert(res.error || "Failed"); } catch (e: any) { alert(e?.message || "Failed"); }
  }

  return (
    <div className="p-6">
      <header className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Projects</h1>
          <p className="text-sm text-black/50">Project → Subproject → Work · budget tracking</p>
        </div>
        {canEdit && <Button onClick={() => setDialog({ t: "project" })}>＋ New Project</Button>}
      </header>

      <Input placeholder="Search project, subproject, or work…" value={q} onChange={(e) => setQ(e.target.value)} className="mb-4 max-w-lg" />

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">
          No projects yet.{canEdit ? " Click ＋ New Project to add one." : ""}
        </Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((p) => {
            const rem = p.sanctioned - p.disbursed;
            const isOpen = open[p.id];
            return (
              <Card key={p.id} className="overflow-hidden">
                <div className="flex items-center gap-3 px-4 py-3">
                  <button onClick={() => toggle(p.id)} className="text-forest">{isOpen ? "▾" : "▸"}</button>
                  <div className="flex-1 cursor-pointer" onClick={() => toggle(p.id)}>
                    <div className="font-bold text-forest-dark">{p.name}</div>
                    <div className="flex flex-wrap items-center gap-1.5 text-xs text-black/50">
                      <span>{[p.scheme, p.year, `${p.subprojects.length} subprojects`].filter(Boolean).join(" · ")}</span>
                      {p.range_name && <Badge className="bg-forest-tint text-forest-dark">📍 {p.range_name}</Badge>}
                      {p.source_pdf && <Badge className="bg-black/[.06] text-black/55">📄 {p.source_pdf}</Badge>}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-sm font-extrabold">{fmt(p.sanctioned)}</div>
                    <div className="text-[11px] text-black/45">disbursed {fmt(p.disbursed)} · <span className="text-forest">{fmt(rem)} left</span></div>
                  </div>
                  {canEdit && (
                    <div className="flex gap-1">
                      <Button size="sm" variant="outline" onClick={() => setDialog({ t: "subproject", projectId: p.id })}>＋ Sub</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDialog({ t: "project", data: p })}>✎</Button>
                      <Button size="sm" variant="danger" onClick={() => del(deleteProject, p.id, "project")}>🗑</Button>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <div className="border-t border-black/5 bg-black/[.015] px-4 py-2">
                    {p.subprojects.length === 0 ? (
                      <div className="py-3 text-center text-xs text-black/40">No subprojects.</div>
                    ) : p.subprojects.map((sp) => (
                      <div key={sp.id} className="mb-2 rounded-xl bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-2">
                          <div className="flex-1">
                            <div className="text-sm font-bold text-forest-dark">{sp.name}</div>
                            <div className="text-[11px] text-black/45">
                              {sp.works.length} works · sanctioned {fmt(sp.sanctioned_calc)} · disbursed {fmt(sp.disbursed)}
                            </div>
                          </div>
                          {canEdit && (
                            <div className="flex gap-1">
                              <Button size="sm" variant="outline" onClick={() => setDialog({ t: "work", projectId: p.id, subprojectId: sp.id })}>＋ Work</Button>
                              <Button size="sm" variant="ghost" onClick={() => setDialog({ t: "subproject", projectId: p.id, data: sp })}>✎</Button>
                              <Button size="sm" variant="danger" onClick={() => del(deleteSubproject, sp.id, "subproject")}>🗑</Button>
                            </div>
                          )}
                        </div>
                        {sp.works.length > 0 && (
                          <table className="mt-2 w-full text-sm">
                            <thead>
                              <tr className="text-left text-[11px] uppercase text-black/40">
                                <th className="py-1 font-semibold">Work</th><th className="font-semibold">Type</th>
                                <th className="text-right font-semibold">Amount</th>{canEdit && <th></th>}
                              </tr>
                            </thead>
                            <tbody>
                              {sp.works.map((w) => (
                                <tr key={w.id} className="border-t border-black/5">
                                  <td className="py-1.5">{w.name}{w.qty ? <span className="text-black/40"> · {w.qty} {w.unit ?? ""}{w.rate ? ` @ ₹${w.rate}` : ""}</span> : null}</td>
                                  <td><Badge className={CAT_STYLE[w.category] ?? "bg-gray-100 text-gray-600"}>{w.category}</Badge></td>
                                  <td className="text-right font-semibold">{fmt(w.amount)}</td>
                                  {canEdit && (
                                    <td className="text-right whitespace-nowrap">
                                      <button className="px-1" title="Generate voucher (IX-59) for this work"
                                        onClick={() => router.push(`/finance/vouchers?p=${p.id}&s=${sp.id}&w=${w.id}`)}>🧾</button>
                                      <button className="px-1 text-forest" onClick={() => setDialog({ t: "work", projectId: p.id, subprojectId: sp.id, data: w })}>✎</button>
                                      <button className="px-1 text-red-500" onClick={() => del(deleteWork, w.id, "work")}>✕</button>
                                    </td>
                                  )}
                                </tr>
                              ))}
                            </tbody>
                          </table>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      )}

      {/* ---------- dialogs ---------- */}
      <Modal open={dialog?.t === "project"} onClose={() => setDialog(null)} title={dialog?.t === "project" && dialog.data ? "Edit Project" : "New Project"}>
        {dialog?.t === "project" && (
          <form action={(fd) => submit(dialog.data ? updateProject : createProject, fd)} className="space-y-3">
            {dialog.data && <input type="hidden" name="id" value={dialog.data.id} />}
            <Field label="Project name *"><Input name="name" defaultValue={dialog.data?.name ?? ""} required /></Field>
            <div className="grid grid-cols-3 gap-3">
              <Field label="Scheme"><Input name="scheme" defaultValue={dialog.data?.scheme ?? ""} placeholder="CAMPA" /></Field>
              <Field label="Year"><Input name="year" defaultValue={dialog.data?.year ?? ""} placeholder="2025-26" /></Field>
              <Field label="Kind">
                <Select name="kind" defaultValue={dialog.data?.kind ?? ""}>
                  <option value="">—</option><option value="campa">CAMPA</option><option value="anr">ANR</option>
                </Select>
              </Field>
            </div>
            <Field label="Area (ha)"><Input name="area_ha" type="number" step="any" defaultValue={dialog.data?.area_ha ?? ""} /></Field>
            <Field label="Description"><Input name="description" defaultValue={dialog.data?.description ?? ""} /></Field>
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save Project"}</Button>
          </form>
        )}
      </Modal>

      <Modal open={dialog?.t === "subproject"} onClose={() => setDialog(null)} title={dialog?.t === "subproject" && dialog.data ? "Edit Subproject" : "New Subproject"}>
        {dialog?.t === "subproject" && (
          <form action={(fd) => submit(dialog.data ? updateSubproject : createSubproject, fd)} className="space-y-3">
            {dialog.data ? <input type="hidden" name="id" value={dialog.data.id} /> : <input type="hidden" name="project_id" value={dialog.projectId} />}
            <Field label="Subproject / Coupe name *"><Input name="name" defaultValue={dialog.data?.name ?? ""} required /></Field>
            <Field label="Sanctioned ₹ (blank = sum of works)"><Input name="sanctioned" type="number" step="any" defaultValue={dialog.data?.sanctioned ?? ""} /></Field>
            <Field label="Description"><Input name="description" defaultValue={dialog.data?.description ?? ""} /></Field>
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save Subproject"}</Button>
          </form>
        )}
      </Modal>

      <Modal open={dialog?.t === "work"} onClose={() => setDialog(null)} title={dialog?.t === "work" && dialog.data ? "Edit Work" : "New Work"}>
        {dialog?.t === "work" && (
          <form action={(fd) => submit(dialog.data ? updateWork : createWork, fd)} className="space-y-3">
            {dialog.data ? <input type="hidden" name="id" value={dialog.data.id} /> : (
              <>
                <input type="hidden" name="project_id" value={dialog.projectId} />
                <input type="hidden" name="subproject_id" value={dialog.subprojectId} />
              </>
            )}
            <Field label="Work name *"><Input name="name" defaultValue={dialog.data?.name ?? ""} required /></Field>
            <div className="grid grid-cols-2 gap-3">
              <Field label="Category">
                <Select name="category" defaultValue={dialog.data?.category ?? "labour"}>
                  <option value="labour">Labour</option><option value="material">Material</option><option value="composite">Composite</option>
                </Select>
              </Field>
              <Field label="Amount ₹ *"><Input name="amount" type="number" step="any" defaultValue={dialog.data?.amount ?? ""} required /></Field>
            </div>
            <div className="grid grid-cols-4 gap-3">
              <Field label="Qty"><Input name="qty" type="number" step="any" defaultValue={dialog.data?.qty ?? ""} /></Field>
              <Field label="Unit"><Input name="unit" defaultValue={dialog.data?.unit ?? ""} placeholder="nos" /></Field>
              <Field label="Rate ₹"><Input name="rate" type="number" step="any" defaultValue={dialog.data?.rate ?? ""} /></Field>
              <Field label="SOR no"><Input name="sor_no" defaultValue={dialog.data?.sor_no ?? ""} /></Field>
            </div>
            <Button type="submit" disabled={busy} className="w-full">{busy ? "Saving…" : "Save Work"}</Button>
          </form>
        )}
      </Modal>
    </div>
  );
}
