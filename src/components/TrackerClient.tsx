"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Bookmark, Plus, SlidersHorizontal } from "lucide-react";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast, useConfirm, usePrompt } from "@/components/feedback";
import type { TrackStatus } from "@/lib/types";
import { useLang } from "@/lib/lang";
import { setWorkStatus, addTask, deleteTask } from "@/app/(app)/operation/actions";

interface StatusRow { status: TrackStatus; percent: number; reason: string | null; }
interface WorkItem { id: string; name: string; st: StatusRow | null; }
interface TaskItem { id: string; name: string; st: StatusRow | null; }
export interface TrackerProject {
  id: string; name: string;
  subprojects: { id: string; name: string; works: WorkItem[] }[];
  tasks: TaskItem[];
}

const STATUSES: TrackStatus[] = ["not_started", "in_progress", "on_hold", "delayed", "completed"];
const STATUS_STYLE: Record<TrackStatus, string> = {
  not_started: "bg-gray-100 text-gray-600", in_progress: "bg-blue-100 text-blue-800",
  on_hold: "bg-amber-100 text-amber-800", delayed: "bg-red-100 text-red-800", completed: "bg-green-100 text-green-800",
};
const label = (s: TrackStatus) => s.replace("_", " ");
const STATUS_HI: Record<TrackStatus, string> = {
  not_started: "प्रारंभ नहीं",
  in_progress: "प्रगति पर",
  on_hold: "रोका गया",
  delayed: "विलंबित",
  completed: "पूर्ण",
};

type Editing = { work_key: string; work_id?: string; task_id?: string; names: { project?: string; subproject?: string; work?: string }; st: StatusRow | null; title: string } | null;

export function TrackerClient({ projects, readOnly = false }: { projects: TrackerProject[]; readOnly?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [statusF, setStatusF] = useState<TrackStatus | "">("");
  const [showFilters, setShowFilters] = useState(false);
  const advActive = statusF ? 1 : 0;
  const { lang } = useLang();
  const isHi = lang === "hi";
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  const needle = q.trim().toLowerCase();
  const matchStatus = (st: StatusRow | null) => !statusF || (st?.status ?? "not_started") === statusF;
  const filteredProjects = projects
    .map((p) => {
      const projHit = !needle || p.name.toLowerCase().includes(needle);
      const subs = p.subprojects
        .map((sp) => {
          const spHit = projHit || sp.name.toLowerCase().includes(needle);
          const works = sp.works.filter((w) => (spHit || w.name.toLowerCase().includes(needle)) && matchStatus(w.st));
          return { ...sp, works };
        })
        .filter((sp) => sp.works.length > 0 || (!statusF && (projHit || sp.name.toLowerCase().includes(needle))));
      const tasks = p.tasks.filter((t) => (projHit || t.name.toLowerCase().includes(needle)) && matchStatus(t.st));
      return { ...p, subprojects: subs, tasks };
    })
    .filter((p) => p.subprojects.length > 0 || p.tasks.length > 0 || (!statusF && (!needle || p.name.toLowerCase().includes(needle))));

  function StatusChip({ st }: { st: StatusRow | null }) {
    const s = st?.status ?? "not_started";
    return <Badge className={STATUS_STYLE[s]}>{label(s)}{st && st.percent ? ` · ${st.percent}%` : ""}</Badge>;
  }

  async function newTask(projectId: string) {
    const name = await prompt({ title: "New task", label: "Task name", placeholder: "e.g. Nursery raising" }); if (!name) return;
    try { await addTask(projectId, name); toast.success("Task added"); router.refresh(); } catch (e: any) { toast.error(e.message); }
  }
  async function rmTask(id: string) {
    const ok = await confirm({ title: "Delete this task?", confirmText: "Delete", danger: true });
    if (!ok) return;
    try { await deleteTask(id); toast.success("Task deleted"); router.refresh(); } catch (e: any) { toast.error(e.message); }
  }

  async function save(status: TrackStatus, percent: number, reason: string) {
    if (!editing) return;
    setBusy(true);
    try {
      await setWorkStatus({
        work_key: editing.work_key, work_id: editing.work_id ?? null, task_id: editing.task_id ?? null,
        project_name: editing.names.project ?? null, subproject_name: editing.names.subproject ?? null, work_name: editing.names.work ?? null,
        status, percent, reason,
      });
      setEditing(null); toast.success("Status updated"); router.refresh();
    } catch (e: any) { toast.error(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      <div className="mb-4 flex items-center gap-2">
        <Input
          placeholder={isHi ? "परियोजना, उप-परियोजना, कार्य खोजें…" : "Search project, subproject, work, task…"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          className="min-w-0 flex-1"
        />
        <button
          type="button"
          onClick={() => setShowFilters((s) => !s)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${
            showFilters || advActive ? "border-forest bg-forest-tint text-forest-dark" : "border-black/10 bg-white text-black/70 hover:bg-forest-tint"
          }`}
        >
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isHi ? "फ़िल्टर" : "Filters"}{advActive ? ` (${advActive})` : ""}
        </button>
        {Boolean(q || advActive) && (
          <button onClick={() => { setQ(""); setStatusF(""); }} className="shrink-0 text-xs font-semibold text-forest hover:underline">{isHi ? "साफ़ करें" : "Clear"}</button>
        )}
      </div>

      {showFilters && (
        <div
          className="fixed inset-0 z-[55] grid place-items-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => setShowFilters(false)}
        >
          <Card
            className="w-full max-w-md space-y-4 p-5 shadow-2xl"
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
            <div>
              <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "कार्य स्थिति" : "Work status"}</div>
              <Select value={statusF} onChange={(e) => setStatusF(e.target.value as TrackStatus | "")}>
                <option value="">{isHi ? "सभी स्थितियां" : "All statuses"}</option>
                {STATUSES.map((s) => <option key={s} value={s}>{isHi ? STATUS_HI[s] : label(s)}</option>)}
              </Select>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              {advActive > 0 && <Button type="button" variant="ghost" onClick={() => setStatusF("")}>{isHi ? "रीसेट" : "Reset"}</Button>}
              <Button type="button" onClick={() => setShowFilters(false)}>{isHi ? "हो गया" : "Done"}</Button>
            </div>
          </Card>
        </div>
      )}

      {filteredProjects.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No matching projects or works.</Card>
      ) : (
        <div className="space-y-3">
          {filteredProjects.map((p) => (
            <Card key={p.id} className="overflow-hidden">
              <div className="flex items-start gap-2.5 p-3.5 md:items-center md:px-4 md:py-3">
                <button onClick={() => toggle(p.id)} className="mt-0.5 shrink-0 text-forest md:mt-0" aria-label={open[p.id] ? "Collapse" : "Expand"}>
                  {open[p.id] ? "▾" : "▸"}
                </button>
                <div className="min-w-0 flex-1 cursor-pointer text-sm font-bold leading-snug text-forest-dark md:text-base" onClick={() => toggle(p.id)}>
                  {p.name}
                </div>
                {!readOnly && (
                  <Button size="sm" variant="outline" onClick={() => newTask(p.id)} className="inline-flex shrink-0 items-center gap-1">
                    <Plus className="h-3.5 w-3.5" /> Task
                  </Button>
                )}
              </div>
              {open[p.id] && (
                <div className="border-t border-black/5 bg-black/[.015] px-3 py-2 md:px-4">
                  {p.subprojects.map((sp) => (
                    <div key={sp.id} className="mb-2">
                      <div className="text-xs font-bold text-black/50">{sp.name}</div>
                      {sp.works.map((w) => (
                        <Row key={w.id} name={w.name} st={w.st} readOnly={readOnly}
                          onSet={() => setEditing({ work_key: w.id, work_id: w.id, names: { project: p.name, subproject: sp.name, work: w.name }, st: w.st, title: w.name })}
                          chip={<StatusChip st={w.st} />} />
                      ))}
                      {sp.works.length === 0 && <div className="py-1 text-xs text-black/30">No works.</div>}
                    </div>
                  ))}
                  {p.tasks.length > 0 && (
                    <div className="mb-1">
                      <div className="flex items-center gap-1 text-xs font-bold text-black/50">
                        <Bookmark className="h-3.5 w-3.5" /> Individual tasks
                      </div>
                      {p.tasks.map((t) => (
                        <Row key={t.id} name={t.name} st={t.st} readOnly={readOnly}
                          onSet={() => setEditing({ work_key: "task:" + t.id, task_id: t.id, names: { project: p.name, work: t.name }, st: t.st, title: t.name })}
                          chip={<StatusChip st={t.st} />}
                          onDelete={() => rmTask(t.id)} />
                      ))}
                    </div>
                  )}
                </div>
              )}
            </Card>
          ))}
        </div>
      )}

      {editing && (
        <StatusModal editing={editing} busy={busy} onClose={() => setEditing(null)} onSave={save} />
      )}
    </div>
  );
}

function Row({ name, st, onSet, chip, onDelete, readOnly }: { name: string; st: StatusRow | null; onSet: () => void; chip: React.ReactNode; onDelete?: () => void; readOnly?: boolean }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-black/5 py-2">
      <div className="min-w-0 flex-1 text-xs leading-snug sm:text-sm">
        {name}{st?.reason ? <span className="text-red-500"> · {st.reason}</span> : ""}
      </div>
      <div className="flex shrink-0 items-center gap-1.5">
        {chip}
        {!readOnly && <Button size="sm" variant="ghost" onClick={onSet}>Set</Button>}
        {!readOnly && onDelete && <button className="px-1 text-red-400 hover:text-red-600" onClick={onDelete}>✕</button>}
      </div>
    </div>
  );
}

function StatusModal({ editing, busy, onClose, onSave }: { editing: NonNullable<Editing>; busy: boolean; onClose: () => void; onSave: (s: TrackStatus, p: number, r: string) => void }) {
  const [status, setStatus] = useState<TrackStatus>(editing.st?.status ?? "not_started");
  const [percent, setPercent] = useState<number>(editing.st?.percent ?? 0);
  const [reason, setReason] = useState<string>(editing.st?.reason ?? "");
  return (
    <Modal open onClose={onClose} title={`Update: ${editing.title}`}>
      <div className="space-y-3">
        <Field label="Status">
          <Select value={status} onChange={(e) => setStatus(e.target.value as TrackStatus)}>
            {STATUSES.map((s) => <option key={s} value={s}>{label(s)}</option>)}
          </Select>
        </Field>
        <Field label={`Progress: ${percent}%`}>
          <input type="range" min={0} max={100} step={5} value={percent} onChange={(e) => setPercent(parseInt(e.target.value))} className="w-full" />
        </Field>
        <Field label="Reason / blocker (optional)"><Input value={reason} onChange={(e) => setReason(e.target.value)} /></Field>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={() => onSave(status, percent, reason)}>{busy ? "Saving…" : "Save"}</Button>
        </div>
      </div>
    </Modal>
  );
}
