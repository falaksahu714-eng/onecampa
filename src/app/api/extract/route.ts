import { NextResponse } from "next/server";
import { requireSession } from "@/lib/auth";
import { extractFromPdf } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  try {
    await requireSession();
  } catch {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No PDF uploaded." }, { status: 400 });
    if (file.type !== "application/pdf") return NextResponse.json({ error: "File must be a PDF." }, { status: 400 });
    if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "PDF too large (max 20 MB)." }, { status: 400 });

    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await extractFromPdf(base64);
    return NextResponse.json({ ...result, file_name: file.name });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Extraction failed." }, { status: 502 });
  }
}
