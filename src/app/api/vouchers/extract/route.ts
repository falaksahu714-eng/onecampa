import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { extractVoucherFromMedia } from "@/lib/gemini";

const MAX = 20 * 1024 * 1024;
const OK = ["image/jpeg", "image/png", "image/webp", "application/pdf"];

export async function POST(req: Request) {
  const s = await requireSession();
  if (s.role === "ceo_campa" || s.role === "ccf") return NextResponse.json({ error: "Read-only accounts cannot raise vouchers." }, { status: 403 });

  const form = await req.formData();
  const file = form.get("file");
  if (!(file instanceof File)) return NextResponse.json({ error: "No file uploaded." }, { status: 400 });
  if (file.size > MAX) return NextResponse.json({ error: "File too large (max 20 MB)." }, { status: 400 });
  if (!OK.includes(file.type)) return NextResponse.json({ error: "Upload an image (JPG/PNG) or a PDF." }, { status: 400 });

  try {
    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const voucher = await extractVoucherFromMedia(base64, file.type);
    return NextResponse.json({ voucher, file_name: file.name });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Extraction failed." }, { status: 502 });
  }
}
