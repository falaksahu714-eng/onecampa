"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast, usePrompt } from "@/components/feedback";
import { useLang } from "@/lib/lang";
import { addBeat, addCircle, addCompartment, bulkAddCompartments, deleteBeat, deleteCircle, deleteCompartment } from "@/app/(app)/admin/areas/actions";

interface Circle { id: string; name: string; }
interface Beat { id: string; name: string; circles: Circle[]; }
interface Compartment { id: string; number: string; ctype: string; }
export interface RangeNode { id: string; name: string; sub_division: string; beats: Beat[]; compartments: Compartment[]; }

const TYPE_STYLE: Record<string, string> = { RF: "bg-green-100 text-green-800", PF: "bg-amber-100 text-amber-800", OA: "bg-blue-100 text-blue-800" };

export function AreasClient({ ranges }: { ranges: RangeNode[] }) {
  const router = useRouter();
  const toast = useToast();
  const prompt = usePrompt();
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [bulk, setBulk] = useState<RangeNode | null>(null);
  const [q, setQ] = useState("");
  const { lang } = useLang();
  const isHi = lang === "hi";
  const needle = q.trim().toLowerCase();
  const filtered = needle
    ? ranges.filter((r) =>
        [
          r.name,
          r.sub_division,
          ...r.beats.flatMap((b) => [b.name, ...b.circles.map((c) => c.name)]),
          ...r.compartments.map((c) => `${c.ctype} ${c.number}`),
        ]
          .join(" ")
          .toLowerCase()
          .includes(needle)
      )
    : ranges;
  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));
  const refresh = () => router.refresh();
  const wrap = async (fn: () => Promise<any>) => { try { await fn(); refresh(); } catch (e: any) { toast.error(e.message); } };
  async function addBeatPrompt(rangeId: string) {
    const n = await prompt({ title: "New beat", label: "Beat name" }); if (n) wrap(() => addBeat(rangeId, n));
  }
  async function addCirclePrompt(beatId: string) {
    const n = await prompt({ title: "New circle", label: "Circle name" }); if (n) wrap(() => addCircle(beatId, n));
  }
  async function addCompartmentPrompt(rangeId: string) {
    const num = await prompt({ title: "Add compartment", label: "Compartment number", placeholder: "e.g. 47" }); if (!num) return;
    const type = (await prompt({ title: "Compartment type", label: "RF / PF / OA", defaultValue: "RF" }) || "RF").toUpperCase();
    wrap(() => addCompartment(rangeId, null, num, type, null));
  }

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      <div className="mb-4">
        <Input
          placeholder={isHi ? "परिक्षेत्र, उप-वनमंडल, बीट, परिसर, कक्ष खोजें…" : "Search range, sub-division, beat, circle, compartment…"}
          value={q}
          onChange={(e) => setQ(e.target.value)}
        />
      </div>

      <div className="space-y-3">
        {filtered.length === 0 ? (
          <Card className="p-8 text-center text-sm text-black/40">No areas match.</Card>
        ) : filtered.map((r) => (
          <Card key={r.id} className="overflow-hidden">
            <div className="flex flex-col gap-2.5 p-3.5 md:flex-row md:items-center md:gap-2 md:px-4 md:py-3">
              <div className="flex min-w-0 flex-1 items-start gap-2 md:items-center">
                <button onClick={() => toggle(r.id)} className="mt-0.5 shrink-0 text-forest md:mt-0" aria-label={open[r.id] ? "Collapse" : "Expand"}>
                  {open[r.id] ? "▾" : "▸"}
                </button>
                <div className="min-w-0 flex-1 cursor-pointer" onClick={() => toggle(r.id)}>
                  <div className="truncate font-bold text-forest-dark">{r.name}</div>
                  <div className="text-xs text-black/45">{r.sub_division} · {r.beats.length} beats · {r.compartments.length} compartments</div>
                </div>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                <Button size="sm" variant="outline" onClick={() => setBulk(r)}>⇪ Bulk compartments</Button>
                <Button size="sm" variant="ghost" onClick={() => addBeatPrompt(r.id)}>＋ Beat</Button>
              </div>
            </div>

            {open[r.id] && (
              <div className="border-t border-black/5 bg-black/[.015] px-4 py-2">
                {r.beats.map((b) => (
                  <div key={b.id} className="mb-2 rounded-lg bg-white p-2 shadow-sm">
                    <div className="flex items-center gap-2">
                      <div className="flex-1 text-sm font-semibold">{b.name} <span className="text-xs font-normal text-black/40">· {b.circles.length} circles</span></div>
                      <Button size="sm" variant="ghost" onClick={() => addCirclePrompt(b.id)}>＋ Circle</Button>
                      <button className="text-red-400" onClick={() => wrap(() => deleteBeat(b.id))}>✕</button>
                    </div>
                    {b.circles.length > 0 && (
                      <div className="ml-3 mt-1 flex flex-wrap gap-1">
                        {b.circles.map((c) => (
                          <span key={c.id} className="inline-flex items-center gap-1 rounded bg-forest-tint px-2 py-0.5 text-xs">
                            {c.name}<button className="text-red-400" onClick={() => wrap(() => deleteCircle(c.id))}>✕</button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <div className="mt-2">
                  <div className="mb-1 flex items-center gap-2 text-xs font-bold text-black/50">
                    Compartments ({r.compartments.length})
                    <button className="font-semibold text-forest" onClick={() => addCompartmentPrompt(r.id)}>＋ Add</button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {r.compartments.map((c) => (
                      <span key={c.id} className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] ${TYPE_STYLE[c.ctype] ?? "bg-gray-100"}`}>
                        {c.ctype} {c.number}<button className="text-black/40 hover:text-red-500" onClick={() => wrap(() => deleteCompartment(c.id))}>✕</button>
                      </span>
                    ))}
                    {r.compartments.length === 0 && <span className="text-xs text-black/30">None yet — use Bulk compartments.</span>}
                  </div>
                </div>
              </div>
            )}
          </Card>
        ))}
      </div>

      {bulk && <BulkModal range={bulk} onClose={() => setBulk(null)} onDone={() => { setBulk(null); refresh(); }} />}
    </div>
  );
}

function BulkModal({ range, onClose, onDone }: { range: RangeNode; onClose: () => void; onDone: () => void }) {
  const toast = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  async function go() {
    setBusy(true);
    try { const n = await bulkAddCompartments(range.id, text); toast.success(`Added ${n} compartments to ${range.name}.`); onDone(); }
    catch (e: any) { toast.error(e.message); setBusy(false); }
  }
  return (
    <Modal open onClose={onClose} title={`Bulk add compartments · ${range.name}`}>
      <div className="space-y-3">
        <p className="text-xs text-black/50">One compartment per line, as <code>TYPE NUMBER</code>. Example:</p>
        <pre className="rounded bg-black/[.04] p-2 text-xs">RF 47{"\n"}PF 312{"\n"}OA OA/01</pre>
        <textarea className="h-40 w-full rounded-lg border border-black/10 p-2 font-mono text-xs" value={text} onChange={(e) => setText(e.target.value)} placeholder="RF 47&#10;PF 312" />
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>Cancel</Button>
          <Button onClick={go} disabled={busy || !text.trim()}>{busy ? "Adding…" : "Add compartments"}</Button>
        </div>
      </div>
    </Modal>
  );
}
