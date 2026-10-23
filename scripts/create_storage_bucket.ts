/** Create the private `voucher-attachments` Storage bucket (idempotent). Run once.
 *    pnpm tsx scripts/create_storage_bucket.ts */
import { createClient } from "@supabase/supabase-js";
import { config } from "dotenv"; config({ path: ".env.local" });
const sb = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SERVICE_ROLE_KEY!, { auth: { persistSession: false } });
(async () => {
  const { data: existing } = await sb.storage.getBucket("voucher-attachments");
  if (existing) { console.log("• bucket already exists:", existing.name, "public=" + existing.public); process.exit(0); }
  const { data, error } = await sb.storage.createBucket("voucher-attachments", {
    public: false, fileSizeLimit: "25MB",
    allowedMimeTypes: ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"],
  });
  if (error) { console.error("✗ createBucket:", error.message); process.exit(1); }
  console.log("✓ created bucket:", data?.name ?? "voucher-attachments", "(private)");
  process.exit(0);
})();
