"use client";

import { useState } from "react";
import { SlidersHorizontal } from "lucide-react";
import { Badge, Button, Card, Input, Select } from "@/components/ui";
import { fmtL } from "@/lib/utils";
import { useLang } from "@/lib/lang";

export interface CompartmentRangeAgg {
  id: string;
  name: string;
  compartments: { number: string; ctype: string; area_ha: number | null }[];
  area: number;
  projects: number;
  works: number;
  sanctioned: number;
  disbursed: number;
  status: Record<string, number>;
}

const CTYPE_LABEL: Record<string, string> = {
  RF: "Reserved (RF)",
  PF: "Protected (PF)",
  OA: "Other (OA)",
};

const STATUS_STYLE: Record<string, string> = {
  completed: "bg-green-100 text-green-800",
  in_progress: "bg-blue-100 text-blue-800",
  on_hold: "bg-amber-100 text-amber-800",
  delayed: "bg-red-100 text-red-800",
};

export function CompartmentsClient({ rangeAggs }: { rangeAggs: CompartmentRangeAgg[] }) {
  const [q, setQ] = useState("");
  const [rangeF, setRangeF] = useState("");
  const [ctypeF, setCtypeF] = useState("");
  const [showFilters, setShowFilters] = useState(false);
  const { lang } = useLang();
  const isHi = lang === "hi";

  const advActive = [rangeF, ctypeF].filter(Boolean).length;
  const needle = q.trim().toLowerCase();

  const filtered = rangeAggs
    .filter((a) => !rangeF || a.id === rangeF)
    .map((a) => {
      const rangeHit = !needle || a.name.toLowerCase().includes(needle);
      const comps = a.compartments.filter((c) => {
        const typeOk = !ctypeF || c.ctype === ctypeF;
        const textOk = rangeHit || c.number.toLowerCase().includes(needle) || c.ctype.toLowerCase().includes(needle);
        return typeOk && textOk;
      });
      return { ...a, compartments: comps };
    })
    .filter((a) => a.compartments.length > 0 || (!needle && !ctypeF));

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      <div className="mb-4 flex items-center gap-2">
        <Input
          placeholder={isHi ? "परिक्षेत्र या कक्ष क्रमांक खोजें…" : "Search range or compartment no…"}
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
          <button onClick={() => { setQ(""); setRangeF(""); setCtypeF(""); }} className="shrink-0 text-xs font-semibold text-forest hover:underline">
            {isHi ? "साफ़ करें" : "Clear"}
          </button>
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
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "परिक्षेत्र" : "Range"}</div>
                <Select value={rangeF} onChange={(e) => setRangeF(e.target.value)}>
                  <option value="">{isHi ? "सभी परिक्षेत्र" : "All ranges"}</option>
                  {rangeAggs.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}
                </Select>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "वनकक्ष प्रकार" : "Compartment type"}</div>
                <Select value={ctypeF} onChange={(e) => setCtypeF(e.target.value)}>
                  <option value="">{isHi ? "सभी प्रकार" : "All types"}</option>
                  <option value="RF">{isHi ? "आरक्षित (RF)" : "Reserved (RF)"}</option>
                  <option value="PF">{isHi ? "संरक्षित (PF)" : "Protected (PF)"}</option>
                  <option value="OA">{isHi ? "अन्य (OA)" : "Other (OA)"}</option>
                </Select>
              </div>
            </div>
            <div className="flex items-center justify-end gap-2 pt-1">
              {advActive > 0 && <Button type="button" variant="ghost" onClick={() => { setRangeF(""); setCtypeF(""); }}>{isHi ? "रीसेट" : "Reset"}</Button>}
              <Button type="button" onClick={() => setShowFilters(false)}>{isHi ? "हो गया" : "Done"}</Button>
            </div>
          </Card>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No ranges/compartments match.</Card>
      ) : (
        <div className="space-y-3">
          {filtered.map((a) => (
            <Card key={a.id} className="p-0">
              <details open={Boolean(needle || ctypeF)}>
                <summary className="flex cursor-pointer flex-col gap-2 p-3.5 marker:content-[''] md:flex-row md:items-center md:justify-between md:px-4 md:py-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-forest-dark">{a.name}</span>
                    <Badge className="bg-forest-tint text-forest-dark">{a.compartments.length} compartments</Badge>
                    <span className="text-xs text-black/45">{a.area ? `${a.area.toFixed(1)} ha` : "area n/a"}</span>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-black/50 md:ml-auto">
                    <span>{a.projects} projects · {a.works} works</span>
                    <span className="font-semibold tabular-nums text-forest-dark">{fmtL(a.disbursed)} / {fmtL(a.sanctioned)}</span>
                    {(["completed", "in_progress", "delayed", "on_hold"] as const).map((s) =>
                      a.status[s] ? <Badge key={s} className={STATUS_STYLE[s]}>{s.replace("_", " ")} {a.status[s]}</Badge> : null,
                    )}
                  </div>
                </summary>
                <div className="border-t border-black/5 px-4 py-3">
                  {a.compartments.length === 0 ? (
                    <p className="text-xs text-black/40">No compartments recorded for this range.</p>
                  ) : (
                    <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
                      {a.compartments.map((c, i) => (
                        <div key={i} className="rounded-lg border border-black/5 bg-black/[.015] px-3 py-2">
                          <div className="font-semibold text-forest-dark">कक्ष {c.number}</div>
                          <div className="text-[11px] text-black/45">{CTYPE_LABEL[c.ctype] ?? c.ctype}{c.area_ha ? ` · ${c.area_ha} ha` : ""}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </details>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
