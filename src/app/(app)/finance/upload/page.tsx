"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { PDFDocument } from "pdf-lib";
import { Button, Card, Select } from "@/components/ui";
import { fmtL } from "@/lib/utils";
import { importExtracted, listActiveProjects, type ImportStatus } from "./actions";
import { mergeProjects } from "@/lib/extract-merge";
import type { ExtractResult, ExtractedProject } from "@/lib/gemini";

const BATCH_PAGES = 3; // small batches keep each request under the serverless timeout

export default function UploadPage() {
  const router = useRouter();
  const [file, setFile] = useState<File | null>(null);
  const [status, setStatus] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [result, setResult] = useState<(ExtractResult & { file_name?: string }) | null>(null);
  const [importType, setImportType] = useState<ImportStatus>("fresh");
  const [supersedesId, setSupersedesId] = useState("");
  const [projectOpts, setProjectOpts] = useState<{ id: string; name: string; year: string | null }[]>([]);

  // load the division's active projects the first time "Revised" is chosen (for the supersede picker)
  useEffect(() => {
    if (importType === "revised" && projectOpts.length === 0) {
      listActiveProjects().then(setProjectOpts).catch(() => {});
    }
  }, [importType, projectOpts.length]);

  async function extractBatch(bytes: Uint8Array): Promise<ExtractedProject[]> {
    const fd = new FormData();
    fd.append("file", new File([bytes as BlobPart], "batch.pdf", { type: "application/pdf" }));
    const res = await fetch("/api/extract", { method: "POST", body: fd });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Extraction failed.");
    return data.projects ?? [];
  }

  async function extract() {
    if (!file) return;
    setBusy(true); setErr(null); setResult(null); setProgress(0);
    try {
      const src = await PDFDocument.load(await file.arrayBuffer());
      const total = src.getPageCount();
      const nBatches = Math.max(1, Math.ceil(total / BATCH_PAGES));
      setStatus(`Extracting ${total} page(s) in ${nBatches} batch(es) with Gemini…`);

      let merged: ExtractedProject[] = [];
      for (let b = 0; b < nBatches; b++) {
        const start = b * BATCH_PAGES;
        const idxs = Array.from({ length: Math.min(BATCH_PAGES, total - start) }, (_, i) => start + i);
        const sub = await PDFDocument.create();
        const pages = await sub.copyPages(src, idxs);
        pages.forEach((p) => sub.addPage(p));
        const bytes = await sub.save();

        const batchProjects = await extractBatch(bytes);
        merged = mergeProjects(merged, batchProjects);
        setProgress(Math.round(((b + 1) / nBatches) * 100));
        setStatus(`Batch ${b + 1}/${nBatches} done · ${merged.length} project(s) so far…`);
      }

      const wc = merged.reduce((s, p) => s + (p.subprojects ?? []).reduce((a, sp) => a + (sp.works?.length ?? 0), 0), 0);
      setResult({ projects: merged, file_name: file.name });
      setStatus(`✅ Extracted ${merged.length} project(s), ${wc} work(s). Review below, then import.`);
    } catch (e: any) { setErr(e.message); setStatus(null); }
    finally { setBusy(false); }
  }

  async function doImport() {
    if (!result) return;
    if (importType === "revised" && !supersedesId) { setErr("Choose which existing project this upload revises."); return; }
    setBusy(true); setErr(null);
    try {
      const r = await importExtracted(result.projects, result.file_name, importType, importType === "revised" ? supersedesId : null);
      const sup = importType === "revised" ? " · superseded the selected project" : "";
      setStatus(`✅ Imported ${r.imported} project(s)${r.skipped ? `, skipped ${r.skipped} duplicate(s)` : ""}${sup}.`);
      setResult(null);
      setTimeout(() => router.push("/finance/projects"), 900);
    } catch (e: any) { setErr(e.message); }
    finally { setBusy(false); }
  }

  const totalAmount = (result?.projects ?? []).reduce(
    (s, p) => s + (p.subprojects ?? []).reduce((a, sp) => a + (sp.works ?? []).reduce((b, w) => b + (Number(w.amount) || 0), 0), 0), 0);

  return (
    <div className="p-6">
      <header className="mb-5">
        <h1 className="text-2xl font-extrabold text-forest-dark">Upload PDF</h1>
        <p className="text-sm text-black/50">Extract projects, subprojects & works from a forest report using Gemini — server-side, key never leaves the server.</p>
      </header>

      <Card className="p-5">
        {/* choose up-front whether this import is a fresh project or a revision of an existing one */}
        <div className="mb-4 rounded-xl border border-black/10 bg-black/[0.02] p-3">
          <div className="mb-2 text-xs font-semibold text-black/60">Is this a new project or a revision?</div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="importType" checked={importType === "fresh"} onChange={() => setImportType("fresh")} />
              <span className="font-semibold text-forest-dark">Fresh project</span>
              <span className="text-xs text-black/45">— new, independent import</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2">
              <input type="radio" name="importType" checked={importType === "revised"} onChange={() => setImportType("revised")} />
              <span className="font-semibold text-forest-dark">Revised</span>
              <span className="text-xs text-black/45">— supersedes an existing project</span>
            </label>
          </div>
          {importType === "revised" && (
            <div className="mt-2">
              <div className="mb-1 text-xs font-semibold text-black/60">Which project does this revise? (it will be archived)</div>
              <Select value={supersedesId} onChange={(e) => setSupersedesId(e.target.value)}>
                <option value="">— select the project being revised —</option>
                {projectOpts.map((p) => <option key={p.id} value={p.id}>{p.name}{p.year ? ` · ${p.year}` : ""}</option>)}
              </Select>
              {projectOpts.length === 0 && <div className="mt-1 text-xs text-black/40">Loading projects…</div>}
            </div>
          )}
        </div>

        <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-forest/30 bg-forest-tint/40 p-8 text-center">
          <span className="text-3xl">📄</span>
          <span className="mt-2 text-sm font-semibold text-forest-dark">{file ? file.name : "Choose a PDF to extract"}</span>
          <span className="text-xs text-black/45">{file ? `${(file.size / 1024).toFixed(0)} KB` : "ANR / CAMPA project report · max 20 MB"}</span>
          <input type="file" accept="application/pdf" className="hidden" onChange={(e) => { setFile(e.target.files?.[0] ?? null); setResult(null); setStatus(null); setErr(null); }} />
        </label>
        <div className="mt-3 flex gap-2">
          <Button onClick={extract} disabled={!file || busy}>{busy && !result ? "Extracting…" : "🪄 Extract with Gemini"}</Button>
          {file && <Button variant="outline" onClick={() => { setFile(null); setResult(null); setStatus(null); setErr(null); }}>Clear</Button>}
        </div>
        {status && (
          <div className="mt-3 rounded-lg bg-forest-tint px-3 py-2 text-sm text-forest-dark">
            {status}
            {busy && progress > 0 && (
              <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-white/60">
                <div className="h-full rounded-full bg-forest transition-all" style={{ width: `${progress}%` }} />
              </div>
            )}
          </div>
        )}
        {err && <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{err}</div>}
      </Card>

      {result && result.projects.length > 0 && (
        <Card className="mt-4 p-5">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="font-bold text-forest-dark">Preview · {result.projects.length} project(s) · {fmtL(totalAmount)}</h2>
            <div className="flex gap-2">
              <Button onClick={doImport} disabled={busy}>{busy ? "Importing…" : importType === "revised" ? "♻ Import as revised" : "✅ Import all"}</Button>
              <Button variant="outline" onClick={() => setResult(null)}>Discard</Button>
            </div>
          </div>

          {/* the fresh/revised choice is made up-front (top card); echo it here for context */}
          <div className="mb-4 rounded-xl border border-black/10 bg-black/[0.02] px-3 py-2 text-xs text-black/55">
            Importing as <b className="text-forest-dark">{importType === "revised" ? "a revision" : "a fresh project"}</b>
            {importType === "revised" && (supersedesId ? <> · superseding <b>{projectOpts.find((p) => p.id === supersedesId)?.name ?? "selected project"}</b></> : <> · <span className="text-amber-700">choose the project being revised above ↑</span></>)}
          </div>
          <div className="space-y-3">
            {result.projects.map((p, i) => (
              <div key={i} className="rounded-xl border border-black/5 p-3">
                <div className="font-bold text-forest-dark">{p.name} <span className="text-xs font-normal text-black/45">{[p.scheme, p.year].filter(Boolean).join(" · ")}</span></div>
                {(p.subprojects ?? []).map((sp, j) => (
                  <div key={j} className="ml-3 mt-1">
                    <div className="text-sm font-semibold">{sp.name} {sp.sanctioned ? <span className="text-black/45">· {fmtL(sp.sanctioned)}</span> : null}</div>
                    <ul className="ml-4 list-disc text-xs text-black/60">
                      {(sp.works ?? []).map((w, k) => <li key={k}>{w.name} — {fmtL(w.amount || 0)} <span className="text-black/40">({w.category ?? "labour"})</span></li>)}
                    </ul>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
