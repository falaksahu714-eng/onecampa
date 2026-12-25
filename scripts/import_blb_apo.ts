/**
 * Import the Balodabazar State-CAMPA APO 2025-26 progress table (5-page PDF) into BLB as
 * projects → subproject(year) → works, with the sanctioned (स्वीकृत आर्थिक) amount per work.
 *
 * Gemini extracts every data row; rows are grouped by (range + मद/scheme) into a project.
 * Idempotent: projects are tagged source_pdf = SOURCE and skipped if already present.
 *
 *   pnpm tsx scripts/import_blb_apo.ts "/Users/vipinkumargautam/Downloads/APO Sep 2025-26 PDF.pdf"
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const SOURCE = "blb-apo-2025-26";
const PDF = process.argv[2] || "/Users/vipinkumargautam/Downloads/APO Sep 2025-26 PDF.pdf";

// Hindi range (परिक्षेत्र) → English leaf range created in seed.ts
const RANGE_MAP: Record<string, string> = {
  "बलौदाबाजार": "Balodabazar", "भाटापारा": "Bhatapara", "कसडोल": "Kasdol", "सोनाखान": "Sonakhan",
  "अर्जुनी": "Arjuni", "बारनवापारा": "Baranwapara", "कोठारी": "Kothari", "बल्दाकछार": "Baldakachhar",
  "बन्दाकछार": "Baldakachhar", "लवन": "Lawan", "देवपुर": "Devpur",
};
function engRange(hi?: string): string | null {
  if (!hi) return null;
  const t = hi.trim();
  if (RANGE_MAP[t]) return RANGE_MAP[t];
  for (const [k, v] of Object.entries(RANGE_MAP)) if (t.includes(k)) return v;
  return null;
}
function categoryOf(work: string): "labour" | "material" | "composite" {
  const w = (work || "").toLowerCase();
  if (/रोपण|plantation|पौधरोपण/.test(w)) return "composite";
  if (/सामग्री|बीज|पौध|material|वाहन|चालक|p\.?o\.?l|pol|क्रय|ढकना|कुर्सी|कुओं/.test(w)) return "material";
  return "labour"; // अग्नि सुरक्षा, गड्ढा, सफाई, मृदा, मजदूरी, maintenance …
}
const num = (x: any) => { const n = parseFloat(String(x ?? "").replace(/[₹,\s]/g, "")); return Number.isFinite(n) ? n : 0; };

const PROMPT = `You are extracting a Government of Chhattisgarh State-CAMPA "APO" (Annual Plan of Operations) progress table for वनमंडल बलौदाबाजार (Balodabazar Forest Division), year 2025-26.

The PDF has ~5 pages. Each page is a wide table. Columns (left to right):
क्र. | ए.पी.ओ वर्ष | परिक्षेत्र(range) | विधानसभा | परियोजना का नाम | मद का नाम(head/scheme) | कार्य का नाम(work) | कार्य वर्ष | स्थल/कक्ष(location) | स्वीकृति क्र./दिनांक | स्वीकृत भौतिक | स्वीकृत आर्थिक(sanctioned ₹) | उपलब्धि भौतिक | उपलब्धि आर्थिक | माह में व्यय | कुल व्यय | रोपित पौधे | कार्य की स्थिति(status) | रिमार्क

Return STRICT JSON: {"rows":[{"range":"<Hindi परिक्षेत्र>","constituency":"<विधानसभा>","project":"<परियोजना>","scheme":"<मद का नाम>","work":"<कार्य का नाम>","year":"<कार्य वर्ष>","location":"<स्थल/कक्ष>","sanctioned":<स्वीकृत आर्थिक number>,"spent":<कुल व्यय number>,"status":"<स्थिति>"}]}

Rules:
- Output EVERY data row across ALL pages. Ignore the bold yellow SUB-TOTAL rows (they only sum the rows above).
- Many cells are MERGED (परिक्षेत्र, परियोजना, मद span several rows). FILL THEM DOWN so every row has its range, project and scheme.
- Numbers: digits only, no commas/₹ (e.g. 2604407). Use the स्वीकृत आर्थिक column for "sanctioned".
- Keep Hindi text as-is. If a cell is empty use "".`;

async function extractRows(bytes: Buffer): Promise<any[]> {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const body = {
    contents: [{ parts: [{ text: PROMPT }, { inline_data: { mime_type: "application/pdf", data: bytes.toString("base64") } }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 65536, thinkingConfig: { thinkingBudget: 0 } },
  };
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = await res.json();
      const text = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      let parsed: any = null;
      try { parsed = JSON.parse(text); } catch { const m = text.match(/\{[\s\S]*\}/); if (m) try { parsed = JSON.parse(m[0]); } catch {} }
      if (parsed?.rows?.length) return parsed.rows;
      console.log(`  attempt ${attempt}: ${parsed ? "0 rows" : "unparseable"}, retrying…`);
    } else {
      console.log(`  attempt ${attempt}: HTTP ${res.status}`);
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  throw new Error("Gemini APO extraction failed");
}

(async () => {
  const { data: div } = await db.from("divisions").select("id").eq("code", "BLB").single();
  if (!div) throw new Error("BLB division not found");
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", div.id);
  const rangeId = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));
  const { data: admin } = await db.from("users").select("id").eq("division_id", div.id).eq("role", "admin").maybeSingle();

  console.log("Extracting APO rows with Gemini…");
  const rows = await extractRows(readFileSync(PDF));
  console.log(`✓ ${rows.length} rows extracted`);

  // group by (range + scheme) → project
  type Proj = { range: string | null; scheme: string; project: string; works: { name: string; amount: number; category: string }[] };
  const groups = new Map<string, Proj>();
  let totalSanctioned = 0;
  for (const r of rows) {
    const scheme = (r.scheme || r.project || "कार्य").toString().trim();
    const eng = engRange(r.range);
    const key = `${eng ?? "—"}||${scheme}`;
    if (!groups.has(key)) groups.set(key, { range: eng, scheme, project: (r.project || "").toString().trim(), works: [] });
    const amount = num(r.sanctioned);
    totalSanctioned += amount;
    const wname = [r.work, r.location].map((x: any) => (x ?? "").toString().trim()).filter(Boolean).join(" · ") || scheme;
    groups.get(key)!.works.push({ name: wname, amount, category: categoryOf(r.work) });
  }
  console.log(`→ ${groups.size} projects · ₹${totalSanctioned.toLocaleString("en-IN")} total sanctioned\n`);

  let nProj = 0, nWork = 0, skipped = 0;
  for (const g of groups.values()) {
    const pname = g.project && g.project !== g.scheme ? `${g.scheme} — ${g.project}${g.range ? ` (${g.range})` : ""}` : `${g.scheme}${g.range ? ` — ${g.range}` : ""}`;
    const { data: exists } = await db.from("projects").select("id").eq("division_id", div.id).eq("name", pname).eq("source_pdf", SOURCE).maybeSingle();
    if (exists) { skipped++; continue; }
    const sanctioned = g.works.reduce((s, w) => s + w.amount, 0);
    const { data: proj, error } = await db.from("projects").insert({
      division_id: div.id, range_id: g.range ? rangeId.get(g.range) ?? null : null, name: pname,
      scheme: "State CAMPA", year: "2025-26", kind: "campa", source_pdf: SOURCE, created_by: admin?.id ?? null,
    }).select("id").single();
    if (error || !proj) { console.warn("✗ project", pname, error?.message); continue; }
    const { data: sub } = await db.from("subprojects").insert({ project_id: proj.id, division_id: div.id, name: "वर्ष 2025-26", sanctioned }).select("id").single();
    if (sub) {
      const works = g.works.map((w) => ({ subproject_id: sub.id, project_id: proj.id, division_id: div.id, name: w.name.slice(0, 300), category: w.category, amount: w.amount }));
      await db.from("works").insert(works); nWork += works.length;
    }
    nProj++;
    console.log(`✓ ${pname}  ·  ${g.works.length} works · ₹${sanctioned.toLocaleString("en-IN")}`);
  }
  console.log(`\nDone. ${nProj} projects (${skipped} already present) · ${nWork} works imported into Balodabazar.`);
  process.exit(0);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
