/** Server-side Gemini PDF → structured project extraction. */

const EXTRACTION_PROMPT = `You extract structured project/budget data from Indian Forest Department
project reports (परियोजना प्रतिवेदन) for ANR (silvicultural coupe) and CAMPA (compensatory afforestation) schemes.

Map the document to this hierarchy:
- Each coupe / site / scheme block = a PROJECT (keep Hindi+English names as written).
- Each fiscal year within a project = a SUBPROJECT (e.g. "प्रथम वर्ष 2025-26").
- Each budget line item / table row = a WORK.

Rules:
- Amounts are ABSOLUTE rupees (expand लाख/lakh to full rupees; no abbreviations).
- subproject.sanctioned = the योग / total row for that year.
- work.category: "labour" | "material" | "composite" (use "composite" for per-hectare aggregate items like fencing).
- Include EVERY visible line item (सुरक्षा, फेंसिंग, अग्नि सुरक्षा, आदि). Omit numbers you cannot read reliably.
- kind: "anr" or "campa".`;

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

export interface ExtractedWork { name: string; category?: string; amount?: number; qty?: number; unit?: string; rate?: number; }
export interface ExtractedSub { name: string; sanctioned?: number; works?: ExtractedWork[]; }
export interface ExtractedProject { name: string; scheme?: string; kind?: string; year?: string; area_ha?: number; subprojects?: ExtractedSub[]; }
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
export async function extractFromPdfBytes(bytes: Buffer): Promise<ExtractResult> {
  if (bytes.length < 15 * 1024 * 1024) return extractFromPdf(bytes.toString("base64"));
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Extraction is not configured (GEMINI_API_KEY missing).");
  const uri = await uploadPdf(bytes, key);
  return runGenerate([{ file_data: { mime_type: "application/pdf", file_uri: uri } }]);
}

export async function extractFromPdf(base64Pdf: string): Promise<ExtractResult> {
  return runGenerate([{ inline_data: { mime_type: "application/pdf", data: base64Pdf } }]);
}

async function runGenerate(pdfPart: Record<string, unknown>[]): Promise<ExtractResult> {
  const key = process.env.GEMINI_API_KEY;
  if (!key) throw new Error("Extraction is not configured (GEMINI_API_KEY missing).");
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";

  const body = {
    contents: [{ parts: [{ text: EXTRACTION_PROMPT }, ...pdfPart] }],
    generationConfig: {
      responseMimeType: "application/json",
      responseSchema: RESPONSE_SCHEMA,
      temperature: 0.1,
      maxOutputTokens: 65536,          // dense multi-year coupe plans → avoid truncation
      thinkingConfig: { thinkingBudget: 0 }, // disable 2.5 "thinking" → ~5-10x faster
    },
  };

  let lastErr = "";
  for (let attempt = 1; attempt <= 4; attempt++) {
    const res = await callGemini(model, key, body);
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (!text) {
        // empty/truncated → retry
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
