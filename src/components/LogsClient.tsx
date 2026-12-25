"use client";

import { useMemo, useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Button, Card, Input, Select } from "@/components/ui";
import { useLang } from "@/lib/lang";

export interface AuditRow {
  id: string;
  actor_name: string | null;
  action: string;
  entity_type: string;
  entity_id: string | null;
  entity_name: string | null;
  changes: any;
  metadata: any;
  created_at: string;
}

const COLOR: Record<string, string> = {
  voucher: "bg-blue-100 text-blue-800",
  project: "bg-forest-tint text-forest-dark",
  subproject: "bg-emerald-100 text-emerald-800",
  work: "bg-amber-100 text-amber-800",
  pdf_import: "bg-purple-100 text-purple-800",
};
const label = (a: string) => a.replace(/_/g, " ");

function Details({ r }: { r: AuditRow }) {
  if (r.changes?.old && r.changes?.new) {
    const keys = Array.from(new Set([...Object.keys(r.changes.old || {}), ...Object.keys(r.changes.new || {})]));
    const diffs = keys.filter((k) => JSON.stringify(r.changes.old?.[k]) !== JSON.stringify(r.changes.new?.[k]));
    if (!diffs.length) return <span className="text-black/35">—</span>;
    return (
      <div className="space-y-0.5">
        {diffs.map((k) => (
          <div key={k} className="text-[11px]">
            <span className="font-semibold">{k}:</span>{" "}
            <span className="text-red-600 line-through">{String(r.changes.old?.[k] ?? "∅")}</span>{" → "}
            <span className="text-forest-dark">{String(r.changes.new?.[k] ?? "∅")}</span>
          </div>
        ))}
      </div>
    );
  }
  if (r.metadata && Object.keys(r.metadata).length) {
    return <div className="text-[11px] text-black/55">{Object.entries(r.metadata).map(([k, val]) => `${k}: ${val}`).join(" · ")}</div>;
  }
  return <span className="text-black/35">—</span>;
}

export function LogsClient({ rows }: { rows: AuditRow[] }) {
  const [q, setQ] = useState("");
  const [entity, setEntity] = useState("");
  const [action, setAction] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const advActive = [action, entity].filter(Boolean).length;
  const { lang } = useLang();
  const isHi = lang === "hi";

  const actions = useMemo(() => Array.from(new Set(rows.map((r) => r.action))).sort(), [rows]);
  const entities = useMemo(() => Array.from(new Set(rows.map((r) => r.entity_type))).sort(), [rows]);

  const list = useMemo(() => {
    let out = rows;
    if (entity) out = out.filter((r) => r.entity_type === entity);
    if (action) out = out.filter((r) => r.action === action);
    if (q.trim()) {
      const s = q.toLowerCase();
      out = out.filter((r) => `${r.actor_name ?? ""} ${r.entity_name ?? ""} ${r.action}`.toLowerCase().includes(s));
    }
    return out;
  }, [rows, q, entity, action]);

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      <div className="mb-4 flex items-center gap-2">
        <Input placeholder={isHi ? "उपयोगकर्ता, श्रेणी, गतिविधि खोजें…" : "Search actor, entity, action…"} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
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
          <button onClick={() => { setQ(""); setEntity(""); setAction(""); }} className="shrink-0 text-xs font-semibold text-forest hover:underline">{isHi ? "साफ़ करें" : "Clear"}</button>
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

            <div className="space-y-3">
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "गतिविधि" : "Action"}</div>
                <Select value={action} onChange={(e) => setAction(e.target.value)}>
                  <option value="">{isHi ? "सभी गतिविधियां" : "All actions"}</option>
                  {actions.map((a) => <option key={a} value={a}>{label(a)}</option>)}
                </Select>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "श्रेणी" : "Entity"}</div>
                <Select value={entity} onChange={(e) => setEntity(e.target.value)}>
                  <option value="">{isHi ? "सभी श्रेणियां" : "All entities"}</option>
                  {entities.map((e) => <option key={e} value={e}>{e}</option>)}
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {advActive > 0 && (
                <Button type="button" variant="ghost" onClick={() => { setAction(""); setEntity(""); }}>
                  {isHi ? "रीसेट" : "Reset"}
                </Button>
              )}
              <Button type="button" onClick={() => setShowFilters(false)}>{isHi ? "हो गया" : "Done"}</Button>
            </div>
          </Card>
        </div>
      )}

      {list.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No matching activity.</Card>
      ) : (
        <>
          {/* Mobile card list */}
          <div className="space-y-2.5 md:hidden">
            {list.map((r) => (
              <Card key={r.id} className="space-y-1.5 p-3.5">
                <div className="flex items-center justify-between gap-2">
                  <span className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${COLOR[r.entity_type] ?? "bg-gray-100 text-gray-600"}`}>
                    {label(r.action)}
                  </span>
                  <span className="text-[11px] tabular-nums text-black/45">
                    {new Date(r.created_at).toLocaleString("en-IN")}
                  </span>
                </div>
                <div className="text-sm font-semibold text-forest-dark">{r.entity_name ?? "—"}</div>
                <div className="text-xs text-black/55">By {r.actor_name ?? "—"}</div>
                <Details r={r} />
              </Card>
            ))}
          </div>

          {/* Desktop table */}
          <Card className="hidden overflow-x-auto p-0 md:block">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-black/10 bg-black/[0.02] text-left text-xs text-black/50">
                  <th className="px-3 py-2">When</th>
                  <th className="px-3 py-2">Actor</th>
                  <th className="px-3 py-2">Action</th>
                  <th className="px-3 py-2">Entity</th>
                  <th className="px-3 py-2">Details</th>
                </tr>
              </thead>
              <tbody>
                {list.map((r) => (
                  <tr key={r.id} className="border-b border-black/5 align-top">
                    <td className="whitespace-nowrap px-3 py-2 text-[11px] text-black/50">{new Date(r.created_at).toLocaleString("en-IN")}</td>
                    <td className="px-3 py-2 text-[12px] font-medium">{r.actor_name ?? "—"}</td>
                    <td className="px-3 py-2">
                      <span className={`rounded px-2 py-0.5 text-[11px] font-semibold capitalize ${COLOR[r.entity_type] ?? "bg-gray-100 text-gray-600"}`}>{label(r.action)}</span>
                    </td>
                    <td className="px-3 py-2 text-[12px]">{r.entity_name ?? "—"}</td>
                    <td className="px-3 py-2"><Details r={r} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        </>
      )}
    </div>
  );
}
