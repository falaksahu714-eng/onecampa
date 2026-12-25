/** Server-side Gemini PDF → structured project extraction. */

/**
 * Build the extraction prompt. When the caller passes the division's range names,
 * Gemini normalizes the परिक्षेत्र to exactly one of them; otherwise it returns the
 * range as written (normalized later at import time).
 */
function buildPrompt(ranges?: string[]): string {
  const rangeRule = ranges && ranges.length
    ? `Normalize to EXACTLY one of: ${ranges.join(", ")}. Leave "" if not stated.`
    : `Copy the range name as written. Leave "" if not stated.`;
  return `Extract the budget data from this Indian Forest Department coupe/project plan (ANR or CAMPA).
STRUCTURE RULES (follow exactly):
- One PROJECT per coupe (distinct कक्ष क्रमांक / compartment). A single plan = ONE project.
  If the document clearly contains SEVERAL different coupes (different कक्ष क्रमांक), output one project per coupe.
- A SUBPROJECT is ONLY a fiscal-YEAR phase (प्रथम वर्ष 2025-26, द्वितीय वर्ष 2026-27, …). A single-year plan has ONE subproject.
- A WORK is a budget table line-item (रोपण, निंदाई, सिंचाई, खाद क्रय, सुरक्षा, मजदूरी, फेंसिंग …).
  Work line-items are ALWAYS "works" — NEVER put them as subprojects, and never make a project per line-item.
Keep Hindi/English names as written.
Amounts are absolute rupees (expand लाख). category ∈ labour|material|composite. kind ∈ anr|campa. Include every line item.
Also read from the document header:
- "compartment": the कक्ष क्रमांक / वनकक्ष / Coupe No. (e.g. "215", "RF 52")
- "area_ha": the रकबा / area in hectares (e.g. 240.867)
- "range": the परिक्षेत्र (forest range). ${rangeRule}

Output ONLY valid JSON (no markdown) of this shape:
{"projects":[{"name":"...","compartment":"...","range":"...","scheme":"...","kind":"anr|campa","year":"...","area_ha":0,"subprojects":[{"name":"...","sanctioned":0,"works":[{"name":"...","category":"labour","amount":0,"qty":0,"unit":"...","rate":0}]}]}]}`;
}

const RESPONSE_SCHEMA = {
  type: "OBJECT",
  properties: {
    projects: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: {
          name: { type: "STRING" },
          scheme: { type: "STRING" },
          kind: { type: "STRING" },
          year: { type: "STRING" },
          area_ha: { type: "NUMBER" },
          subprojects: {
            type: "ARRAY",
            items: {
              type: "OBJECT",
              properties: {
                name: { type: "STRING" },
                sanctioned: { type: "NUMBER" },
                works: {
                  type: "ARRAY",
                  items: {
                    type: "OBJECT",
                    properties: {
                      name: { type: "STRING" },
                      category: { type: "STRING" },
                      amount: { type: "NUMBER" },
                      qty: { type: "NUMBER" },
                      unit: { type: "STRING" },
                      rate: { type: "NUMBER" },
                    },
                    required: ["name", "amount"],
                  },
                },
              },
              required: ["name"],
            },
          },
        },
        required: ["name"],
      },
    },
  },
  required: ["projects"],
};

// ---------- voucher (IX-59 / vendor bill) extraction from an image or PDF ----------
export interface ExtractedVoucherParticular { desc: string; qty?: number; unit?: string; rate?: number; amount?: number; }
export interface ExtractedVoucher {
  payee_name?: string; head_of_service?: string; narrative?: string;
  particulars?: ExtractedVoucherParticular[];
  gst_rate?: number; tds_rate?: number; work_from?: string; work_to?: string;
}

const VOUCHER_PROMPT = `You are reading a hand-written or printed Indian Forest Department IX-59 payment voucher (मजदूरी/सामग्री भुगतान पत्रक) OR a vendor bill / GST invoice. Extract its content.
Return ONLY valid JSON (no markdown) of this shape:
{"payee_name":"who is being paid — vendor/firm or labourer name","head_of_service":"the scheme / मद / Head of Service line if present (keep as written)","narrative":"the full particulars preamble paragraph as written (keep Hindi text verbatim)","particulars":[{"desc":"line-item description","qty":0,"unit":"","rate":0,"amount":0}],"gst_rate":0,"tds_rate":0,"work_from":"YYYY-MM-DD","work_to":"YYYY-MM-DD"}
RULES: amounts are absolute rupees (expand लाख). If the bill shows CGST% + SGST% separately, gst_rate = their SUM (e.g. 9+9 = 18). tds_rate = the TDS % if shown (e.g. 2), else 0. Include EVERY line item. Keep Hindi text as written. Use "" or 0 for anything absent. Dates in ISO (YYYY-MM-DD) when readable, else "".`;

/** Extract one voucher's content from an image (jpeg/png/webp) or PDF. */
export async function extractVoucherFromMedia(base64: string, mime: string): Promise<ExtractedVoucher> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Extraction is not configured (GEMINI_API_KEY missing).");
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";
  const generationConfig: Record<string, unknown> = {
    responseMimeType: "application/json",
    temperature: 0.1,
    maxOutputTokens: 16384,
    ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
  };
  const body = {
    contents: [{ parts: [{ text: VOUCHER_PROMPT }, { inline_data: { mime_type: mime, data: base64 } }] }],
    generationConfig,
  };
  let lastErr = "";
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await callGemini(model, key, body);
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (!text) { lastErr = "empty response"; await new Promise((r) => setTimeout(r, 1200 * attempt)); continue; }
      let parsed: ExtractedVoucher | null = null;
      try { parsed = JSON.parse(text); }
      catch { const m = text.match(/\{[\s\S]*\}/); try { if (m) parsed = JSON.parse(m[0]); } catch { /* ignore */ } }
      if (!parsed) { lastErr = "unparseable JSON"; await new Promise((r) => setTimeout(r, 1200 * attempt)); continue; }
      return parsed;
    }
    const bt = await res.text().catch(() => "");
    lastErr = `HTTP ${res.status}: ${bt.slice(0, 200)}`;
    if (res.status === 401 || res.status === 403) throw new Error("Gemini credential invalid/blocked.");
    if (res.status === 429) throw new Error("Gemini quota exceeded (429) — retry later.");
    if (!RETRIABLE.has(res.status)) throw new Error("Gemini error — " + lastErr);
    await new Promise((r) => setTimeout(r, Math.min(16000, 1500 * 2 ** (attempt - 1))));
  }
  throw new Error("Gemini failed after retries — " + lastErr);
}

export interface ExtractedWork { name: string; category?: string; amount?: number; qty?: number; unit?: string; rate?: number; }
export interface ExtractedSub { name: string; sanctioned?: number; works?: ExtractedWork[]; }
export interface ExtractedProject { name: string; compartment?: string; range?: string; scheme?: string; kind?: string; year?: string; area_ha?: number; subprojects?: ExtractedSub[]; }
export interface ExtractResult { projects: ExtractedProject[]; }

const RETRIABLE = new Set([429, 500, 502, 503, 504]);

/** Call Gemini generateContent; tries ?key= first, falls back to Bearer on auth error. */
async function callGemini(model: string, key: string, body: unknown): Promise<Response> {
  const base = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`;
  let res = await fetch(`${base}?key=${encodeURIComponent(key)}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (res.status === 401 || res.status === 403) {
    // maybe it's an OAuth access token → try Authorization: Bearer
    res = await fetch(base, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
    });
  }
  return res;
}

/** Upload a large PDF via the Gemini File API (avoids the ~20MB inline limit). */
async function uploadPdf(bytes: Buffer, key: string): Promise<string> {
  const up = await fetch(`https://generativelanguage.googleapis.com/upload/v1beta/files?key=${encodeURIComponent(key)}`, {
    method: "POST",
    headers: { "X-Goog-Upload-Protocol": "raw", "Content-Type": "application/pdf" },
    body: bytes as unknown as BodyInit,
  });
  if (!up.ok) throw new Error(`File upload failed: HTTP ${up.status}`);
  let file = (await up.json()).file;
  for (let i = 0; i < 30 && file?.state === "PROCESSING"; i++) {
    await new Promise((r) => setTimeout(r, 2000));
    const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/${file.name}?key=${encodeURIComponent(key)}`);
    file = await r.json();
  }
  if (file?.state !== "ACTIVE") throw new Error(`Uploaded file not ACTIVE (state=${file?.state}).`);
  return file.uri;
}

/** Extract from raw PDF bytes: inline for small files, File API for large/scanned ones. */
export async function extractFromPdfBytes(bytes: Buffer, ranges?: string[]): Promise<ExtractResult> {
  if (bytes.length < 15 * 1024 * 1024) return extractFromPdf(bytes.toString("base64"), ranges);
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Extraction is not configured (GEMINI_API_KEY missing).");
  const uri = await uploadPdf(bytes, key);
  return runGenerate([{ file_data: { mime_type: "application/pdf", file_uri: uri } }], ranges);
}

export async function extractFromPdf(base64Pdf: string, ranges?: string[]): Promise<ExtractResult> {
  return runGenerate([{ inline_data: { mime_type: "application/pdf", data: base64Pdf } }], ranges);
}

async function runGenerate(pdfPart: Record<string, unknown>[], ranges?: string[]): Promise<ExtractResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Extraction is not configured (GEMINI_API_KEY missing).");
  const model = process.env.GEMINI_MODEL || "gemini-3.5-flash-lite";

  const generationConfig: Record<string, unknown> = {
    // NOTE: a strict responseSchema makes Gemini return {projects:[]} for some
    // dense/varied coupe plans — JSON mode + the prompt's structure spec is more
    // robust (fields are normalized on import). Schema kept for reference only.
    responseMimeType: "application/json",
    temperature: 0.1,
    maxOutputTokens: 65536,          // dense multi-year coupe plans → avoid truncation
    ...(model.startsWith("gemini-2.5") ? { thinkingConfig: { thinkingBudget: 0 } } : {}),
  };
  const body = {
    contents: [{ parts: [{ text: buildPrompt(ranges) }, ...pdfPart] }],
    generationConfig,
  };
  void RESPONSE_SCHEMA;

  let lastErr = "";
  const MAX = 6;
  for (let attempt = 1; attempt <= MAX; attempt++) {
    const res = await callGemini(model, key, body);
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (!text) {
        lastErr = "empty response (possible truncation)";
        await new Promise((r) => setTimeout(r, 1500 * attempt));
        continue;
      }
      let parsed: ExtractResult | null = null;
      try { parsed = JSON.parse(text); }
      catch {
        const m = text.match(/\{[\s\S]*\}/);
        try { if (m) parsed = JSON.parse(m[0]); } catch { /* fall through */ }
      }
      if (!parsed) { lastErr = "unparseable JSON (truncated?)"; await new Promise((r) => setTimeout(r, 1500 * attempt)); continue; }
      if (!parsed.projects || !Array.isArray(parsed.projects)) parsed = { projects: [] };
      // Gemini flakily returns {projects:[]} for dense docs — retry an empty extraction
      if (parsed.projects.length === 0 && attempt < MAX) {
        lastErr = "empty extraction (0 projects) — retrying";
        await new Promise((r) => setTimeout(r, 1200 * attempt));
        continue;
      }
      return parsed;
    }
    const bodyText = await res.text().catch(() => "");
    lastErr = `HTTP ${res.status}: ${bodyText.slice(0, 300)}`;
    if (res.status === 401 || res.status === 403)
      throw new Error("Gemini credential invalid/blocked. Provide a valid AIza API key with the Generative Language API enabled.");
    if (res.status === 429)
      throw new Error("Gemini quota exceeded (429). The current key is rate/quota-limited — use a billed AIza key or retry later.");
    if (!RETRIABLE.has(res.status)) throw new Error("Gemini error — " + lastErr);
    await new Promise((r) => setTimeout(r, Math.min(16000, 1500 * 2 ** (attempt - 1))));
  }
  throw new Error("Gemini failed after retries — " + lastErr);
}
