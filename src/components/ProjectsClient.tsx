"use client";

import { useDeferredValue, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import {
  Building2,
  FileText,
  FolderPlus,
  MapPin,
  MessageSquare,
  Pencil,
  Plus,
  PlusCircle,
  ReceiptText,
  RefreshCw,
  SlidersHorizontal,
  Trash2,
  Upload,
} from "lucide-react";
import { Button, Card, Badge, Modal, Field, Input, Select } from "@/components/ui";
import { useToast, useConfirm } from "@/components/feedback";
import { fmt, fmtL } from "@/lib/utils";
import { useLang } from "@/lib/lang";
import { switchDivision } from "@/app/(app)/actions";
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
  division_name?: string | null; import_status?: string | null;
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
/** the कक्ष / compartment number embedded in a project name, e.g. "… — कक्ष 47 · 2.6 हे" → "47" */
function compartmentOf(name: string): string | null {
  const m = name.match(/कक्ष\s*([A-Za-z0-9/.\-]+)/) || name.match(/\bcompartment\s*([A-Za-z0-9/.\-]+)/i);
  return m ? m[1] : null;
}

export function ProjectsClient({
  projects, canEdit, divisions = [], activeDivisionId = null, canSwitchDivision = false, initialRange = null, initialOpenNew = false, showAll = false,
}: {
  projects: ProjectNode[]; canEdit: boolean;
  divisions?: { id: string; name: string; code: string | null }[];
  activeDivisionId?: string | null; canSwitchDivision?: boolean; initialRange?: string | null; initialOpenNew?: boolean; showAll?: boolean;
}) {
  const router = useRouter();
  const toast = useToast();
  const confirm = useConfirm();
  const { lang } = useLang();
  const isHi = lang === "hi";
  const [open, setOpen] = useState<Record<string, boolean>>({});
  const [dialog, setDialog] = useState<Dialog>(initialOpenNew && canEdit ? { t: "project" } : null);
  const [fabOpen, setFabOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [q, setQ] = useState("");
  const [rangeF, setRangeF] = useState(initialRange ?? "");
  const [compF, setCompF] = useState("");
  const [yearMin, setYearMin] = useState(0); // 0 = all years
  const [yearMax, setYearMax] = useState(0); // 0 = no upper bound
  const [switching, setSwitching] = useState(false);
  // advanced filters
  const [showFilters, setShowFilters] = useState(false);
  const [kindF, setKindF] = useState("");          // "" | "campa" | "anr"
  const [budgetF, setBudgetF] = useState("");       // "" | balance | fully | over
  const [areaMin, setAreaMin] = useState("");
  const [areaMax, setAreaMax] = useState("");
  const [amtOp, setAmtOp] = useState("any");         // any | gt | lt | between
  const [amtA, setAmtA] = useState("");
  const [amtB, setAmtB] = useState("");

  function areaOk(a: number | null) {
    const mn = parseFloat(areaMin), mx = parseFloat(areaMax);
    if (!isNaN(mn) && (a == null || a < mn)) return false;
    if (!isNaN(mx) && (a == null || a > mx)) return false;
    return true;
  }
  function amountOk(sanc: number) {
    const a = parseFloat(amtA), b = parseFloat(amtB);
    if (amtOp === "gt") return isNaN(a) || sanc > a;
    if (amtOp === "lt") return isNaN(a) || sanc < a;
    if (amtOp === "between") return (isNaN(a) || sanc >= a) && (isNaN(b) || sanc <= b);
    return true;
  }
  function budgetOk(sanc: number, disb: number) {
    const avail = sanc - disb;
    if (budgetF === "balance") return avail > 0;
    if (budgetF === "fully") return sanc > 0 && avail <= 0;
    if (budgetF === "over") return avail < 0;
    return true;
  }
  const advActive = [
    showAll ? "1" : "",
    rangeF,
    compF,
    yearMin ? "1" : "",
    kindF,
    budgetF,
    areaMin,
    areaMax,
    amtOp !== "any" ? "1" : "",
    yearMax ? "1" : "",
  ].filter(Boolean).length;

  const toggle = (id: string) => setOpen((o) => ({ ...o, [id]: !o[id] }));

  async function onDivisionChange(value: string) {
    if (!value) return;
    if (value === "__all__") { setSwitching(true); router.push("/finance/projects?all=1"); return; }
    setSwitching(true);
    await switchDivision(value);
    router.push("/finance/projects");
    router.refresh();
  }

  // defer the search term so typing stays responsive on large project lists
  const dq = useDeferredValue(q);
  // precompute per-project lookups once (instead of rebuilding over every work on each keystroke)
  const compById = useMemo(() => {
    const m = new Map<string, string | null>();
    projects.forEach((p) => m.set(p.id, compartmentOf(p.name)));
    return m;
  }, [projects]);
  const hayById = useMemo(() => {
    const m = new Map<string, string>();
    projects.forEach((p) => m.set(
      p.id,
      (p.name + " " + (p.range_name ?? "") + " " + (p.division_name ?? "") + " " +
        p.subprojects.map((s) => s.name + " " + s.works.map((w) => w.name).join(" ")).join(" ")).toLowerCase()
    ));
    return m;
  }, [projects]);

  const rangeOptions = useMemo(
    () => Array.from(new Set(projects.map((p) => p.range_name).filter(Boolean))).sort() as string[],
    [projects]
  );
  const compOptions = useMemo(() => {
    const set = new Set<string>();
    projects.forEach((p) => { const c = compById.get(p.id); if (c) set.add(c); });
    return Array.from(set).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  }, [projects, compById]);
  const yearOptions = useMemo(() => {
    const ys = new Set<number>();
    projects.forEach((p) => p.subprojects.forEach((sp) => { const y = startYear(sp.name); if (y) ys.add(y); }));
    return Array.from(ys).sort((a, b) => a - b);
  }, [projects]);

  // filter subprojects of a project by the year range
  const subsFor = (p: ProjectNode) =>
    (yearMin || yearMax)
      ? p.subprojects.filter((sp) => {
          const y = startYear(sp.name) ?? 0;
          if (yearMin && y < yearMin) return false;
          if (yearMax && y > yearMax) return false;
          return true;
        })
      : p.subprojects;

  const filtered = useMemo(() => {
    const needle = dq.trim().toLowerCase();
    return projects
      .filter((p) => !rangeF || p.range_name === rangeF)
      .filter((p) => !compF || compById.get(p.id) === compF)
      .filter((p) => !(yearMin || yearMax) || subsFor(p).length > 0)
      .filter((p) => areaOk(p.area_ha))
      .filter((p) => !kindF || (p.kind ?? "") === kindF)
      .filter((p) => {
        const subs = subsFor(p);
        const sanc = (yearMin || yearMax) ? subs.reduce((s, x) => s + x.sanctioned_calc, 0) : p.sanctioned;
        const disb = (yearMin || yearMax) ? subs.reduce((s, x) => s + x.disbursed, 0) : p.disbursed;
        return amountOk(sanc) && budgetOk(sanc, disb);
      })
      .filter((p) => !needle || (hayById.get(p.id) ?? "").includes(needle));
  }, [projects, dq, rangeF, compF, yearMin, yearMax, kindF, budgetF, areaMin, areaMax, amtOp, amtA, amtB, compById, hayById]);

  // summary respects filters (and year toggle)
  const summary = useMemo(() => {
    let sanc = 0, disb = 0, works = 0;
    filtered.forEach((p) => {
      const subs = subsFor(p);
      if (yearMin || yearMax) { sanc += subs.reduce((s, x) => s + x.sanctioned_calc, 0); disb += subs.reduce((s, x) => s + x.disbursed, 0); }
      else { sanc += p.sanctioned; disb += p.disbursed; }
      works += subs.reduce((s, x) => s + x.works.length, 0);
    });
    return { count: filtered.length, sanc, disb, works };
  }, [filtered, yearMin, yearMax]);

  async function submit(action: (fd: FormData) => Promise<{ ok: boolean; error?: string }>, fd: FormData) {
    setBusy(true);
    try { const res = await action(fd); if (!res.ok) { toast.error(res.error || "Failed"); return; } setDialog(null); toast.success("Saved"); }
    catch (e: any) { toast.error(e?.message || "Failed"); } finally { setBusy(false); }
  }
  async function del(fn: (id: string) => Promise<{ ok: boolean; error?: string }>, id: string, label: string) {
    const ok = await confirm({ title: `Delete ${label}?`, body: "This cannot be undone.", confirmText: "Delete", danger: true });
    if (!ok) return;
    try { const res = await fn(id); if (!res.ok) toast.error(res.error || "Failed"); else toast.success(`${label[0].toUpperCase() + label.slice(1)} deleted`); }
    catch (e: any) { toast.error(e?.message || "Failed"); }
  }

  return (
    <div className="p-4 pb-24 md:p-6 md:pb-24">
      {/* summary */}
      <Card className="mb-4 p-3 md:p-4">
        <div className="grid grid-cols-2 gap-2 md:grid-cols-4 md:gap-3">
          {[
            { k: isHi ? "परियोजनाएं" : "Projects", v: summary.count },
            { k: yearMin ? `${isHi ? "स्वीकृत" : "Sanctioned"} (${yearMin}+)` : (isHi ? "स्वीकृत राशि" : "Sanctioned"), v: fmtL(summary.sanc) },
            { k: isHi ? "वितरित राशि" : "Disbursed", v: fmtL(summary.disb) },
            { k: isHi ? "कार्य" : "Works", v: summary.works },
          ].map((s) => (
            <div key={s.k} className="rounded-lg px-2.5 py-2">
              <div className="text-[11px] font-semibold text-black/55">{s.k}</div>
              <div className="mt-0.5 text-lg font-extrabold tabular-nums text-forest-dark md:text-xl">{s.v}</div>
            </div>
          ))}
        </div>
      </Card>

      {/* toolbar: full-width search bar + Filters button */}
      <div className="mb-4 flex items-center gap-2">
        <Input placeholder={isHi ? "परियोजना, कूप, कार्य खोजें…" : "Search project, coupe, work…"} value={q} onChange={(e) => setQ(e.target.value)} className="min-w-0 flex-1" />
        <button onClick={() => setShowFilters((s) => !s)}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3.5 py-2 text-sm font-semibold transition ${showFilters || advActive ? "border-forest bg-forest-tint text-forest-dark" : "border-black/10 bg-white text-black/70 hover:bg-forest-tint"}`}>
          <SlidersHorizontal className="h-3.5 w-3.5" />
          {isHi ? "फ़िल्टर" : "Filters"}{advActive ? ` (${advActive})` : ""}
        </button>
        {Boolean(q || advActive) && (
          <button onClick={() => { setQ(""); setRangeF(""); setCompF(""); setYearMin(0); setYearMax(0); setKindF(""); setBudgetF(""); setAreaMin(""); setAreaMax(""); setAmtOp("any"); setAmtA(""); setAmtB(""); }} className="shrink-0 text-xs font-semibold text-forest hover:underline">{isHi ? "साफ़ करें" : "Clear"}</button>
        )}
      </div>

      {showFilters && (
        <div
          className="fixed inset-0 z-[55] grid place-items-center bg-black/25 p-4 backdrop-blur-[2px]"
          onClick={() => setShowFilters(false)}
        >
          <Card
            className="max-h-[90vh] w-full max-w-lg space-y-4 overflow-y-auto p-5 shadow-2xl"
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

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              {canSwitchDivision && divisions.length > 0 && (
                <div className="sm:col-span-2">
                  <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "वनमंडल" : "Division"}</div>
                  <Select value={showAll ? "__all__" : (activeDivisionId ?? "")} onChange={(e) => onDivisionChange(e.target.value)} disabled={switching}>
                    <option value="__all__">{isHi ? "सभी वनमंडल" : "All divisions"}</option>
                    {divisions.map((d) => <option key={d.id} value={d.id}>{d.name}{d.code ? ` (${d.code})` : ""}</option>)}
                  </Select>
                </div>
              )}
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "परिक्षेत्र" : "Range"}</div>
                <Select value={rangeF} onChange={(e) => setRangeF(e.target.value)}>
                  <option value="">{isHi ? "सभी परिक्षेत्र" : "All ranges"}</option>
                  {rangeOptions.map((r) => <option key={r} value={r}>{r}</option>)}
                </Select>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "वनकक्ष" : "Compartment"}</div>
                <Select value={compF} onChange={(e) => setCompF(e.target.value)}>
                  <option value="">{isHi ? "सभी वनकक्ष" : "All compartments"}</option>
                  {compOptions.map((c) => <option key={c} value={c}>कक्ष {c}</option>)}
                </Select>
              </div>
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "प्रारंभ वर्ष" : "From year"}</div>
                <Select value={yearMin} onChange={(e) => setYearMin(Number(e.target.value))}>
                  <option value={0}>{isHi ? "सभी वर्ष" : "All years"}</option>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}‑{String((y + 1) % 100).padStart(2, "0")} {isHi ? "से आगे" : "onward"}</option>)}
                </Select>
              </div>
              {/* year range */}
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "अंतिम वर्ष" : "Up to year"}</div>
                <Select value={yearMax} onChange={(e) => setYearMax(Number(e.target.value))}>
                  <option value={0}>{isHi ? "कोई सीमा नहीं" : "No upper limit"}</option>
                  {yearOptions.map((y) => <option key={y} value={y}>{y}‑{String((y + 1) % 100).padStart(2, "0")}</option>)}
                </Select>
              </div>
              {/* sanctioned amount */}
              <div className="sm:col-span-2">
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "स्वीकृत राशि (₹)" : "Sanctioned amount (₹)"}</div>
                <div className="flex gap-1.5">
                  <Select value={amtOp} onChange={(e) => setAmtOp(e.target.value)} className="max-w-[120px]">
                    <option value="any">{isHi ? "कोई भी" : "Any"}</option>
                    <option value="gt">{isHi ? "से अधिक" : "Greater than"}</option>
                    <option value="lt">{isHi ? "से कम" : "Less than"}</option>
                    <option value="between">{isHi ? "के बीच" : "Between"}</option>
                  </Select>
                  {amtOp !== "any" && <Input type="number" placeholder={amtOp === "between" ? (isHi ? "न्यूनतम" : "min") : (isHi ? "राशि" : "amount")} value={amtA} onChange={(e) => setAmtA(e.target.value)} />}
                  {amtOp === "between" && <Input type="number" placeholder={isHi ? "अधिकतम" : "max"} value={amtB} onChange={(e) => setAmtB(e.target.value)} />}
                </div>
              </div>
              {/* area */}
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "क्षेत्रफल (हे.)" : "Area (ha)"}</div>
                <div className="flex items-center gap-1.5">
                  <Input type="number" step="any" placeholder={isHi ? "न्यूनतम" : "min"} value={areaMin} onChange={(e) => setAreaMin(e.target.value)} />
                  <span className="text-black/30">–</span>
                  <Input type="number" step="any" placeholder={isHi ? "अधिकतम" : "max"} value={areaMax} onChange={(e) => setAreaMax(e.target.value)} />
                </div>
              </div>
              {/* kind */}
              <div>
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "प्रकार" : "Kind"}</div>
                <Select value={kindF} onChange={(e) => setKindF(e.target.value)}>
                  <option value="">{isHi ? "सभी" : "All"}</option>
                  <option value="campa">CAMPA</option>
                  <option value="anr">ANR</option>
                </Select>
              </div>
              {/* budget status */}
              <div className="sm:col-span-2">
                <div className="mb-1 text-xs font-semibold text-black/60">{isHi ? "बजट" : "Budget"}</div>
                <Select value={budgetF} onChange={(e) => setBudgetF(e.target.value)}>
                  <option value="">{isHi ? "सभी" : "All"}</option>
                  <option value="balance">{isHi ? "शेष उपलब्ध" : "Has balance"}</option>
                  <option value="fully">{isHi ? "पूर्ण वितरित" : "Fully disbursed"}</option>
                  <option value="over">{isHi ? "अधिक व्यय" : "Overspent"}</option>
                </Select>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-1">
              {advActive > 0 && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => { setRangeF(""); setCompF(""); setYearMin(0); setYearMax(0); setKindF(""); setBudgetF(""); setAreaMin(""); setAreaMax(""); setAmtOp("any"); setAmtA(""); setAmtB(""); }}
                >
                  {isHi ? "रीसेट" : "Reset"}
                </Button>
              )}
              <Button type="button" onClick={() => setShowFilters(false)}>{isHi ? "हो गया" : "Done"}</Button>
            </div>
          </Card>
        </div>
      )}

      {filtered.length === 0 ? (
        <Card className="p-10 text-center text-sm text-black/40">No projects match.</Card>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((p) => {
            const subs = subsFor(p);
            const sanc = (yearMin || yearMax) ? subs.reduce((s, x) => s + x.sanctioned_calc, 0) : p.sanctioned;
            const disb = (yearMin || yearMax) ? subs.reduce((s, x) => s + x.disbursed, 0) : p.disbursed;
            const pct = sanc > 0 ? Math.min(100, Math.round((disb / sanc) * 100)) : 0;
            const [title, idTag] = splitName(p.name);
            const isOpen = open[p.id];
            return (
              <Card key={p.id} className="overflow-hidden">
                <div className="flex flex-col gap-3 p-3.5 md:flex-row md:items-center md:gap-4 md:px-4 md:py-3">
                  <div className="flex min-w-0 flex-1 items-start gap-2.5">
                    <button onClick={() => toggle(p.id)} className="mt-0.5 shrink-0 text-forest" aria-label={isOpen ? "Collapse" : "Expand"}>
                      {isOpen ? "▾" : "▸"}
                    </button>
                    <div className="min-w-0 flex-1 cursor-pointer" onClick={() => toggle(p.id)}>
                      <div className="flex flex-wrap items-center gap-1.5">
                        {idTag && <span className="shrink-0 whitespace-nowrap rounded-md bg-forest px-2 py-0.5 text-[11px] font-bold text-white">{idTag}</span>}
                        <span className="min-w-0 text-sm font-semibold leading-snug text-forest-dark md:text-base" title={title}>{title}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[11px] text-black/55">
                        {showAll && p.division_name && <Badge className="inline-flex items-center gap-1 whitespace-nowrap bg-forest-dark text-white"><Building2 className="h-3 w-3 shrink-0" /> {p.division_name}</Badge>}
                        {p.range_name && <Badge className="inline-flex items-center gap-1 whitespace-nowrap bg-forest-tint text-forest-dark"><MapPin className="h-3 w-3 shrink-0" /> {p.range_name}</Badge>}
                        {p.import_status === "revised" && <Badge className="inline-flex items-center gap-1 whitespace-nowrap bg-amber-100 text-amber-800"><RefreshCw className="h-3 w-3 shrink-0" /> Revised</Badge>}
                        {p.scheme && <Badge className="whitespace-nowrap bg-black/[.05] text-black/65">{p.scheme}</Badge>}
                        {p.year && <Badge className="whitespace-nowrap bg-black/[.05] text-black/65">{p.year}</Badge>}
                        <span className="whitespace-nowrap">{subs.length} year-phases</span>
                        {p.source_pdf && <Badge className="inline-flex max-w-[210px] items-center gap-1 bg-black/[.05] text-black/50"><FileText className="h-3 w-3 shrink-0" /><span className="truncate">{p.source_pdf}</span></Badge>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-3 border-t border-black/5 pt-2.5 md:border-t-0 md:pt-0">
                    <div className="min-w-0 flex-1 md:w-44 md:flex-none md:text-right">
                      <div className="text-sm font-extrabold tabular-nums text-forest-dark">{fmt(sanc)}</div>
                      <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-black/5">
                        <div className="h-full rounded-full bg-forest" style={{ width: `${pct}%` }} />
                      </div>
                      <div className="mt-0.5 text-[10px] tabular-nums text-black/50">disbursed {fmtL(disb)} · <span className={sanc - disb < 0 ? "font-semibold text-red-600" : ""}>{fmtL(sanc - disb)} left</span></div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1">
                      <a href={`/finance/vouchers?project=${p.id}`} onClick={(e) => e.stopPropagation()}
                        title="List all vouchers raised for this project"
                        className="rounded-lg p-1.5 text-forest-dark/70 hover:bg-forest-tint hover:text-forest-dark"><ReceiptText className="h-4 w-4" /></a>
                      <a href={`/clarifications?project=${p.id}`} onClick={(e) => e.stopPropagation()}
                        title="Ask a clarification about this project"
                        className="rounded-lg p-1.5 text-forest-dark/70 hover:bg-forest-tint hover:text-forest-dark"><MessageSquare className="h-4 w-4" /></a>
                      {canEdit && (
                        <>
                          <Button size="sm" variant="outline" onClick={() => setDialog({ t: "subproject", projectId: p.id })} title="Add year-phase"><Plus className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant="ghost" onClick={() => setDialog({ t: "project", data: p })} title="Edit project"><Pencil className="h-3.5 w-3.5" /></Button>
                          <Button size="sm" variant="danger" onClick={() => del(deleteProject, p.id, "project")} title="Delete project"><Trash2 className="h-3.5 w-3.5" /></Button>
                        </>
                      )}
                    </div>
                  </div>
                </div>

                {isOpen && (
                  <div className="border-t border-black/5 bg-black/[.015] px-3 py-2 md:px-4">
                    {subs.length === 0 ? (
                      <div className="py-3 text-center text-xs text-black/40">No year-phases{yearMin ? ` from ${yearMin}` : ""}.</div>
                    ) : subs.map((sp) => (
                      <div key={sp.id} className="mb-2 rounded-xl bg-white p-3 shadow-sm">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-bold text-forest-dark">{sp.name}</div>
                            <div className="text-[11px] text-black/45">
                              {sp.works.length} works · sanctioned {fmt(sp.sanctioned_calc)} · disbursed {fmt(sp.disbursed)} ·{" "}
                              <span className={sp.sanctioned_calc - sp.disbursed < 0 ? "font-semibold text-red-600" : "font-semibold text-forest"}>
                                {fmt(sp.sanctioned_calc - sp.disbursed)} left
                              </span>
                            </div>
                          </div>
                          <div className="flex shrink-0 items-center gap-1">
                            <a href={`/finance/vouchers?subproject=${sp.id}`} title="List vouchers for this subproject"
                              className="rounded-lg p-1.5 text-forest-dark/70 hover:bg-forest-tint hover:text-forest-dark"><ReceiptText className="h-4 w-4" /></a>
                            {canEdit && (
                              <>
                                <Button size="sm" variant="outline" onClick={() => setDialog({ t: "work", projectId: p.id, subprojectId: sp.id })} className="inline-flex items-center gap-1"><Plus className="h-3.5 w-3.5" /> Work</Button>
                                <Button size="sm" variant="ghost" onClick={() => setDialog({ t: "subproject", projectId: p.id, data: sp })} title="Edit year-phase"><Pencil className="h-3.5 w-3.5" /></Button>
                                <Button size="sm" variant="danger" onClick={() => del(deleteSubproject, sp.id, "subproject")} title="Delete year-phase"><Trash2 className="h-3.5 w-3.5" /></Button>
                              </>
                            )}
                          </div>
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

      {canEdit && (
        <>
          {fabOpen && (
            <div
              className="fixed inset-0 z-[55] bg-black/15 backdrop-blur-[1px]"
              onClick={() => setFabOpen(false)}
              aria-hidden
            />
          )}
          <div className="no-print fixed bottom-5 right-5 z-[60] flex flex-col items-end gap-2.5">
            {fabOpen && (
              <div className="flex flex-col items-end gap-2">
                <button
                  type="button"
                  onClick={() => { setFabOpen(false); setDialog({ t: "project" }); }}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <FolderPlus className="h-4 w-4 text-forest" />
                  {isHi ? "नई परियोजना" : "New Project"}
                </button>
                <Link
                  href="/finance/vouchers?new=1"
                  onClick={() => setFabOpen(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <PlusCircle className="h-4 w-4 text-forest" />
                  {isHi ? "नया वाउचर" : "New Voucher"}
                </Link>
                <Link
                  href="/finance/upload"
                  onClick={() => setFabOpen(false)}
                  className="inline-flex items-center gap-2.5 rounded-xl border border-black/10 bg-white px-4 py-2.5 text-sm font-bold text-forest-dark shadow-lg transition hover:bg-forest-tint active:scale-95"
                >
                  <Upload className="h-4 w-4 text-forest" />
                  {isHi ? "PDF अपलोड करें" : "Upload PDF"}
                </Link>
              </div>
            )}
            <button
              type="button"
              onClick={() => setFabOpen((o) => !o)}
              aria-label={fabOpen ? "Close quick actions" : "Open quick actions"}
              aria-expanded={fabOpen}
              className="grid h-14 w-14 place-items-center rounded-full bg-forest text-white shadow-xl ring-2 ring-white transition hover:bg-forest-dark active:scale-95"
            >
              <Plus className={`h-6 w-6 transition-transform duration-200 ${fabOpen ? "rotate-45" : ""}`} />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
