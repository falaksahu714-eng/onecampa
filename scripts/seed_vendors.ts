/**
 * Seed a starter vendor/payee list for the demo divisions so the voucher dropdown
 * isn't empty. Idempotent (unique on division_id + lower(name)).
 *   pnpm tsx scripts/seed_vendors.ts
 */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, {
  db: { schema: process.env.NEXT_PUBLIC_SUPABASE_SCHEMA || "forest" }, auth: { persistSession: false },
});

type V = { name: string; contact_person?: string; phone?: string; pan?: string; bank_account?: string; bank_ifsc?: string };
const BY_DIV: Record<string, V[]> = {
  RAI: [
    { name: "Ramesh Kumar (Labour Mate)", contact_person: "Ramesh Kumar", phone: "9827011001" },
    { name: "M/s Green Valley Nursery", contact_person: "S. Nayak", phone: "9827011002", pan: "AABCG1234K", bank_account: "50100234567", bank_ifsc: "SBIN0004567" },
    { name: "Adivasi Van Suraksha Samiti, Raigarh", contact_person: "President", phone: "9827011003" },
    { name: "M/s Sharma Traders (Material Supply)", contact_person: "Anil Sharma", phone: "9827011004", pan: "AAFCS9988Q" },
    { name: "Bharti Earthworks & Fencing", contact_person: "R. Bharti", phone: "9827011005" },
  ],
  BAS: [
    { name: "Jagdalpur Labour Cooperative", contact_person: "Secretary", phone: "9425022001" },
    { name: "M/s Bastar Green Nursery", contact_person: "M. Kashyap", phone: "9425022002", pan: "AAECB4455P" },
    { name: "Van Samiti, Darbha", contact_person: "President", phone: "9425022003" },
    { name: "M/s Netam Enterprises", contact_person: "D. Netam", phone: "9425022004" },
  ],
};

(async () => {
  const { data: divs } = await db.from("divisions").select("id,code").in("code", Object.keys(BY_DIV));
  let total = 0;
  for (const d of divs ?? []) {
    const list = BY_DIV[(d as any).code] ?? [];
    for (const v of list) {
      const { error } = await db.from("vendors").insert({ division_id: (d as any).id, ...v });
      if (error && error.code !== "23505") { console.warn("✗", v.name, error.message); continue; }
      if (!error) { total++; console.log("✓", (d as any).code, v.name); }
      else console.log("· exists", (d as any).code, v.name);
    }
  }
  console.log(`\nDone. ${total} new vendors seeded.`);
})().catch((e) => { console.error("FATAL:", e.message); process.exit(1); });
