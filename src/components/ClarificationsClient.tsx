"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { Plus } from "lucide-react";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useLang } from "@/lib/lang";
import { CLARIFY_AUDIENCES } from "@/lib/clarify";
import { createClarification, postReply, setResolved } from "@/app/(app)/clarifications/actions";

export interface ThreadMsg { id: string; body: string; created_at: string; sender_name: string; mine: boolean }
export interface ThreadVM {
  id: string; subject: string; status: string; audience: string[];
  project_id: string | null; project_name: string | null;
  created_by_name: string; created_at: string; updated_at: string;
  canPost: boolean; messages: ThreadMsg[];
}

const AUD_LABEL: Record<string, string> = Object.fromEntries(CLARIFY_AUDIENCES.map((a) => [a.value, a.label]));
const when = (s: string) => new Date(s).toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" });
const STATUS_BADGE: Record<string, string> = {
  open: "bg-amber-100 text-amber-800", answered: "bg-blue-100 text-blue-800", resolved: "bg-green-100 text-green-800",
};

export function ClarificationsClient({
  threads, projects, canCreate, preselectProject, preselectSubject = null,
}: { threads: ThreadVM[]; projects: { id: string; name: string }[]; canCreate: boolean; preselectProject: string | null; preselectSubject?: string | null }) {
  const router = useRouter();
  const { lang } = useLang();
  const isHi = lang === "hi";
  const [selId, setSelId] = useState<string | null>(threads[0]?.id ?? null);
  const [showNew, setShowNew] = useState((!!preselectProject || !!preselectSubject) && canCreate);
  const [reply, setReply] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // optimistic messages, keyed by thread id, cleared once the server data catches up
  const [pending, setPending] = useState<Record<string, ThreadMsg[]>>({});
  const tmpId = useRef(0);
  const bottomRef = useRef<HTMLDivElement>(null);

  // thread-list search + status filter
  const [tq, setTq] = useState("");
  const [tStatus, setTStatus] = useState<"all" | "open" | "answered" | "resolved">("all");

  const selected = useMemo(() => threads.find((t) => t.id === selId) ?? null, [threads, selId]);
  const selPending = selected ? pending[selected.id] ?? [] : [];

  const shownThreads = useMemo(() => {
    const q = tq.trim().toLowerCase();
    return threads.filter((t) =>
      (tStatus === "all" || t.status === tStatus) &&
      (!q || (t.subject + " " + (t.project_name ?? "")).toLowerCase().includes(q))
    );
  }, [threads, tq, tStatus]);

  // once the selected thread's server messages change (after a refresh), drop its optimistic bubbles
  useEffect(() => {
    if (!selected) return;
    setPending((p) => (p[selected.id]?.length ? { ...p, [selected.id]: [] } : p));
  }, [selected?.id, selected?.messages.length]);

  // keep the conversation pinned to the latest message
  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [selected?.id, selected?.messages.length, selPending.length]);

  async function send() {
    if (!selected || !reply.trim() || busy) return;
    const body = reply.trim();
    const tid = selected.id;
    const temp: ThreadMsg = {
      id: `temp-${tmpId.current++}`, body, created_at: new Date().toISOString(), sender_name: "You", mine: true,
    };
    setPending((p) => ({ ...p, [tid]: [...(p[tid] ?? []), temp] }));
    setReply(""); setErr(null); setBusy(true);
    const res = await postReply(tid, body);
    setBusy(false);
    if (!res.ok) {
      setPending((p) => ({ ...p, [tid]: (p[tid] ?? []).filter((m) => m.id !== temp.id) }));
      setErr(res.error || "Couldn't send — try again."); setReply(body);
      return;
    }
    router.refresh();
  }
  async function toggleResolved(t: ThreadVM) {
    setBusy(true); setErr(null);
    const res = await setResolved(t.id, t.status !== "resolved");
    setBusy(false);
    if (!res.ok) { setErr(res.error || "Couldn't update status."); return; }
    router.refresh();
  }

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      {canCreate && (
        <div className="mb-4">
          <Button onClick={() => setShowNew(true)} className="inline-flex w-full items-center justify-center gap-1.5 py-2.5 sm:w-auto">
            <Plus className="h-4 w-4" /> {isHi ? "नया स्पष्टीकरण" : "New clarification"}
          </Button>
        </div>
      )}

      {threads.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">
          {isHi ? "अभी आपके लिए कोई स्पष्टीकरण उपलब्ध नहीं है।" : "No clarifications visible to you yet."}
        </Card>
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[320px_1fr]">
          {/* thread list */}
          <div className="space-y-2">
            <Input placeholder={isHi ? "विषय खोजें…" : "Search threads…"} value={tq} onChange={(e) => setTq(e.target.value)} />
            <div className="flex gap-1">
              {(["all", "open", "answered", "resolved"] as const).map((s) => (
                <button key={s} onClick={() => setTStatus(s)}
                  className={`rounded-lg px-2.5 py-1 text-xs font-semibold capitalize transition ${tStatus === s ? "bg-forest text-white" : "bg-white text-black/55 hover:bg-forest-tint"}`}>
                  {isHi ? ({ all: "सभी", open: "खुला", answered: "उत्तरित", resolved: "हल" }[s]) : s}
                </button>
              ))}
            </div>
            {shownThreads.length === 0 ? (
              <div className="rounded-xl border border-dashed border-black/10 p-6 text-center text-xs text-black/40">No matching threads.</div>
            ) : shownThreads.map((t) => (
              <button key={t.id} onClick={() => { setSelId(t.id); setErr(null); }}
                className={`w-full rounded-xl border p-3 text-left transition ${selId === t.id ? "border-forest bg-forest-tint" : "border-black/5 bg-white hover:bg-black/[.02]"}`}>
                <div className="flex items-center gap-2">
                  <span className="flex-1 truncate font-semibold text-forest-dark">{t.subject}</span>
                  <Badge className={STATUS_BADGE[t.status] ?? "bg-black/5 text-black/60"}>{t.status}</Badge>
                </div>
                <div className="mt-0.5 truncate text-xs text-black/50">
                  {t.project_name ? `📁 ${t.project_name}` : "🗨 General"} · {t.messages.length} msg · {when(t.updated_at)}
                </div>
              </button>
            ))}
          </div>

          {/* thread detail */}
          {selected ? (
            <Card className="flex min-h-[60vh] flex-col p-0">
              <div className="flex flex-wrap items-center gap-2 border-b border-black/5 px-4 py-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate font-bold text-forest-dark">{selected.subject}</div>
                  <div className="truncate text-xs text-black/50">
                    {selected.project_name ? `📁 ${selected.project_name}` : "🗨 General"} · by {selected.created_by_name}
                  </div>
                </div>
                <div className="flex items-center gap-1">
                  <Badge className={STATUS_BADGE[selected.status] ?? "bg-black/5 text-black/60"}>{selected.status}</Badge>
                  {selected.audience.map((a) => <Badge key={a} className="bg-black/5 text-black/60">{AUD_LABEL[a] ?? a}</Badge>)}
                </div>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => toggleResolved(selected)}>
                  {selected.status === "resolved" ? "Reopen" : "Mark resolved"}
                </Button>
              </div>

              <div className="flex-1 space-y-3 overflow-y-auto px-4 py-4">
                {selected.messages.length === 0 && selPending.length === 0 && (
                  <div className="grid h-full place-items-center text-sm text-black/35">No messages yet — start the conversation.</div>
                )}
                {[...selected.messages, ...selPending].map((m) => {
                  const sending = m.id.startsWith("temp-");
                  return (
                    <div key={m.id} className={`flex ${m.mine ? "justify-end" : "justify-start"}`}>
                      <div className={`max-w-[75%] rounded-2xl px-3.5 py-2 text-sm ${m.mine ? "bg-forest text-white" : "bg-black/[.05] text-black"} ${sending ? "opacity-60" : ""}`}>
                        {!m.mine && <div className="mb-0.5 text-[11px] font-semibold text-forest-dark">{m.sender_name}</div>}
                        <div className="whitespace-pre-wrap break-words">{m.body}</div>
                        <div className={`mt-0.5 text-[10px] ${m.mine ? "text-white/60" : "text-black/40"}`}>{sending ? "sending…" : when(m.created_at)}</div>
                      </div>
                    </div>
                  );
                })}
                <div ref={bottomRef} />
              </div>

              {err && <div className="mx-4 mb-1 rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{err}</div>}

              {selected.canPost ? (
                <div className="flex items-end gap-2 border-t border-black/5 px-4 py-3">
                  <textarea value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…  (Enter to send, Shift+Enter for a new line)" rows={1}
                    className="max-h-32 min-h-[40px] w-full resize-none rounded-lg border border-black/10 bg-white px-3 py-2 text-sm outline-none focus:border-forest focus:ring-2 focus:ring-forest/20"
                    onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(); } }} />
                  <Button disabled={busy || !reply.trim()} onClick={send}>{busy ? "Sending…" : "Send"}</Button>
                </div>
              ) : (
                <div className="border-t border-black/5 px-4 py-3 text-center text-xs text-black/40">Read-only — you cannot reply to this thread.</div>
              )}
            </Card>
          ) : (
            <Card className="grid place-items-center p-10 text-sm text-black/40">Select a thread.</Card>
          )}
        </div>
      )}

      {showNew && (
        <NewThread projects={projects} preselectProject={preselectProject} preselectSubject={preselectSubject} busy={busy} setBusy={setBusy}
          onClose={() => setShowNew(false)} onDone={(id) => { setShowNew(false); setSelId(id); router.refresh(); }} />
      )}
    </div>
  );
}

function NewThread({
  projects, preselectProject, preselectSubject, busy, setBusy, onClose, onDone,
}: { projects: { id: string; name: string }[]; preselectProject: string | null; preselectSubject?: string | null; busy: boolean; setBusy: (b: boolean) => void; onClose: () => void; onDone: (id: string) => void }) {
  const [projectId, setProjectId] = useState(preselectProject ?? "");
  const [subject, setSubject] = useState(preselectSubject ?? "");
  const [body, setBody] = useState("");
  const [aud, setAud] = useState<Set<string>>(new Set(["dfo", "range", "admin"]));
  const [nErr, setNErr] = useState<string | null>(null);

  function toggle(v: string) {
    setAud((prev) => { const n = new Set(prev); n.has(v) ? n.delete(v) : n.add(v); return n; });
  }
  async function submit() {
    if (!subject.trim()) { setNErr("Subject is required."); return; }
    if (!body.trim()) { setNErr("Message is required."); return; }
    if (aud.size === 0) { setNErr("Choose at least one audience."); return; }
    setNErr(null); setBusy(true);
    const res = await createClarification({ project_id: projectId || null, subject, audience: [...aud], body });
    setBusy(false);
    if (!res.ok) { setNErr(res.error || "Couldn't start the thread."); return; }
    onDone(res.data!);
  }
  return (
    <Modal open onClose={onClose} title="New clarification" wide>
      <div className="space-y-3">
        <Field label="About">
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">🗨 General (division-wide)</option>
            {projects.map((p) => <option key={p.id} value={p.id}>📁 {p.name}</option>)}
          </Select>
        </Field>
        <Field label="Subject *"><Input value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Clarify sanctioned qty for plantation work" /></Field>
        <div>
          <div className="mb-1 text-sm font-semibold text-black/60">Who can see this?</div>
          <div className="flex flex-wrap gap-2">
            {CLARIFY_AUDIENCES.map((a) => (
              <button key={a.value} type="button" onClick={() => toggle(a.value)}
                className={`rounded-full px-3 py-1.5 text-sm font-semibold transition ${aud.has(a.value) ? "bg-forest text-white" : "bg-black/5 text-black/50 hover:bg-forest-tint"}`}>
                {aud.has(a.value) ? "✓ " : ""}{a.label}
              </button>
            ))}
          </div>
          <p className="mt-1 text-xs text-black/40">The author and the project’s own range officers can always see it.</p>
        </div>
        <Field label="Message *">
          <textarea value={body} onChange={(e) => setBody(e.target.value)} rows={4}
            className="w-full rounded-xl border border-black/10 px-3 py-2 text-sm outline-none focus:border-forest" placeholder="Type your question…" />
        </Field>
        {nErr && <div className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-700">{nErr}</div>}
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button disabled={busy} onClick={submit}>{busy ? "Sending…" : "Start thread"}</Button>
        </div>
      </div>
    </Modal>
  );
}
