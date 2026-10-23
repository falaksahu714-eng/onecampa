/**
 * One-off: import a Krutidev-encoded CA/CAMPA estimate sheet (dumped to a text file by
 * openpyxl) into forest.* for a given division. Gemini decodes Krutidev → Unicode Hindi
 * and structures it into project → year-subprojects → works; we then insert it.
 *
 *   pnpm tsx scripts/import_xlsx_coupe.ts <dump.txt> --division=SUR --source="<orig filename>"
 */
import { createClient } from "@supabase/supabase-js";
import { readFileSync } from "fs";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const CATS = new Set(["labour", "material", "composite"]);

const args = process.argv.slice(2);
const dumpPath = args.find((a) => !a.startsWith("--"))!;
const code = (args.find((a) => a.startsWith("--division="))?.split("=")[1] || "SUR").toUpperCase();
const source = args.find((a) => a.startsWith("--source="))?.split("=")[1] || "coupe.xlsx";

const PROMPT = `You are given a dump of an Indian Forest Department CA/CAMPA plantation estimate spreadsheet.
The Hindi text is in KRUTIDEV legacy font encoding (ASCII letters mapped to Devanagari glyphs).
Convert EVERY Hindi text to correct Unicode Devanagari while extracting.

Column legend per row: c4 = work description, c12 = quantity (कार्य मात्रा), c13 = unit (इकाई),
c14 = rate (दर), c17 = amount in absolute rupees (कुल राशि). Amounts are ALREADY absolute rupees — do NOT scale.
Rows are grouped by fiscal YEAR headers like "çFke o\\"kZ ¼2026&27½" (= प्रथम वर्ष (2026-27)), द्वितीय वर्ष, etc.
A "गोशवारा" table near the end lists each year's total राशि — use those as each year's "sanctioned".
Rows whose text contains "C;;" (व्यय subtotal), ";ksx" (योग), or "egk;ksx" (महायोग) are SUBTOTALS — skip them as works.

Produce ONE project with one SUBPROJECT per fiscal year, each containing its work line-items.
category ∈ labour|material|composite (fencing/material/soil = material; plantation/weeding/digging/protection labour = labour; mixed = composite).

Output ONLY valid JSON (no markdown):
{"name":"चठरीखांचा भाग-2","compartment":"1084 RF","area_ha":14.73,"kind":"campa",
 "subprojects":[{"name":"प्रथम वर्ष (2026-27)","sanctioned":0,"works":[{"name":"...","category":"labour","qty":0,"unit":"...","rate":0,"amount":0}]}]}

SPREADSHEET DUMP:
`;

async function gemini(text: string): Promise<any> {
  const key = process.env.GEMINI_API_KEY!;
  const model = process.env.GEMINI_MODEL || "gemini-2.5-flash";
  const body = {
    contents: [{ parts: [{ text: PROMPT + text }] }],
    generationConfig: { responseMimeType: "application/json", temperature: 0.1, maxOutputTokens: 65536, thinkingConfig: { thinkingBudget: 0 } },
  };
  for (let attempt = 1; attempt <= 5; attempt++) {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body),
    });
    if (res.ok) {
      const data = await res.json();
      const out = data?.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      if (out) { try { return JSON.parse(out); } catch { const m = out.match(/\{[\s\S]*\}/); if (m) return JSON.parse(m[0]); } }
    } else if (![429, 500, 502, 503, 504].includes(res.status)) {
      throw new Error(`Gemini HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
    }
    await new Promise((r) => setTimeout(r, 1500 * attempt));
  }
  throw new Error("Gemini failed after retries");
}

(async () => {
  const dump = readFileSync(dumpPath, "utf8");
  console.log(`Decoding + structuring via Gemini (${dump.length} chars) …`);
  const p = await gemini(dump);
  const subs = p.subprojects || [];
  const workCount = subs.reduce((n: number, s: any) => n + (s.works?.length || 0), 0);
  console.log(`✓ Extracted: "${p.name}" · कक्ष ${p.compartment} · ${p.area_ha} ha · ${subs.length} year-phases · ${workCount} works`);

  const { data: div } = await db.from("divisions").select("id").eq("code", code).single();
  if (!div) { console.error(`✗ Division ${code} not found`); process.exit(1); }
  const { data: admin } = await db.from("users").select("id").eq("role", "admin").eq("division_id", div.id).limit(1).maybeSingle();
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", div.id);
  const rangeByName = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));
  const rangeId = p.range ? rangeByName.get(String(p.range).trim()) ?? null : null;

  const base = (p.name || "Coupe").trim();
  const idParts = [p.compartment ? `कक्ष ${p.compartment}` : "", p.area_ha ? `${p.area_ha} हे` : ""].filter(Boolean).join(" · ");
  const name = idParts ? `${base} — ${idParts}` : base;

  const { data: exists } = await db.from("projects").select("id").eq("division_id", div.id).eq("name", name).eq("source_pdf", source).maybeSingle();
  if (exists) { console.log("· already imported — nothing to do."); return; }

  const { data: proj, error } = await db.from("projects").insert({
    division_id: div.id, range_id: rangeId, name, scheme: p.scheme || "CAMPA",
    year: subs[0]?.name?.match(/20\d{2}-\d{2}/)?.[0] || null, kind: p.kind === "anr" ? "anr" : "campa",
    area_ha: p.area_ha ?? null, source_pdf: source, created_by: admin?.id ?? null,
  }).select("id").single();
  if (error || !proj) { console.error("✗ project insert failed:", error?.message); process.exit(1); }

  let inserted = 0;
  for (const sp of subs) {
    const { data: sub } = await db.from("subprojects").insert({
      project_id: proj.id, division_id: div.id, name: (sp.name || "Year").trim(), sanctioned: sp.sanctioned ?? null,
    }).select("id").single();
    if (!sub) continue;
    const works = (sp.works || []).filter((w: any) => w.name).map((w: any) => ({
      subproject_id: sub.id, project_id: proj.id, division_id: div.id, name: String(w.name).trim(),
      category: CATS.has(w.category) ? w.category : "labour",
      amount: Number(w.amount) || 0, qty: w.qty ?? null, unit: w.unit || null, rate: w.rate ?? null,
    }));
    if (works.length) { await db.from("works").insert(works); inserted += works.length; }
  }
  console.log(`✓ Imported project "${name}" into ${code} — ${subs.length} year-phases, ${inserted} works.`);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
