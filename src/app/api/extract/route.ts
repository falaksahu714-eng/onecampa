import { NextResponse } from "next/server";
import { requireSession, activeDivisionId } from "@/lib/auth";
import { db } from "@/lib/db";
import { extractFromPdf } from "@/lib/gemini";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(req: Request) {
  let divisionId: string | null = null;
  try {
    const s = await requireSession();
    divisionId = await activeDivisionId(s);
  } catch {
    return NextResponse.json({ error: "Not signed in." }, { status: 401 });
  }
  try {
    const form = await req.formData();
    const file = form.get("file");
    if (!(file instanceof File)) return NextResponse.json({ error: "No PDF uploaded." }, { status: 400 });
    if (file.type !== "application/pdf") return NextResponse.json({ error: "File must be a PDF." }, { status: 400 });
    if (file.size > 20 * 1024 * 1024) return NextResponse.json({ error: "PDF too large (max 20 MB)." }, { status: 400 });

    // normalize the extracted range to the active division's ranges
    let ranges: string[] | undefined;
    if (divisionId) {
      const { data } = await db().from("ranges").select("name").eq("division_id", divisionId);
      ranges = (data ?? []).map((r: any) => r.name).filter(Boolean);
    }

    const base64 = Buffer.from(await file.arrayBuffer()).toString("base64");
    const result = await extractFromPdf(base64, ranges);
    return NextResponse.json({ ...result, file_name: file.name });
  } catch (e: any) {
    return NextResponse.json({ error: e?.message || "Extraction failed." }, { status: 502 });
  }
}
