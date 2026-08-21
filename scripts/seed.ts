/**
 * Seed Kawardha Forest Division: org tree (division → sub-divisions → ranges)
 * and 20 officers (Maker/Checker per FDMS Checker-Maker.pdf).
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY. Idempotent (safe to re-run).
 *   pnpm seed
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv";
config({ path: ".env.local" });

const SCHEMA = process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest";
const TEMP_PASSWORD = process.env.SEED_TEMP_PASSWORD || "Forest@2026";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!;
if (!serviceKey) {
  console.error("✗ SUPABASE_SERVICE_ROLE_KEY missing in .env.local");
  process.exit(1);
}
const db = createClient(url, serviceKey, { db: { schema: SCHEMA }, auth: { persistSession: false } });

// ---- org tree (Division Jankari.pdf) ----
const ORG = {
  division: { name: "Kawardha Division", name_hi: "कवर्धा वनमंडल", code: "KWD" },
  subDivisions: [
    { name: "Sub Division Kawardha", ranges: ["Kawardha Range", "Taregaon Range"] },
    { name: "Sub Division S.Lohara", ranges: ["S.Lohara Range", "Rengakhar Range", "Khara Range"] },
    { name: "Sub Division Pandariya", ranges: ["East Pandriya Range", "West Pandriya Range"] },
    { name: "Sub Division Bhoramdeo Sanctuary Kawardha", ranges: ["Bho. Sanctuary Kawardha", "Bho. Sanctuary Chilpi"] },
  ],
};

type OfficerRole = "admin" | "dfo" | "range_maker" | "range_checker";
interface Officer { full_name: string; email: string; login_email?: string; phone: string; role: OfficerRole; range?: string; }

// ---- officers (Cheker Maker.pdf). login_email dedupes clashing gmail via +tag ----
const OFFICERS: Officer[] = [
  { full_name: "Praful Chandel", email: "pchandel111@gmail.com", phone: "7898283400", role: "admin" },      // Division Maker → system operator
  { full_name: "Nikhil Agrawal", email: "dfokabirdham@gmail.com", phone: "7587013300", role: "dfo" },        // Division Checker → DFO
  // Kawardha Range
  { full_name: "Debati Korram", email: "devbatikorram380@gmail.com", phone: "7647995377", role: "range_maker", range: "Kawardha Range" },
  { full_name: "Viplov Borkar", email: "ro.kawardha@gmail.com", phone: "9981426667", role: "range_checker", range: "Kawardha Range" },
  // Taregaon Range
  { full_name: "Rajpal Dhurve", email: "kwdrajpaldhurwe@gmail.com", phone: "9179127123", role: "range_maker", range: "Taregaon Range" },
  { full_name: "Ashok Kumar Jhariya", email: "taregaonrfo@gmail.com", phone: "7987943708", role: "range_checker", range: "Taregaon Range" },
  // S.Lohara Range (maker & checker share rfo.slohara@gmail.com → dedupe checker login)
  { full_name: "Vikash Panday", email: "rfo.slohara@gmail.com", phone: "8770325834", role: "range_maker", range: "S.Lohara Range" },
  { full_name: "Akash Yadav", email: "rfo.slohara@gmail.com", login_email: "rfo.slohara+checker@gmail.com", phone: "7974810880", role: "range_checker", range: "S.Lohara Range" },
  // Khara Range
  { full_name: "Indrapal Dhurve", email: "indrapaldhurve5@gmail.com", phone: "9685321118", role: "range_maker", range: "Khara Range" },
  { full_name: "Gajendra Kumar", email: "rokhara9@gmail.com", phone: "7987431047", role: "range_checker", range: "Khara Range" },
  // Rengakhar Range
  { full_name: "Ashok Kumar Patel", email: "ashokpatel125787@gmail.com", phone: "7000161717", role: "range_maker", range: "Rengakhar Range" },
  { full_name: "Laxmikant Banjara", email: "ranger.rengakhar@gmail.com", phone: "8109712128", role: "range_checker", range: "Rengakhar Range" },
  // West Pandriya Range
  { full_name: "Rameshwer Loyal", email: "srameshwar58@gmail.com", phone: "8878365298", role: "range_maker", range: "West Pandriya Range" },
  { full_name: "Mahendra Kumar Joshi", email: "pandariyasdo@gmail.com", phone: "9685476224", role: "range_checker", range: "West Pandriya Range" },
  // East Pandriya Range
  { full_name: "Santosh Sharma", email: "santoshsharmapandaria@gmail.com", phone: "9981977702", role: "range_maker", range: "East Pandriya Range" },
  { full_name: "Pallvi Gangber", email: "pallavigangber234@gmail.com", phone: "7000170032", role: "range_checker", range: "East Pandriya Range" },
  // Bho. Sanctuary Kawardha
  { full_name: "Kumar Pal", email: "kumarnawagarh@gmail.com", phone: "8461086931", role: "range_maker", range: "Bho. Sanctuary Kawardha" },
  { full_name: "Kishor Kumar Sahu", email: "kforkishor@yahoo.com", phone: "7000030662", role: "range_checker", range: "Bho. Sanctuary Kawardha" },
  // Bho. Sanctuary Chilpi
  { full_name: "Vijendra Rahagdale", email: "vijjugolupatle@gmail.com", phone: "8319654538", role: "range_maker", range: "Bho. Sanctuary Chilpi" },
  { full_name: "Lal Singh Markam", email: "rochilphi0123@gmail.com", phone: "7587313381", role: "range_checker", range: "Bho. Sanctuary Chilpi" },
];

async function upsertOrg() {
  // division (by code)
  const { data: div } = await db.from("divisions").upsert({ ...ORG.division }, { onConflict: "code" }).select().single();
  if (!div) throw new Error("division upsert failed");
  console.log("✓ division", div.name);

  const rangeIdByName: Record<string, string> = {};
  for (const sd of ORG.subDivisions) {
    let { data: sub } = await db.from("sub_divisions").select("id").eq("division_id", div.id).eq("name", sd.name).maybeSingle();
    if (!sub) {
      ({ data: sub } = await db.from("sub_divisions").insert({ division_id: div.id, name: sd.name }).select("id").single());
    }
    for (const rn of sd.ranges) {
      let { data: rng } = await db.from("ranges").select("id").eq("sub_division_id", sub!.id).eq("name", rn).maybeSingle();
      if (!rng) {
        const code = rn.replace(/ Range$/, "").replace(/[^A-Za-z]/g, "").slice(0, 6).toUpperCase();
        ({ data: rng } = await db.from("ranges").insert({ sub_division_id: sub!.id, division_id: div.id, name: rn, code }).select("id").single());
      }
      rangeIdByName[rn] = rng!.id;
    }
    console.log("✓ sub-division", sd.name, "→", sd.ranges.length, "ranges");
  }
  return { divisionId: div.id, rangeIdByName };
}

async function findUserByEmail(email: string) {
  // paginate listUsers to find an existing account
  for (let page = 1; page <= 20; page++) {
    const { data } = await db.auth.admin.listUsers({ page, perPage: 200 });
    const u = data.users.find((x) => x.email?.toLowerCase() === email.toLowerCase());
    if (u) return u;
    if (data.users.length < 200) break;
  }
  return null;
}

async function seedOfficers(divisionId: string, rangeIdByName: Record<string, string>) {
  for (const o of OFFICERS) {
    const loginEmail = (o.login_email || o.email).toLowerCase();
    const meta = {
      full_name: o.full_name,
      phone: o.phone,
      role: o.role,
      division_id: divisionId,
      range_id: o.range ? rangeIdByName[o.range] ?? null : null,
    };
    const existing = await findUserByEmail(loginEmail);
    if (existing) {
      await db.auth.admin.updateUserById(existing.id, { user_metadata: meta });
      // ensure profile reflects latest scope (trigger only fires on insert)
      await db.from("profiles").update({
        full_name: o.full_name, phone: o.phone, role: o.role,
        division_id: divisionId, range_id: meta.range_id, email: o.email,
      }).eq("id", existing.id);
      console.log("· updated", o.full_name, `(${o.role})`);
    } else {
      const { error } = await db.auth.admin.createUser({
        email: loginEmail, password: TEMP_PASSWORD, email_confirm: true, user_metadata: meta,
      });
      if (error) { console.warn("✗", o.full_name, error.message); continue; }
      console.log("✓ created", o.full_name, `(${o.role})`, o.range || "division");
    }
  }
}

(async () => {
  console.log("Seeding Kawardha …");
  const { divisionId, rangeIdByName } = await upsertOrg();
  await seedOfficers(divisionId, rangeIdByName);
  console.log(`\nDone. Temp password for all seeded officers: ${TEMP_PASSWORD}`);
  console.log("Officers must change it on first login.");
})();
