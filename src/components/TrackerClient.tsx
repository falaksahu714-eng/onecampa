"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast, useConfirm, usePrompt } from "@/components/feedback";
import type { TrackStatus } from "@/lib/types";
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

type Editing = { work_key: string; work_id?: string; task_id?: string; names: { project?: string; subproject?: string; work?: string }; st: StatusRow | null; title: string } | null;

export function TrackerClient({ projects, readOnly = false }: { projects: TrackerProject[]; readOnly?: boolean }) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const prompt = usePrompt();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [editing, setEditing] = useState<Editing>(null);
  const [busy, setBusy] = useState(false);
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));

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
    <div className="p-6">
      <header className="mb-5">
        <h1 className="text-2xl font-extrabold text-forest-dark">Work Tracker</h1>
        <p className="text-sm text-black/50">Coupe → subproject → work · execution status</p>
      </header>

      {projects.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No projects to track yet.</Card>
      ) : (
        <div className="space-y-3">
          {projects.map((p) => (
            <Card key={p.id} className="overflow-hidden">
              <div className="flex items-center gap-2 px-4 py-3">
                <button onClick={() => toggle(p.id)} className="text-forest">{open[p.id] ? "▾" : "▸"}</button>
                <div className="flex-1 cursor-pointer font-bold text-forest-dark" onClick={() => toggle(p.id)}>{p.name}</div>
                {!readOnly && <Button size="sm" variant="outline" onClick={() => newTask(p.id)}>＋ Task</Button>}
              </div>
              {open[p.id] && (
                <div className="border-t border-black/5 bg-black/[.015] px-4 py-2">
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
                      <div className="text-xs font-bold text-black/50">🔖 Individual tasks</div>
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
    <div className="flex items-center gap-2 border-t border-black/5 py-1.5">
      <div className="flex-1 text-sm">{name}{st?.reason ? <span className="text-red-500"> · {st.reason}</span> : ""}</div>
      {chip}
      {!readOnly && <Button size="sm" variant="ghost" onClick={onSet}>Set</Button>}
      {!readOnly && onDelete && <button className="text-red-400" onClick={onDelete}>✕</button>}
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
