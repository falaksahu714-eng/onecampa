/**
 * Seed a Forest Division: org tree (division → sub-divisions → ranges) and its officers
 * into forest.users. Also ensures the global super-admin exists.
 *
 * Requires SUPABASE_SERVICE_ROLE_KEY. Idempotent (safe to re-run).
 *   pnpm seed                 # default division (Kawardha, KWD)
 *   pnpm seed --division=SUR  # Surajpur
 */
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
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

type OfficerRole = "admin" | "dfo" | "range_maker" | "range_checker";
interface Officer { full_name: string; email: string; login_email?: string; phone: string; role: OfficerRole; range?: string; }
interface DivisionConfig {
  division: { name: string; name_hi: string; code: string };
  subDivisions: { name: string; ranges: string[] }[];
  officers: Officer[];
}

// ---- Global super-admin (division_id = null; can onboard/oversee every division) ----
const SUPER_ADMINS: { full_name: string; email: string; phone?: string }[] = [
  { full_name: "Super Admin", email: "superadmin@forestfinance.in" },
];

// ---- CAMPA executives (division_id = null; cross-division but READ-ONLY) ----
// CEO, CAMPA and the CCF (head of CAMPA) see every district's data and nothing to edit.
// Emails/phones are placeholders — set the real ones later in Admin → Users.
const CAMPA_EXECS: { full_name: string; email: string; phone?: string; role: "ceo_campa" | "ccf" }[] = [
  { full_name: "CEO CAMPA", email: "ceo.campa@forestfinance.in", role: "ceo_campa" },
  { full_name: "CCF CAMPA", email: "ccf.campa@forestfinance.in", role: "ccf" },
];

// ---- Kawardha (Division Jankari.pdf + Cheker Maker.pdf) ----
const KAWARDHA: DivisionConfig = {
  division: { name: "Kawardha Division", name_hi: "कवर्धा वनमंडल", code: "KWD" },
  subDivisions: [
    { name: "Sub Division Kawardha", ranges: ["Kawardha Range", "Taregaon Range"] },
    { name: "Sub Division S.Lohara", ranges: ["S.Lohara Range", "Rengakhar Range", "Khara Range"] },
    { name: "Sub Division Pandariya", ranges: ["East Pandriya Range", "West Pandriya Range"] },
    { name: "Sub Division Bhoramdeo Sanctuary Kawardha", ranges: ["Bho. Sanctuary Kawardha", "Bho. Sanctuary Chilpi"] },
  ],
  officers: [
    { full_name: "Praful Chandel", email: "pchandel111@gmail.com", phone: "7898283400", role: "admin" },
    { full_name: "Nikhil Agrawal", email: "dfokabirdham@gmail.com", phone: "7587013300", role: "dfo" },
    { full_name: "Debati Korram", email: "devbatikorram380@gmail.com", phone: "7647995377", role: "range_maker", range: "Kawardha Range" },
    { full_name: "Viplov Borkar", email: "ro.kawardha@gmail.com", phone: "9981426667", role: "range_checker", range: "Kawardha Range" },
    { full_name: "Rajpal Dhurve", email: "kwdrajpaldhurwe@gmail.com", phone: "9179127123", role: "range_maker", range: "Taregaon Range" },
    { full_name: "Ashok Kumar Jhariya", email: "taregaonrfo@gmail.com", phone: "7987943708", role: "range_checker", range: "Taregaon Range" },
    { full_name: "Vikash Panday", email: "rfo.slohara@gmail.com", phone: "8770325834", role: "range_maker", range: "S.Lohara Range" },
    { full_name: "Akash Yadav", email: "rfo.slohara@gmail.com", login_email: "rfo.slohara+checker@gmail.com", phone: "7974810880", role: "range_checker", range: "S.Lohara Range" },
    { full_name: "Indrapal Dhurve", email: "indrapaldhurve5@gmail.com", phone: "9685321118", role: "range_maker", range: "Khara Range" },
    { full_name: "Gajendra Kumar", email: "rokhara9@gmail.com", phone: "7987431047", role: "range_checker", range: "Khara Range" },
    { full_name: "Ashok Kumar Patel", email: "ashokpatel125787@gmail.com", phone: "7000161717", role: "range_maker", range: "Rengakhar Range" },
    { full_name: "Laxmikant Banjara", email: "ranger.rengakhar@gmail.com", phone: "8109712128", role: "range_checker", range: "Rengakhar Range" },
    { full_name: "Rameshwer Loyal", email: "srameshwar58@gmail.com", phone: "8878365298", role: "range_maker", range: "West Pandriya Range" },
    { full_name: "Mahendra Kumar Joshi", email: "pandariyasdo@gmail.com", phone: "9685476224", role: "range_checker", range: "West Pandriya Range" },
    { full_name: "Santosh Sharma", email: "santoshsharmapandaria@gmail.com", phone: "9981977702", role: "range_maker", range: "East Pandriya Range" },
    { full_name: "Pallvi Gangber", email: "pallavigangber234@gmail.com", phone: "7000170032", role: "range_checker", range: "East Pandriya Range" },
    { full_name: "Kumar Pal", email: "kumarnawagarh@gmail.com", phone: "8461086931", role: "range_maker", range: "Bho. Sanctuary Kawardha" },
    { full_name: "Kishor Kumar Sahu", email: "kforkishor@yahoo.com", phone: "7000030662", role: "range_checker", range: "Bho. Sanctuary Kawardha" },
    { full_name: "Vijendra Rahagdale", email: "vijjugolupatle@gmail.com", phone: "8319654538", role: "range_maker", range: "Bho. Sanctuary Chilpi" },
    { full_name: "Lal Singh Markam", email: "rochilphi0123@gmail.com", phone: "7587313381", role: "range_checker", range: "Bho. Sanctuary Chilpi" },
  ],
};

// ---- Surajpur (Surajpur Division Compartment Details.pdf + FDMS Maker/Checker sheet) ----
// Officers log in by MOBILE NUMBER (from the FDMS sheet) + password. Emails are placeholders
// (`<phone>@sur.forest.local`) because the scanned emails were unreliable; a real email can be
// set later in Admin → Users. Exceptions: the DFO + Division admin have legible emails.
const surEmail = (phone: string) => `${phone}@sur.forest.local`;
const SURAJPUR: DivisionConfig = {
  division: { name: "Surajpur Division", name_hi: "सूरजपुर वनमंडल", code: "SUR" },
  subDivisions: [
    { name: "Sub Division Surajpur", ranges: ["Surajpur", "Ramanujnagar", "Kudargarh"] },
    { name: "Sub Division Odagi", ranges: ["Biharpur"] },
    { name: "Sub Division Pratappur", ranges: ["Ghui", "Pratappur"] },
  ],
  officers: [
    // Division level
    { full_name: "Sushma Bhagat", email: "sushmabhagat888@gmail.com", phone: "8319576832", role: "admin" },   // Division Maker → operator
    { full_name: "Vipul Agrawal", email: "dfosurajpur@gmail.com", phone: "7070991556", role: "dfo" },          // Division Checker → DFO
    // Range level (Maker = RFO, Checker = SDO) — login by mobile
    { full_name: "Mahendra Prasad", email: surEmail("7970276818"), phone: "7970276818", role: "range_maker", range: "Surajpur" },
    { full_name: "Umesh Kumar Vastrakar", email: surEmail("9993382596"), phone: "9993382596", role: "range_checker", range: "Surajpur" },
    { full_name: "Kripa Shankar Pandey", email: surEmail("7879912654"), phone: "7879912654", role: "range_maker", range: "Ramanujnagar" },
    { full_name: "Pooja Yadav", email: surEmail("7415216097"), phone: "7415216097", role: "range_checker", range: "Ramanujnagar" },
    { full_name: "Surendra Singh", email: surEmail("9131423855"), phone: "9131423855", role: "range_maker", range: "Kudargarh" },
    { full_name: "Vikash Gupta", email: surEmail("7828332251"), phone: "7828332251", role: "range_checker", range: "Kudargarh" },
    { full_name: "Vipin Kumar Napit", email: surEmail("9171341121"), phone: "9171341121", role: "range_maker", range: "Biharpur" },
    { full_name: "Mevalal Patel", email: surEmail("9340091481"), phone: "9340091481", role: "range_checker", range: "Biharpur" },
    { full_name: "Parmeshwar Singh Paikra", email: surEmail("7354692216"), phone: "7354692216", role: "range_maker", range: "Ghui" },
    { full_name: "Vijay Kumar Tiwari", email: surEmail("7987282016"), phone: "7987282016", role: "range_checker", range: "Ghui" },
    { full_name: "Mithlesh Kumar Jaiswal", email: surEmail("9691550218"), phone: "9691550218", role: "range_maker", range: "Pratappur" },
    { full_name: "Uttam Kumar Mishra", email: surEmail("6260813292"), phone: "6260813292", role: "range_checker", range: "Pratappur" },
  ],
};

// ---- Raigarh (RAI) — DEMO division onboarded to showcase multi-division + PDF extraction ----
// Org tree mirrors Surajpur's shape so the shared Surajpur compartment/coupe PDFs map cleanly
// (see load_compartments.ts RAI config). Officers use clearly-demo @forestfinance.in emails.
const RAIGARH: DivisionConfig = {
  division: { name: "Raigarh Division", name_hi: "रायगढ़ वनमंडल", code: "RAI" },
  subDivisions: [
    { name: "Sub Division Raigarh", ranges: ["Raigarh", "Dharamjaigarh", "Kharsia"] },
    { name: "Sub Division Gharghoda", ranges: ["Gharghoda"] },
    { name: "Sub Division Lailunga", ranges: ["Lailunga", "Baramkela"] },
  ],
  officers: [
    { full_name: "Raigarh Division Admin", email: "admin.raigarh@forestfinance.in", phone: "9000010001", role: "admin" },
    { full_name: "DFO Raigarh", email: "dfo.raigarh@forestfinance.in", phone: "9000010002", role: "dfo" },
    { full_name: "RFO Raigarh (Maker)", email: "rfo.raigarh@forestfinance.in", phone: "9000010003", role: "range_maker", range: "Raigarh" },
    { full_name: "SDO Raigarh (Checker)", email: "sdo.raigarh@forestfinance.in", phone: "9000010004", role: "range_checker", range: "Raigarh" },
  ],
};

// ---- Dantewada (DAN) — CAMPA APO 2026-27 coupe/budget PDFs (Chhattisgarh) ----
// Seeded with org tree only (no officer roster was supplied) — add logins later in
// Admin → Users. Range leaf names are plain (like Surajpur) so Gemini maps the Hindi
// PDF range names onto them (गीदम→Geedam, बारसूर→Barsur, दन्तेवाड़ा→Dantewada, बचेली→Bacheli).
const DANTEWADA: DivisionConfig = {
  division: { name: "Dantewada Division", name_hi: "दन्तेवाड़ा वनमंडल", code: "DAN" },
  subDivisions: [
    { name: "Sub Division Dantewada", ranges: ["Dantewada", "Bacheli", "Geedam", "Barsur"] },
  ],
  officers: [],
};

// ---- Balodabazar (BLB) — State CAMPA APO 2025-26 + fire-protection voucher batch ----
// Ranges taken from the APO "परिक्षेत्र" column. Leaf names are plain English so the Hindi
// APO/voucher range names map onto them (बलौदाबाजार→Balodabazar, कसडोल→Kasdol, अर्जुनी→Arjuni,
// बल्दाकछार→Baldakachhar, बारनवापारा→Baranwapara, …). Only a DEMO admin + DFO are seeded (no
// officer roster was supplied); real range makers/checkers added later in Admin → Users.
const BALODABAZAR: DivisionConfig = {
  division: { name: "Balodabazar Division", name_hi: "बलौदाबाजार वनमंडल", code: "BLB" },
  subDivisions: [
    { name: "Sub Division Balodabazar", ranges: ["Balodabazar", "Bhatapara", "Lawan", "Devpur"] },
    { name: "Sub Division Kasdol", ranges: ["Kasdol", "Kothari", "Baldakachhar"] },
    { name: "Sub Division Bilaigarh", ranges: ["Sonakhan", "Arjuni", "Baranwapara"] },
  ],
  officers: [
    { full_name: "Balodabazar Division Admin", email: "admin.balodabazar@forestfinance.in", phone: "9000020001", role: "admin" },
    { full_name: "DFO Balodabazar", email: "dfo.balodabazar@forestfinance.in", phone: "9000020002", role: "dfo" },
  ],
};

// ---- East Bhanupratappur (EBP) ----
const EAST_BHANUPRATAPPUR: DivisionConfig = {
  division: { name: "East Bhanupratappur Division", name_hi: "पूर्व भानुप्रतापपुर वनमंडल", code: "EBP" },
  subDivisions: [
    { name: "Sub Division Bhanupratappur", ranges: ["Bhanupratappur"] },
  ],
  officers: [
    { full_name: "East Bhanupratappur Division Admin", email: "admin.ebp@forestfinance.in", phone: "9000030001", role: "admin" },
    { full_name: "DFO East Bhanupratappur", email: "dfo.ebp@forestfinance.in", phone: "9000030002", role: "dfo" },
    { full_name: "RFO Bhanupratappur (Maker)", email: "rfo.bhanupratappur@forestfinance.in", phone: "9000030003", role: "range_maker", range: "Bhanupratappur" },
    { full_name: "SDO Bhanupratappur (Checker)", email: "sdo.bhanupratappur@forestfinance.in", phone: "9000030004", role: "range_checker", range: "Bhanupratappur" },
  ],
};

const CONFIGS: Record<string, DivisionConfig> = { KWD: KAWARDHA, SUR: SURAJPUR, RAI: RAIGARH, DAN: DANTEWADA, BLB: BALODABAZAR, EBP: EAST_BHANUPRATAPPUR };

function pickConfig(): DivisionConfig {
  const arg = process.argv.find((a) => a.startsWith("--division="));
  const code = (arg ? arg.split("=")[1] : "KWD").toUpperCase();
  const cfg = CONFIGS[code];
  if (!cfg) {
    console.error(`✗ Unknown division "${code}". Known: ${Object.keys(CONFIGS).join(", ")}`);
    process.exit(1);
  }
  return cfg;
}

async function upsertOrg(cfg: DivisionConfig) {
  const { data: div, error } = await db.from("divisions").upsert({ ...cfg.division }, { onConflict: "code" }).select().single();
  if (error || !div) throw new Error("division upsert failed: " + error?.message);
  console.log("✓ division", div.name);

  const rangeIdByName: Record<string, string> = {};
  for (const sd of cfg.subDivisions) {
    let { data: sub } = await db.from("sub_divisions").select("id").eq("division_id", div.id).eq("name", sd.name).maybeSingle();
    if (!sub) ({ data: sub } = await db.from("sub_divisions").insert({ division_id: div.id, name: sd.name }).select("id").single());
    for (const rn of sd.ranges) {
      let { data: rng } = await db.from("ranges").select("id").eq("sub_division_id", sub!.id).eq("name", rn).maybeSingle();
      if (!rng) {
        const code = rn.replace(/ Range$/, "").replace(/[^A-Za-z0-9]/g, "").slice(0, 6).toUpperCase();
        ({ data: rng } = await db.from("ranges").insert({ sub_division_id: sub!.id, division_id: div.id, name: rn, code }).select("id").single());
      }
      rangeIdByName[rn] = rng!.id;
    }
    console.log("✓ sub-division", sd.name, "→", sd.ranges.length, "ranges");
  }
  return { divisionId: div.id, rangeIdByName };
}

async function seedOfficers(divisionId: string, rangeIdByName: Record<string, string>, officers: Officer[]) {
  if (!officers.length) { console.log("· no officers configured for this division (skipping)"); return; }
  const hash = await bcrypt.hash(TEMP_PASSWORD, 10);
  for (const o of officers) {
    const loginEmail = (o.login_email || o.email).toLowerCase();
    const row = {
      full_name: o.full_name, email: loginEmail, phone: o.phone, role: o.role,
      division_id: divisionId,
      range_id: o.range ? rangeIdByName[o.range] ?? null : null,
    };
    const { data: existing } = await db.from("users").select("id").eq("email", loginEmail).maybeSingle();
    if (existing) {
      await db.from("users").update(row).eq("id", existing.id); // keep existing password
      console.log("· updated", o.full_name, `(${o.role})`);
    } else {
      const { error } = await db.from("users").insert({ ...row, password_hash: hash, must_change_password: true });
      if (error) { console.warn("✗", o.full_name, error.message); continue; }
      console.log("✓ created", o.full_name, `(${o.role})`, o.range || "division");
    }
  }
}

async function seedSuperAdmins() {
  const hash = await bcrypt.hash(TEMP_PASSWORD, 10);
  for (const sa of SUPER_ADMINS) {
    const email = sa.email.toLowerCase();
    const { data: existing } = await db.from("users").select("id").eq("email", email).maybeSingle();
    if (existing) {
      await db.from("users").update({ full_name: sa.full_name, role: "super_admin", division_id: null, range_id: null }).eq("id", existing.id);
      console.log("· updated super-admin", email);
    } else {
      const { error } = await db.from("users").insert({
        full_name: sa.full_name, email, phone: sa.phone ?? null, role: "super_admin",
        division_id: null, range_id: null, password_hash: hash, must_change_password: true, is_active: true,
      });
      if (error) { console.warn("✗ super-admin", email, error.message); continue; }
      console.log("✓ created super-admin", email);
    }
  }
}

async function seedCampaExecs() {
  const hash = await bcrypt.hash(TEMP_PASSWORD, 10);
  for (const e of CAMPA_EXECS) {
    const email = e.email.toLowerCase();
    const { data: existing } = await db.from("users").select("id").eq("email", email).maybeSingle();
    if (existing) {
      await db.from("users").update({ full_name: e.full_name, role: e.role, division_id: null, range_id: null }).eq("id", existing.id);
      console.log("· updated CAMPA exec", email, `(${e.role})`);
    } else {
      const { error } = await db.from("users").insert({
        full_name: e.full_name, email, phone: e.phone ?? null, role: e.role,
        division_id: null, range_id: null, password_hash: hash, must_change_password: true, is_active: true,
      });
      if (error) { console.warn("✗ CAMPA exec", email, error.message); continue; }
      console.log("✓ created CAMPA exec", email, `(${e.role})`);
    }
  }
}

(async () => {
  const cfg = pickConfig();
  console.log(`Seeding ${cfg.division.name} (${cfg.division.code}) …`);
  await seedSuperAdmins();
  await seedCampaExecs();
  const { divisionId, rangeIdByName } = await upsertOrg(cfg);
  await seedOfficers(divisionId, rangeIdByName, cfg.officers);
  console.log(`\nDone. Temp password for all seeded accounts: ${TEMP_PASSWORD}`);
  console.log("They must change it on first login.");
})();
