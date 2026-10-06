/**
 * Load a division's compartments (वनकक्ष) from its Division-Details PDF into
 * forest.compartments (creating beats + circles), using Gemini to parse the
 * Krutidev/scanned PDF into structured data.
 *
 *   pnpm tsx scripts/load_compartments.ts --division=KWD "/path/to/Didision Datils.pdf"
 *   pnpm tsx scripts/load_compartments.ts --division=SUR "/path/to/Surajpur Division Compartment Details.pdf"
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const KEY = process.env.GEMINI_API_KEY!;
const MODEL = process.env.GEMINI_MODEL || "gemini-2.5-flash";

interface DivPromptCfg { heading: string; ranges: string[]; hindiMap: string; defaultPdf?: string }
const DIVISIONS: Record<string, DivPromptCfg> = {
  KWD: {
    heading: "Kawardha Division",
    ranges: ["Kawardha Range", "Taregaon Range", "S.Lohara Range", "Rengakhar Range", "Khara Range", "East Pandriya Range", "West Pandriya Range"],
    hindiMap: "कवर्धा→Kawardha Range, तरेगांव→Taregaon Range, सहसपुर लोहारा/स.लोहारा→S.Lohara Range, रेंगाखार→Rengakhar Range, खारा→Khara Range, पंडरिया पूर्व→East Pandriya Range, पंडरिया पश्चिम→West Pandriya Range",
    defaultPdf: "/Users/vipinkumargautam/forest-dash/Didision Datils.pdf",
  },
  SUR: {
    heading: "Surajpur Division",
    ranges: ["Surajpur", "Ramanujnagar", "Kudargarh", "Biharpur", "Ghui", "Pratappur"],
    hindiMap: "सूरजपुर→Surajpur, रामानुजनगर→Ramanujnagar, कुदरगढ़/कुदरगढ→Kudargarh, बिहारपुर→Biharpur, घुई→Ghui, प्रतापपुर→Pratappur",
    defaultPdf: "/Users/vipinkumargautam/Downloads/Surajpur Division Compartment Details.pdf",
  },
  // RAI (demo) reuses the Surajpur compartment PDF, remapping its 6 Hindi ranges onto Raigarh's
  // 6 ranges so Raigarh gets a full beat/circle/compartment tree for the demo.
  RAI: {
    heading: "Raigarh Division",
    ranges: ["Raigarh", "Dharamjaigarh", "Kharsia", "Gharghoda", "Lailunga", "Baramkela"],
    hindiMap: "सूरजपुर→Raigarh, रामानुजनगर→Dharamjaigarh, कुदरगढ़/कुदरगढ→Kharsia, बिहारपुर→Gharghoda, घुई→Lailunga, प्रतापपुर→Baramkela",
    defaultPdf: "/Users/vipinkumargautam/Downloads/Surajpur Division Compartment Details.pdf",
  },
};

function buildPrompt(cfg: DivPromptCfg): string {
  return `This is a Chhattisgarh Forest Department compartment list (वनकक्ष) for ${cfg.heading}.
Columns (order may vary): उपवनमंडल/उप वनमंडल (sub-division) | परिक्षेत्र (range) | सहायक परिक्षेत्र/उप परिक्षेत्र (beat) | परिसर (circle) | RF/PF/OA | कक्ष क्रमांक/वनकक्ष (compartment number).
Extract EVERY row. For "range", normalize the परिक्षेत्र to EXACTLY one of:
${cfg.ranges.join(", ")}
(${cfg.hindiMap}).
For beat/circle transliterate the Hindi to readable English (or leave blank if unclear).
ctype is one of RF, PF, OA. number is the कक्ष क्रमांक value as text exactly as written (e.g. "47", "312", "P 240", "465", "OA/01").`;
}

const SCHEMA = {
  type: "OBJECT",
  properties: {
    compartments: {
      type: "ARRAY",
      items: {
        type: "OBJECT",
        properties: { range: { type: "STRING" }, beat: { type: "STRING" }, circle: { type: "STRING" }, ctype: { type: "STRING" }, number: { type: "STRING" } },
        required: ["range", "ctype", "number"],
      },
    },
  },
  required: ["compartments"],
};

async function gemini(base64: string, prompt: string) {
  const body = {
    contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: "application/pdf", data: base64 } }] }],
    generationConfig: { responseMimeType: "application/json", responseSchema: SCHEMA, temperature: 0 },
  };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent?key=${KEY}`, {
    method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${(await res.text()).slice(0, 300)}`);
  const data = await res.json();
  return JSON.parse(data.candidates[0].content.parts[0].text);
}

(async () => {
  const divArg = process.argv.find((a) => a.startsWith("--division="));
  const code = (divArg ? divArg.split("=")[1] : "KWD").toUpperCase();
  const cfg = DIVISIONS[code];
  if (!cfg) { console.error(`✗ Unknown division "${code}". Known: ${Object.keys(DIVISIONS).join(", ")}`); process.exit(1); }
  const pdfPath = process.argv.slice(2).find((a) => !a.startsWith("--")) || cfg.defaultPdf;
  if (!pdfPath) { console.error("✗ No PDF path given."); process.exit(1); }

  console.log(`Parsing ${pdfPath} for ${cfg.heading} (${code}) with Gemini…`);
  const b64 = readFileSync(pdfPath).toString("base64");
  const { compartments } = await gemini(b64, buildPrompt(cfg));
  console.log("Gemini returned", compartments.length, "compartments");

  const { data: div } = await db.from("divisions").select("id").eq("code", code).single();
  if (!div) { console.error(`✗ Division ${code} not found — run "pnpm seed --division=${code}" first.`); process.exit(1); }
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", div!.id);
  const rangeId = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));

  const beatCache = new Map<string, string>();   // range|beat -> beat_id
  const circleCache = new Map<string, string>(); // beat|circle -> circle_id
  let inserted = 0, skippedRange = 0;

  for (const c of compartments) {
    const rid = rangeId.get(c.range);
    if (!rid) { skippedRange++; continue; }

    let beatId: string | null = null;
    if (c.beat?.trim()) {
      const bk = c.range + "|" + c.beat.trim();
      beatId = beatCache.get(bk) ?? null;
      if (!beatId) {
        let { data: b } = await db.from("beats").select("id").eq("range_id", rid).eq("name", c.beat.trim()).maybeSingle();
        if (!b) ({ data: b } = await db.from("beats").insert({ range_id: rid, division_id: div!.id, name: c.beat.trim() }).select("id").single());
        beatId = b!.id as string; beatCache.set(bk, beatId);
      }
    }
    let circleId: string | null = null;
    if (beatId && c.circle?.trim()) {
      const ck = beatId + "|" + c.circle.trim();
      circleId = circleCache.get(ck) ?? null;
      if (!circleId) {
        let { data: cir } = await db.from("circles").select("id").eq("beat_id", beatId).eq("name", c.circle.trim()).maybeSingle();
        if (!cir) ({ data: cir } = await db.from("circles").insert({ beat_id: beatId, name: c.circle.trim() }).select("id").single());
        circleId = cir!.id as string; circleCache.set(ck, circleId);
      }
    }
    const ctype = ["RF", "PF", "OA"].includes((c.ctype || "").toUpperCase()) ? c.ctype.toUpperCase() : "RF";
    const { error } = await db.from("compartments").insert({
      range_id: rid, division_id: div!.id, circle_id: circleId, number: String(c.number), ctype,
    });
    if (!error) inserted++;
  }
  console.log(`\nDone. Inserted ${inserted} compartments · ${beatCache.size} beats · ${circleCache.size} circles · ${skippedRange} skipped (range unmatched).`);
})().catch((e) => { console.error("ERROR:", e.message); process.exit(1); });
