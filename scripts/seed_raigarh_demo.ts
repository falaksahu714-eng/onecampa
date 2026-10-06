/**
 * Seed curated DEMO project data into Raigarh (RAI) so the Projects tree / dashboard /
 * voucher walkthrough has content, and make the RAI+BAS demo officers log straight in
 * (must_change_password = false) for a smooth recorded walkthrough.
 *
 * Content is modelled on the Surajpur "Gap plantation" coupe. Idempotent.
 *   pnpm tsx scripts/seed_raigarh_demo.ts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});
const SOURCE = "raigarh-demo-seed";

type Work = { name: string; category: "labour" | "material" | "composite"; amount: number; qty?: number; unit?: string; rate?: number };
type Sub = { name: string; sanctioned: number; works: Work[] };
type Proj = { name: string; scheme: string; year: string; kind: "anr" | "campa"; area_ha: number; range: string; subs: Sub[] };

const PROJECTS: Proj[] = [
  {
    name: "गैप रोपण (Gap Plantation) — कक्ष 47 · 2.6 हे",
    scheme: "CAMPA", year: "2026-27", kind: "campa", area_ha: 2.6, range: "Raigarh",
    subs: [{
      name: "वर्ष 2026-27", sanctioned: 512000,
      works: [
        { name: "भूमि तैयारी एवं गड्ढा खुदाई (30x30x30 सेमी)", category: "labour", amount: 132000, qty: 2600, unit: "गड्ढा", rate: 50 },
        { name: "पौधरोपण — 2600 पौधे (रोपण मजदूरी)", category: "composite", amount: 182000, qty: 2600, unit: "पौधा", rate: 70 },
        { name: "जल एवं नमी संरक्षण (SMC) कार्य", category: "labour", amount: 88000 },
        { name: "सुरक्षा, सिंचाई एवं रखरखाव (प्रथम वर्ष)", category: "labour", amount: 110000 },
      ],
    }],
  },
  {
    name: "बांस रोपण (Bamboo Plantation) — कक्ष 112 · 4.0 हे",
    scheme: "CAMPA", year: "2026-27", kind: "campa", area_ha: 4.0, range: "Raigarh",
    subs: [{
      name: "वर्ष 2026-27", sanctioned: 640000,
      works: [
        { name: "भूमि तैयारी एवं संरेखण", category: "labour", amount: 150000 },
        { name: "बांस पौध सामग्री क्रय — 1600 पौधे", category: "material", amount: 240000, qty: 1600, unit: "पौधा", rate: 150 },
        { name: "रोपण एवं खाद प्रयोग", category: "composite", amount: 160000 },
        { name: "रखरखाव एवं सुरक्षा", category: "labour", amount: 90000 },
      ],
    }],
  },
  {
    name: "प्राकृतिक पुनर्जनन सहायता (ANR) — कक्ष 205 · 10.0 हे",
    scheme: "State Plan", year: "2026-27", kind: "anr", area_ha: 10.0, range: "Raigarh",
    subs: [{
      name: "वर्ष 2026-27", sanctioned: 450000,
      works: [
        { name: "झाड़ी सफाई एवं कूप कटाई", category: "labour", amount: 120000 },
        { name: "मृदा कार्य एवं कंटूर ट्रेंच", category: "labour", amount: 160000 },
        { name: "आग रेखा (Fire line) निर्माण", category: "labour", amount: 80000 },
        { name: "सीमा स्तंभ एवं संकेतक", category: "material", amount: 90000 },
      ],
    }],
  },
];

(async () => {
  const { data: div } = await db.from("divisions").select("id,code").in("code", ["RAI", "BAS"]);
  const rai = (div ?? []).find((d: any) => d.code === "RAI");
  if (!rai) { console.error("✗ RAI not seeded — run `pnpm seed --division=RAI` first."); process.exit(1); }

  // 1) Smooth login for all demo accounts (RAI + BAS): skip forced password change.
  const demoEmails = [
    "admin.raigarh@forestfinance.in", "dfo.raigarh@forestfinance.in", "rfo.raigarh@forestfinance.in", "sdo.raigarh@forestfinance.in",
    "admin.bastar@forestfinance.in", "dfo.bastar@forestfinance.in", "rfo.bastar@forestfinance.in", "sdo.bastar@forestfinance.in",
  ];
  const { error: upErr } = await db.from("users").update({ must_change_password: false }).in("email", demoEmails);
  console.log(upErr ? `✗ password-flag update: ${upErr.message}` : `✓ ${demoEmails.length} demo accounts set to log in directly (must_change_password = false)`);

  // 2) Look up Raigarh range + an admin as created_by.
  const { data: ranges } = await db.from("ranges").select("id,name").eq("division_id", rai.id);
  const rangeByName = new Map((ranges ?? []).map((r: any) => [r.name, r.id]));
  const { data: admin } = await db.from("users").select("id").eq("role", "admin").eq("division_id", rai.id).limit(1).maybeSingle();

  let nProj = 0, nWork = 0;
  for (const p of PROJECTS) {
    const { data: exists } = await db.from("projects").select("id").eq("division_id", rai.id).eq("name", p.name).eq("source_pdf", SOURCE).maybeSingle();
    if (exists) { console.log("· skip (exists)", p.name); continue; }
    const { data: proj, error } = await db.from("projects").insert({
      division_id: rai.id, range_id: rangeByName.get(p.range) ?? null, name: p.name, scheme: p.scheme,
      year: p.year, kind: p.kind, area_ha: p.area_ha, source_pdf: SOURCE, created_by: admin?.id ?? null,
    }).select("id").single();
    if (error || !proj) { console.warn("✗ project", p.name, error?.message); continue; }
    for (const s of p.subs) {
      const { data: sub } = await db.from("subprojects").insert({
        project_id: proj.id, division_id: rai.id, name: s.name, sanctioned: s.sanctioned,
      }).select("id").single();
      if (!sub) continue;
      const works = s.works.map((w) => ({
        subproject_id: sub.id, project_id: proj.id, division_id: rai.id, name: w.name,
        category: w.category, amount: w.amount, qty: w.qty ?? null, unit: w.unit ?? null, rate: w.rate ?? null,
      }));
      await db.from("works").insert(works); nWork += works.length;
    }
    nProj++;
    console.log("✓ project", p.name);
  }
  console.log(`\nDone. ${nProj} demo projects · ${nWork} works into Raigarh.`);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
