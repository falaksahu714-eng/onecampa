/**
 * Bulk-import the Balodabazar handwritten voucher images (CamScanner PDF pages + WhatsApp zips)
 * into BLB as voucher records (content model) with the scan attached. Gemini OCRs each image.
 *
 * Resumable: a progress file records processed source files; re-running skips them.
 * Concurrency-limited and retry/backoff on Gemini rate limits.
 *
 *   pnpm tsx scripts/import_blb_vouchers.ts <dir-with-images> [<dir2> ...]
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync, existsSync, writeFileSync, readdirSync, statSync } from "fs";
import { join, basename } from "path";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const BUCKET = "voucher-attachments";
const CONCURRENCY = 4;
// division-parametrized so the same importer serves BLB, KWD, … (env: DIVISION, PREFIX_YEAR, DEFAULT_RANGE)
const DIV_CODE = process.env.DIVISION || "BLB";
const PREFIX_YEAR = process.env.PREFIX_YEAR || "2025";
const PROGRESS = join(process.env.CLAUDE_JOB_DIR || "/tmp", "tmp", "blb", `vouchers_done_${DIV_CODE}.json`);

const RANGE_MAP: Record<string, string> = {
  "बलौदाबाजार": "Balodabazar", "भाटापारा": "Bhatapara", "कसडोल": "Kasdol", "सोनाखान": "Sonakhan",
  "अर्जुनी": "Arjuni", "अर्जुन": "Arjuni", "बारनवापारा": "Baranwapara", "कोठारी": "Kothari",
  "बल्दाकछार": "Baldakachhar", "बन्दाकछार": "Baldakachhar", "लवन": "Lawan", "देवपुर": "Devpur",
};
function engRange(hi?: string): string | null {
  if (!hi) return null; const t = hi.trim();
  if (RANGE_MAP[t]) return RANGE_MAP[t];
  for (const [k, v] of Object.entries(RANGE_MAP)) if (t.includes(k)) return v;
  return null;
}
const num = (x: any) => { const n = parseFloat(String(x ?? "").replace(/[₹,\s]/g, "")); return Number.isFinite(n) ? n : 0; };

// compact Indian-rupees → words (for amount_words)
function rupeesWords(n: number): string {
  n = Math.round(n); if (!n) return "Rupees Zero Only";
  const a = ["", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine", "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"];
  const b = ["", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"];
  const two = (x: number): string => x < 20 ? a[x] : b[Math.floor(x / 10)] + (x % 10 ? " " + a[x % 10] : "");
  const three = (x: number): string => x >= 100 ? a[Math.floor(x / 100)] + " Hundred" + (x % 100 ? " " + two(x % 100) : "") : two(x);
  let out = "", crore = Math.floor(n / 1e7); n %= 1e7;
  const lakh = Math.floor(n / 1e5); n %= 1e5; const thou = Math.floor(n / 1000); n %= 1000;
  if (crore) out += three(crore) + " Crore ";
  if (lakh) out += two(lakh) + " Lakh ";
  if (thou) out += two(thou) + " Thousand ";
  if (n) out += three(n);
  return "Rupees " + out.trim() + " Only";
}

const PROMPT = `This is a scanned/photographed Forest Department IX-49 voucher from BALODABAZAR DIVISION (Chhattisgarh) — mostly अग्नि सुरक्षा (fire-protection) labour payments under State CAMPA.

Return STRICT JSON:
{"head_of_service":"<Head of Service line, e.g. राज्य कैम्पा मद — Head 2.4 Sub Head 001 अग्नि सुरक्षा कार्य>",
 "narrative":"<the FULL particulars exactly as written: payee name + पिता/वल्द + bank account + IFSC, the परिसर/बीट & work description, the dates, and the worker table as lines like '1 श्रमिक × 15 मानव दिवस × दर 355 = राशि 5325'>",
 "total_amount":<the Amount (₹) number, digits only>,
 "voucher_no":"<Voucher No. e.g. Balda/47 or A/01>",
 "work_from":"<YYYY-MM-DD or empty>",
 "work_to":"<YYYY-MM-DD or empty>",
 "range":"<परिक्षेत्र name in Hindi if visible, e.g. अर्जुनी / बल्दाकछार, else empty>"}

Rules: keep Hindi text as-is; numbers without commas; if the image is not a voucher (blank/cover), set total_amount 0 and narrative "".`;

async function extractVoucher(bytes: Buffer, mime: string): Promise<any> {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const body = {
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: mime, data: bytes.toString("base64") } }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 8192, thinkingConfig: { thinkingBudget: 0 } },
  };
  for (let attempt = 1; attempt <= 6; attempt++) {
    let res: Response;
    try {
      res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
      });
    } catch { await sleep(2000 * attempt); continue; }
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      let parsed: any = null;
      try { parsed = JSON.parse(text); } catch { const m = text.match(/\{[\s\S]*\}/); if (m) try { parsed = JSON.parse(m[0]); } catch {} }
      if (parsed) return parsed;
      await sleep(1200 * attempt); continue;
    }
    if (res.status === 429 || res.status >= 500) { await sleep(Math.min(20000, 2000 * 2 ** (attempt - 1))); continue; }
    throw new Error(`Gemini HTTP ${res.status}`);
  }
  throw new Error("extract failed after retries");
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function gatherImages(dirs: string[]): string[] {
  const out: string[] = [];
  const walk = (d: string) => {
    for (const f of readdirSync(d)) {
      const p = join(d, f);
      if (statSync(p).isDirectory()) walk(p);
      else if (/\.(jpe?g|png)$/i.test(f)) out.push(p);
    }
  };
  for (const d of dirs) if (existsSync(d)) walk(d);
  return out.sort();
}

(async () => {
  const dirs = process.argv.slice(2);
  if (!dirs.length) { console.error("usage: import_blb_vouchers.ts <dir> [dir2 ...]"); process.exit(1); }
  const { data: div } = await db.from("divisions").select("id").eq("code", DIV_CODE).single();
  if (!div) throw new Error(`${DIV_CODE} division not found`);
  const divId = div.id;
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", div.id);
  const rangeId = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));
  const defaultRange = (process.env.DEFAULT_RANGE && rangeId.get(process.env.DEFAULT_RANGE)) || rangeId.get("Balodabazar") || (ranges ?? [])[0]?.id;
  const { data: admin } = await db.from("users").select("id").eq("division_id", div.id).eq("role", "admin").maybeSingle();
  const { data: dfo } = await db.from("users").select("id").eq("division_id", div.id).eq("role", "dfo").maybeSingle();

  const prefix = `VCH-${DIV_CODE}-${PREFIX_YEAR}-`;
  const { data: last } = await db.from("vouchers").select("challan_no").like("challan_no", `${prefix}%`).order("challan_no", { ascending: false }).limit(1);
  let challanN = last?.[0] ? parseInt(String(last[0].challan_no).slice(prefix.length), 10) || 0 : 0;

  const done: Record<string, string> = existsSync(PROGRESS) ? JSON.parse(readFileSync(PROGRESS, "utf8")) : {};
  const images = gatherImages(dirs).filter((p) => !done[basename(p)]);
  console.log(`${images.length} images to import (${Object.keys(done).length} already done).`);

  let ok = 0, skip = 0, fail = 0, idx = 0;
  const now = new Date().toISOString();

  async function worker() {
    while (idx < images.length) {
      const path = images[idx++]; const name = basename(path);
      try {
        const bytes = readFileSync(path);
        const mime = /\.png$/i.test(path) ? "image/png" : "image/jpeg";
        const ex = await extractVoucher(bytes, mime);
        const total = num(ex.total_amount);
        const narrative = (ex.narrative || "").toString().trim();
        if (!total && !narrative) { skip++; done[name] = "skip"; continue; } // blank/cover page
        const rid = (ex.range && rangeId.get(engRange(ex.range) || "")) || defaultRange;
        const challan = prefix + String(++challanN).padStart(4, "0");
        const { data: v, error } = await db.from("vouchers").insert({
          challan_no: challan, division_id: divId, range_id: rid,
          project_id: null, subproject_id: null, work_id: null, project_name: null,
          head_of_service: (ex.head_of_service || "").toString().trim() || null,
          narrative: narrative || null, payee_name: null, payee_contact: null, particulars: [],
          labour_mandays: null, labour_rate: null, labour_amount: null,
          gst_rate: null, gst_amount: null, tds_rate: null, tds_amount: null,
          total_amount: total, net_payable: total, amount_words: rupeesWords(total),
          work_from: (ex.work_from || "").match(/^\d{4}-\d{2}-\d{2}$/) ? ex.work_from : null,
          work_to: (ex.work_to || "").match(/^\d{4}-\d{2}-\d{2}$/) ? ex.work_to : null,
          status: "passed", raised_by: admin?.id ?? null, raised_at: now,
          certified_by: admin?.id ?? null, certified_at: now, passed_by: dfo?.id ?? null, passed_at: now,
          created_at: now, attachments: [],
        }).select("id").single();
        if (error || !v) { console.warn(`✗ ${name}: ${error?.message}`); fail++; continue; }
        // attach the scan
        const safe = name.replace(/[^\w.\-]+/g, "_").slice(-80);
        const apath = `${v.id}/${Date.now()}-${safe}`;
        const up = await db.storage.from(BUCKET).upload(apath, bytes, { contentType: mime, upsert: true });
        if (!up.error) await db.from("vouchers").update({ attachments: [{ path: apath, name, type: mime, size: bytes.length, uploaded_at: now }] }).eq("id", v.id);
        done[name] = challan; ok++;
        if ((ok + skip + fail) % 10 === 0) { writeFileSync(PROGRESS, JSON.stringify(done)); console.log(`  … ${ok} imported, ${skip} skipped, ${fail} failed (${idx}/${images.length})`); }
      } catch (e: any) { console.warn(`✗ ${name}: ${e.message}`); fail++; done[name] = "fail"; }
    }
  }
  await Promise.all(Array.from({ length: CONCURRENCY }, worker));
  writeFileSync(PROGRESS, JSON.stringify(done));
  console.log(`\nDone. ${ok} vouchers imported · ${skip} blank skipped · ${fail} failed. Total BLB challan up to ${challanN}.`);
  process.exit(0);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
