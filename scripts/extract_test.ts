import { config } from "dotenv"; config({ path: ".env.local" });
import { readFileSync } from "fs";
import { extractFromPdf } from "../src/lib/gemini";
(async () => {
  const pdf = process.argv[2] || "/Users/vipinkumargautam/forest-dash/P5 AVI FAUNA JATGA 73 LAKH.pdf";
  const b64 = readFileSync(pdf).toString("base64");
  console.log("PDF:", (b64.length*0.75/1024).toFixed(0), "KB — calling Gemini…");
  const t = Date.now();
  const r = await extractFromPdf(b64);
  console.log(`extracted in ${((Date.now()-t)/1000).toFixed(1)}s · projects: ${r.projects.length}`);
  for (const p of r.projects) {
    const works = (p.subprojects||[]).reduce((a,s)=>a+(s.works?.length||0),0);
    console.log(`  · ${p.name} [${p.scheme||"?"} ${p.year||""}] — ${p.subprojects?.length||0} subs, ${works} works`);
  }
  const first = r.projects?.[0]?.subprojects?.[0]?.works?.slice(0,4);
  console.log("sample works:", JSON.stringify(first));
})().catch(e=>{console.error("EXTRACTION ERROR:", e.message); process.exit(1);});
