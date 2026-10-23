/**
 * Seed two reference IX-59 vouchers into Kawardha (KWD): a labour-payment voucher
 * (3-worker list) and a material voucher (First Aid Box, vendor GST invoice).
 * Idempotent — skips a sample if one with the same payee + total already exists.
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
  const { data: rng } = await db.from("ranges").select("id,name").eq("division_id", div.id).order("name").limit(1);
  const range_id = rng?.[0]?.id;
  if (!range_id) { console.error("✗ no KWD range"); process.exit(1); }
  const { data: admin } = await db.from("users").select("id").eq("division_id", div.id).eq("role", "admin").limit(1).maybeSingle();
  const actor = admin?.id ?? null;

  // next challan numbers in the VCH-KWD-2026- sequence
  const prefix = "VCH-KWD-2026-";
  const { data: last } = await db.from("vouchers").select("challan_no").like("challan_no", `${prefix}%`).order("challan_no", { ascending: false }).limit(1);
  let n = last?.[0] ? parseInt(String(last[0].challan_no).slice(prefix.length), 10) || 0 : 0;

  const now = new Date().toISOString();
  const samples = [
    {
      key: { payee_name: "नेहरु एवं अन्य 02 श्रमिक", total: 22010 },
      row: {
        head_of_service: "राज्य केम्पा योजना — दमगढ़ नाला 2020-21 (नरवा विकास योजना) मरम्मत कार्य 2025-26",
        narrative: "राशि भुगतान किया गया श्री नेहरु यल्द ईश्वर, साकिन-दमगढ़ एवं अन्य 02 श्रमिकों को बाबत राज्य केम्पा योजना के तहत नरवा विकास योजना अंतर्गत दमगढ़ नाला वर्ष 2020-21 में 425(ग) रपटा निर्माण कार्य हेतु पानी ढुलाई (दूरी 2.00 कि.मी.) दिनांक 22.03.2026 से 15.04.2026 तक निम्नानुसार:-",
        payee_name: "नेहरु एवं अन्य 02 श्रमिक",
        particulars: [
          { sno: 1, desc: "नेहरु / ईश्वर — बैंक खाता 77041611193 · IFSC CRGB0008254", qty: 24, unit: "मा.दि.", rate: 355, amount: 8520 },
          { sno: 2, desc: "जागृति / महावीर — बैंक खाता 40755813667 · IFSC SBIN0002880", qty: 19, unit: "मा.दि.", rate: 355, amount: 6745 },
          { sno: 3, desc: "निशा / महावीर — बैंक खाता 32033677759 · IFSC SBIN0003753", qty: 19, unit: "मा.दि.", rate: 355, amount: 6745 },
        ],
        gst_rate: null, gst_amount: null, tds_rate: null, tds_amount: null,
        total_amount: 22010, net_payable: 22010,
        amount_words: "Rupees Twenty Two Thousand Ten Only",
        work_from: "2026-03-22", work_to: "2026-04-15",
      },
    },
    {
      key: { payee_name: "GEETA AROGYA AGENCY", total: 249492.5 },
      row: {
        head_of_service: "राज्य केम्पा मद — आस्था मूलक कार्य, रेंगाखार परिक्षेत्र (सामग्री प्रदाय)",
        narrative: "राशि भुगतान किया गया GEETA AROGYA AGENCY, F-4 City Center Complex, Shiv Talkies Road का बिल क्रं 0519 दिनांक 02.06.2026 के द्वारा कैम्पा मद अंतर्गत आस्था मूलक कार्य रेंगाखार परिक्षेत्र हेतु निम्नानुसार सामग्री प्रदाय करने हेतु:-",
        payee_name: "GEETA AROGYA AGENCY",
        particulars: [
          { sno: 1, desc: "FIRST AID BOX (HSN 3924)", qty: 115, unit: "Nos", rate: 2169.5, amount: 249492.5 },
        ],
        gst_rate: 18, gst_amount: 44908.66, tds_rate: 2, tds_amount: 4990,
        total_amount: 249492.5, net_payable: 289411, // goods + CGST/SGST 18% − TDS 2%
        amount_words: "Rupees Two Lakh Eighty Nine Thousand Four Hundred Eleven Only",
        work_from: "2026-06-02", work_to: "2026-06-02",
      },
    },
  ];

  for (const s of samples) {
    const { data: existing } = await db.from("vouchers").select("id,challan_no")
      .eq("division_id", div.id).eq("payee_name", s.key.payee_name).eq("total_amount", s.key.total).maybeSingle();
    if (existing) { console.log(`• skip (exists): ${existing.challan_no} — ${s.key.payee_name}`); continue; }
    n += 1;
    const challan_no = prefix + String(n).padStart(4, "0");
    const { error } = await db.from("vouchers").insert({
      challan_no, division_id: div.id, range_id, project_id: null, subproject_id: null, work_id: null,
      ...s.row,
      status: "passed", raised_by: actor, raised_at: now, certified_by: actor, certified_at: now, passed_by: actor, passed_at: now,
      created_at: now,
    });
    if (error) { console.error(`✗ ${challan_no}: ${error.message}`); continue; }
    console.log(`✓ ${challan_no} — ${s.key.payee_name} (net ₹${s.row.net_payable})`);
  }
  process.exit(0);
})();
