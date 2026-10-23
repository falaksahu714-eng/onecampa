import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { requireSession } from "@/lib/auth";

const BUCKET = "voucher-attachments";
const MAX = 25 * 1024 * 1024;
const OK_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "application/pdf"];
const SIGNED_TTL = 60 * 60 * 24 * 7; // 7 days

interface Att { path: string; name: string; type: string; size: number; uploaded_at: string }

/** Load the voucher and enforce division scope (non-exec roles only). */
async function guard(id: string) {
  const s = await requireSession();
  if (s.role === "ceo_campa" || s.role === "ccf") return { error: "Read-only accounts cannot change attachments.", code: 403 as const };
  const { data: v } = await db().from("vouchers").select("id,division_id,attachments").eq("id", id).maybeSingle();
  if (!v) return { error: "Voucher not found.", code: 404 as const };
  const inScope = s.role === "admin" || s.role === "super_admin" || v.division_id === s.division_id;
  if (!inScope) return { error: "Out of scope.", code: 403 as const };
  return { v };
}

async function withSigned(atts: Att[]) {
  if (!atts.length) return [];
  const { data } = await db().storage.from(BUCKET).createSignedUrls(atts.map((a) => a.path), SIGNED_TTL);
  const urlByPath = new Map((data ?? []).map((d) => [d.path, d.signedUrl]));
  return atts.map((a) => ({ ...a, url: urlByPath.get(a.path) ?? null }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard(id);
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: g.code });
  return NextResponse.json({ attachments: await withSigned((g.v.attachments ?? []) as Att[]) });
}

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard(id);
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: g.code });

  const form = await req.formData();
  const files = form.getAll("file").filter((f): f is File => f instanceof File);
  if (!files.length) return NextResponse.json({ error: "No file uploaded." }, { status: 400 });

  const added: Att[] = [];
  for (const file of files) {
    if (file.size > MAX) return NextResponse.json({ error: `"${file.name}" exceeds 25 MB.` }, { status: 400 });
    if (!OK_TYPES.includes(file.type)) return NextResponse.json({ error: `"${file.name}" is not an image or PDF.` }, { status: 400 });
    const safe = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
    const path = `${id}/${Date.now()}-${Math.random().toString(36).slice(2, 7)}-${safe}`;
    const { error } = await db().storage.from(BUCKET).upload(path, Buffer.from(await file.arrayBuffer()), { contentType: file.type, upsert: false });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    added.push({ path, name: file.name, type: file.type, size: file.size, uploaded_at: new Date().toISOString() });
  }

  const next = [...((g.v.attachments ?? []) as Att[]), ...added];
  const { error: upErr } = await db().from("vouchers").update({ attachments: next }).eq("id", id);
  if (upErr) return NextResponse.json({ error: upErr.message }, { status: 500 });
  return NextResponse.json({ attachments: await withSigned(next) });
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const g = await guard(id);
  if ("error" in g) return NextResponse.json({ error: g.error }, { status: g.code });

  const { path } = await req.json().catch(() => ({ path: null }));
  if (!path) return NextResponse.json({ error: "Missing path." }, { status: 400 });
  const atts = (g.v.attachments ?? []) as Att[];
  if (!atts.some((a) => a.path === path)) return NextResponse.json({ error: "Attachment not found." }, { status: 404 });

  await db().storage.from(BUCKET).remove([path]);
  const next = atts.filter((a) => a.path !== path);
  const { error } = await db().from("vouchers").update({ attachments: next }).eq("id", id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ attachments: await withSigned(next) });
}
