"use client";

import { useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { fmt, fmtL } from "@/lib/utils";
import {
  createProject, updateProject, deleteProject,
  createSubproject, updateSubproject, deleteSubproject,
  createWork, updateWork, deleteWork,
} from "@/app/(app)/finance/projects/actions";

export interface WorkNode {
  id: string; name: string; category: string; amount: number; disbursed: number;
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

/** split "long name — कक्ष 103 आर.एफ. · 240.867 हे" into [title, idTag] */
function splitName(name: string): [string, string | null] {
  const i = name.lastIndexOf(" — ");
  return i > 0 ? [name.slice(0, i), name.slice(i + 3)] : [name, null];
}
/** first 20xx year found in a string, else null */
function startYear(s: string): number | null {
  const m = s.match(/20\d{2}/);
  return m ? parseInt(m[0], 10) : null;
}

export function ProjectsClient({ projects, canEdit }: { projects: ProjectNode[]; canEdit: boolean }) {
  const router = useRouter();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState<Dialog>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [rangeF, setRangeF] = useState("");
  const [yearMin, setYearMin] = useState(0); // 0 = all years

  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  const rangeOptions = useMemo(
    () => Array.from(new Set(projects.map((p) => p.range_name).filter(Boolean))).sort() as string[],
    [projects]
  );
  const yearOptions = useMemo(() => {
    const ys = new Set<number>();
    projects.forEach((p) => p.subprojects.forEach((sp) => { const y = startYear(sp.name); if (y) ys.add(y); }));
    return Array.from(ys).sort((a, b) => a - b);
  }, [projects]);

  // filter subprojects of a project by the year toggle
  const subsFor = (p: ProjectNode) =>
    yearMin ? p.subprojects.filter((sp) => (startYear(sp.name) ?? 0) >= yearMin) : p.subprojects;

  const filtered = useMemo(() => {
    return projects
      .filter((p) => !rangeF || p.range_name === rangeF)
      .filter((p) => !yearMin || subsFor(p).length > 0)
      .filter((p) => {
        if (!q.trim()) return true;
        const hay = (p.name + " " + (p.range_name ?? "") + " " + p.subprojects.map((s) => s.name + " " + s.works.map((w) => w.name).join(" ")).join(" ")).toLowerCase();
        return hay.includes(q.toLowerCase());
      });
  }, [projects, q, rangeF, yearMin]);

  // summary respects filters (and year toggle)
  const summary = useMemo(() => {
    let sanc = 0, disb = 0, works = 0;
    filtered.forEach((p) => {
      const subs = subsFor(p);
      if (yearMin) { sanc += subs.reduce((s, x) => s + x.sanctioned_calc, 0); disb += subs.reduce((s, x) => s + x.disbursed, 0); }
      else { sanc += p.sanctioned; disb += p.disbursed; }
      works += subs.reduce((s, x) => s + x.works.length, 0);
    });
    return { count: filtered.length, sanc, disb, works };
  }, [filtered, yearMin]);

  async function submit(action: (fd: FormData) => Promise<{ ok: boolean; error?: string }>, fd: FormData) {
    setBusy(true);
    try { const res = await action(fd); if (!res.ok) { alert(res.error || "Failed"); return; } setDialog(null); }
    catch (e: any) { alert(e?.message || "Failed"); } finally { setBusy(false); }
  }
  async function del(fn: (id: string) => Promise<{ ok: boolean; error?: string }>, id: string, label: string) {
    if (!confirm(`Delete ${label}? This cannot be undone.`)) return;
    try { const res = await fn(id); if (!res.ok) alert(res.error || "Failed"); } catch (e: any) { alert(e?.message || "Failed"); }
  }

  return (
    <div className="p-6">
      <header className="mb-4 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Projects</h1>
          <p className="text-sm text-black/50">Project → Subproject (year) → Work · budget tracking</p>
        </div>
        {canEdit && <Button onClick={() => setDialog({ t: "project" })}>＋ New Project</Button>}
      </header>

      {/* summary */}
      <div className="mb-4 grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          { k: "Projects", v: summary.count, tint: "bg-forest-tint text-forest-dark" },
          { k: yearMin ? `Sanctioned (${yearMin}+)` : "Sanctioned", v: fmtL(summary.sanc), tint: "bg-blue-50 text-blue-800" },
          { k: "Disbursed", v: fmtL(summary.disb), tint: "bg-green-50 text-green-800" },
          { k: "Works", v: summary.works, tint: "bg-amber-50 text-amber-800" },
        ].map((s) => (
          <Card key={s.k} className="px-4 py-3">
            <div className={`mb-1 inline-block rounded px-1.5 py-0.5 text-[10px] font-semibold ${s.tint}`}>{s.k}</div>
            <div className="text-xl font-extrabold text-forest-dark">{s.v}</div>
          </Card>
        ))}
      </div>

      {/* toolbar */}
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Input placeholder="Search project, coupe, work…" value={q} onChange={(e) => setQ(e.target.value)} className="max-w-xs" />
        <Select value={rangeF} onChange={(e) => setRangeF(e.target.value)} className="max-w-[180px]">
          <option value="">📍 All ranges</option>
          {rangeOptions.map((r) => <option key={r} value={r}>{r}</option>)}
        </Select>
        <Select value={yearMin} onChange={(e) => setYearMin(Number(e.target.value))} className="max-w-[170px]">
          <option value={0}>📅 All years</option>
          {yearOptions.map((y) => <option key={y} value={y}>{y}‑{String((y + 1) % 100).padStart(2, "0")} onward</option>)}
        </Select>
        {(q || rangeF || yearMin) && (
          <button onClick={() => { setQ(""); setRangeF(""); setYearMin(0); }} className="text-xs font-semibold text-forest hover:underline">Clear</button>
        )}
      </div>

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No projects match.{canEdit ? " Click ＋ New Project to add one." : ""}</Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => {
            const subs = subsFor(p);
            const sanc = yearMin ? subs.reduce((s, x) => s + x.sanctioned_calc, 0) : p.sanctioned;
            const disb = yearMin ? subs.reduce((s, x) => s + x.disbursed, 0) : p.disbursed;
            const pct = sanc > 0 ? Math.min(100, Math.round((disb / sanc) * 100)) : 0;
            const [title, idTag] = splitName(p.name);
            const isOpen = open[p.id];
            return (
              <Card key={p.id} className="overflow-hidden">
                <div className="flex items-start gap-3 px-4 py-3">
                  <button onClick={() => toggle(p.id)} className="mt-0.5 text-forest">{isOpen ? "▾" : "▸"}</button>
                  <div className="min-w-0 flex-1 cursor-pointer" onClick={() => toggle(p.id)}>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {idTag && <span className="rounded-md bg-forest px-1.5 py-0.5 text-[11px] font-bold text-white">{idTag}</span>}
                      <span className="truncate font-semibold text-forest-dark" title={title}>{title}</span>
                    </div>
                    <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-black/50">
                      {p.range_name && <Badge className="bg-forest-tint text-forest-dark">📍 {p.range_name}</Badge>}
                      {p.scheme && <Badge className="bg-black/[.05] text-black/60">{p.scheme}</Badge>}
                      {p.year && <Badge className="bg-black/[.05] text-black/60">{p.year}</Badge>}
                      <span>{subs.length} year-phases</span>
                      {p.source_pdf && <Badge className="bg-black/[.05] text-black/45">📄 {p.source_pdf}</Badge>}
                    </div>
                  </div>
                  <div className="w-40 shrink-0 text-right">
                    <div className="text-sm font-extrabold text-forest-dark">{fmt(sanc)}</div>
                    <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/5">
                      <div className="h-full rounded-full bg-forest" style={{ width: `${pct}%` }} />
                    </div>
                    <div className="text-[10px] text-black/45">disbursed {fmtL(disb)} · <span className={sanc - disb < 0 ? "font-semibold text-red-600" : ""}>{fmtL(sanc - disb)} left</span></div>
                  </div>
                  <a href={`/clarifications?project=${p.id}`} onClick={(e) => e.stopPropagation()}
                    title="Ask a clarification about this project"
                    className="shrink-0 self-center rounded-lg px-2 py-1 text-lg hover:bg-forest-tint">💬</a>
                  {canEdit && (
                    <div className="flex shrink-0 gap-1">
                      <Button size="sm" variant="outline" onClick={() => setDialog({ t: "subproject", projectId: p.id })}>＋</Button>
                      <Button size="sm" variant="ghost" onClick={() => setDialog({ t: "project", data: p })}>✎</Button>
                      <Button size="sm" variant="danger" onClick={() => del(deleteProject, p.id, "project")}>🗑</Button>
                    </div>
                  )}
                </div>

                {isOpen && (
                  <div className="border-t border-black/5 bg-black/[.015] px-4 py-2">
                    {subs.length === 0 ? (
                      <div className="py-3 text-center text-xs text-black/40">No year-phases{yearMin ? ` from ${yearMin}` : ""}.</div>
                    ) : subs.map((sp) => (
                      <div key={sp.id} className="mb-2 rounded-xl bg-white p-3 shadow-sm">
                        <div className="flex items-center gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-bold text-forest-dark">{sp.name}</div>
                            <div className="text-[11px] text-black/45">
                              {sp.works.length} works · sanctioned {fmt(sp.sanctioned_calc)} · disbursed {fmt(sp.disbursed)} ·{" "}
                              <span className={sp.sanctioned_calc - sp.disbursed < 0 ? "font-semibold text-red-600" : "font-semibold text-forest"}>
                                {fmt(sp.sanctioned_calc - sp.disbursed)} left
                              </span>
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
                          <div className="mt-2 overflow-x-auto">
                            <table className="w-full text-sm">
                              <thead>
                                <tr className="text-left text-[11px] uppercase text-black/40">
                                  <th className="py-1 font-semibold">Work</th><th className="font-semibold">Type</th>
                                  <th className="text-right font-semibold">Amount</th>
                                  <th className="text-right font-semibold">Disbursed</th>
                                  <th className="text-right font-semibold">Left</th>{canEdit && <th></th>}
                                </tr>
                              </thead>
                              <tbody>
                                {sp.works.map((w) => (
                                  <tr key={w.id} className="border-t border-black/5">
                                    <td className="py-1.5 pr-2">{w.name}{w.qty ? <span className="text-black/40"> · {w.qty} {w.unit ?? ""}{w.rate ? ` @ ₹${w.rate}` : ""}</span> : null}</td>
                                    <td><Badge className={CAT_STYLE[w.category] ?? "bg-gray-100 text-gray-600"}>{w.category}</Badge></td>
                                    <td className="whitespace-nowrap text-right font-semibold">{fmt(w.amount)}</td>
                                    <td className="whitespace-nowrap text-right text-black/55">{fmt(w.disbursed)}</td>
                                    <td className={`whitespace-nowrap text-right font-semibold ${w.amount - w.disbursed < 0 ? "text-red-600" : "text-forest"}`}>{fmt(w.amount - w.disbursed)}</td>
                                    {canEdit && (
                                      <td className="whitespace-nowrap text-right">
                                        <button className="px-1" title="Generate voucher for this work" onClick={() => router.push(`/finance/vouchers?p=${p.id}&s=${sp.id}&w=${w.id}`)}>🧾</button>
                                        <button className="px-1 text-forest" onClick={() => setDialog({ t: "work", projectId: p.id, subprojectId: sp.id, data: w })}>✎</button>
                                        <button className="px-1 text-red-500" onClick={() => del(deleteWork, w.id, "work")}>✕</button>
                                      </td>
                                    )}
                                  </tr>
                                ))}
                              </tbody>
                            </table>
                          </div>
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
            <Field label="Subproject / year name *"><Input name="name" defaultValue={dialog.data?.name ?? ""} required placeholder="प्रथम वर्ष 2025-26" /></Field>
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
