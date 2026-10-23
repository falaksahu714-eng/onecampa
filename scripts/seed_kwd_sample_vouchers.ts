/**
 * Seed two reference IX-59 vouchers into Kawardha (KWD): a labour-payment voucher
 * (3-worker list) and a material voucher (First Aid Box, vendor GST invoice).
 *
 * New content model: the whole particulars are free text in `narrative`, exactly as
 * written on the handwritten voucher; `total_amount` is the final payable; `particulars` is [].
 *
 * Re-seedable — deletes any earlier copy of each sample (matched on a narrative signature)
 * and re-inserts the corrected version.
 *
 *   pnpm tsx scripts/seed_kwd_sample_vouchers.ts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});

(async () => {
  const { data: div } = await db.from("divisions").select("id,code").eq("code", "KWD").maybeSingle();
  if (!div) { console.error("✗ KWD division not found"); process.exit(1); }
  // seed into Kawardha Range so the Maker (RFO) + Checker (SDO) test logins are in scope
  const { data: rng } = await db.from("ranges").select("id,name").eq("division_id", div.id).eq("name", "Kawardha Range").maybeSingle();
  const range_id = rng?.id;
  if (!range_id) { console.error("✗ Kawardha Range not found"); process.exit(1); }
  // raised (verified) by the range_maker (Ranger); left pending the SDO's certification for the demo
  const { data: maker } = await db.from("users").select("id").eq("division_id", div.id).eq("role", "range_maker").eq("range_id", range_id).maybeSingle();
  const actor = maker?.id ?? null;

  const now = new Date().toISOString();
  const samples = [
    {
      // signature used to find & delete any earlier copy (old payee-based version included)
      sig: "दमगढ़ नाला",
      oldPayees: ["नेहरु एवं अन्य 02 श्रमिक"],
      head_of_service: "राज्य केम्पा योजना — दमगढ़ नाला 2020-21 (नरवा विकास योजना) मरम्मत कार्य 2025-26",
      narrative:
        "राशि भुगतान किया गया श्री नेहरु पिता ईश्वर, साकिन-दमगढ़ एवं अन्य 02 श्रमिकों को, बाबत राज्य केम्पा योजना के तहत नरवा विकास योजना अंतर्गत दमगढ़ नाला वर्ष 2020-21 में 425(ग) रपटा निर्माण कार्य हेतु पानी ढुलाई (दूरी 2.00 कि.मी.) दिनांक 22.03.2026 से 15.04.2026 तक कराये गये कार्य का श्रमिक भुगतान निम्नानुसार :-\n\n" +
        "1. नेहरु / ईश्वर — बैंक खाता क्रं. 77041611193 · IFSC CRGB0008254 — 24 मा.दि. × ₹355 = ₹8,520\n" +
        "2. जागृति / महावीर — बैंक खाता क्रं. 40755813667 · IFSC SBIN0002880 — 19 मा.दि. × ₹355 = ₹6,745\n" +
        "3. निशा / महावीर — बैंक खाता क्रं. 32033677759 · IFSC SBIN0003753 — 19 मा.दि. × ₹355 = ₹6,745\n\n" +
        "कुल योग = ₹22,010 /-\n(अक्षरे रुपये बाईस हजार दस मात्र)",
      total_amount: 22010,
      amount_words: "Rupees Twenty Two Thousand Ten Only",
      work_from: "2026-03-22", work_to: "2026-04-15",
    },
    {
      sig: "GEETA AROGYA AGENCY",
      oldPayees: ["GEETA AROGYA AGENCY"],
      head_of_service: "राज्य केम्पा मद — आस्था मूलक कार्य, रेंगाखार परिक्षेत्र (सामग्री प्रदाय)",
      narrative:
        "राशि भुगतान किया गया GEETA AROGYA AGENCY, F-4 City Center Complex, Shiv Talkies Road का बिल क्रं. 0519 दिनांक 02.06.2026 के द्वारा राज्य केम्पा मद अंतर्गत आस्था मूलक कार्य रेंगाखार परिक्षेत्र हेतु निम्नानुसार सामग्री प्रदाय करने बाबत :-\n\n" +
        "1. FIRST AID BOX (HSN 3924) — 115 Nos × ₹2,169.50 = ₹2,49,492.50\n\n" +
        "योग (सामग्री मूल्य) = ₹2,49,492.50\n" +
        "जोड़ें CGST @ 9% = ₹22,454.32\n" +
        "जोड़ें SGST @ 9% = ₹22,454.32\n" +
        "योग = ₹2,94,401.15\n" +
        "घटाएँ TDS @ 2% = ₹4,990.00\n" +
        "भुगतान योग्य राशि = ₹2,89,411 /-\n(अक्षरे रुपये दो लाख नवासी हजार चार सौ ग्यारह मात्र)",
      total_amount: 289411,
      amount_words: "Rupees Two Lakh Eighty Nine Thousand Four Hundred Eleven Only",
      work_from: "2026-06-02", work_to: "2026-06-02",
    },
  ];

  // remove earlier copies (old or current) so re-running always leaves the corrected versions
  for (const s of samples) {
    await db.from("vouchers").delete().eq("division_id", div.id).ilike("narrative", `%${s.sig}%`);
    for (const p of s.oldPayees) await db.from("vouchers").delete().eq("division_id", div.id).eq("payee_name", p);
  }

  // next challan numbers in the VCH-KWD-2026- sequence (after cleanup)
  const prefix = "VCH-KWD-2026-";
  const { data: last } = await db.from("vouchers").select("challan_no").like("challan_no", `${prefix}%`).order("challan_no", { ascending: false }).limit(1);
  let n = last?.[0] ? parseInt(String(last[0].challan_no).slice(prefix.length), 10) || 0 : 0;

  for (const s of samples) {
    n += 1;
    const challan_no = prefix + String(n).padStart(4, "0");
    const { error } = await db.from("vouchers").insert({
      challan_no, division_id: div.id, range_id, project_id: null, subproject_id: null, work_id: null,
      head_of_service: s.head_of_service, narrative: s.narrative,
      payee_name: null, payee_contact: null,
      particulars: [],
      labour_mandays: null, labour_rate: null, labour_amount: null,
      gst_rate: null, gst_amount: null, tds_rate: null, tds_amount: null,
      total_amount: s.total_amount, net_payable: s.total_amount, amount_words: s.amount_words,
      work_from: s.work_from, work_to: s.work_to,
      // Ranger-verified only; the SDO certifies in-app to flip the उप वनमंडलाधिकारी box to verified
      status: "raised", raised_by: actor, raised_at: now, certified_by: null, certified_at: null, passed_by: null, passed_at: null,
      created_at: now,
    });
    if (error) { console.error(`✗ ${challan_no}: ${error.message}`); continue; }
    console.log(`✓ ${challan_no} — ${s.sig} (₹${s.total_amount})`);
  }
  process.exit(0);
})();
