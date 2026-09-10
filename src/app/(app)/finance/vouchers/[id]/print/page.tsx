import QRCode from "qrcode";
import { db } from "@/lib/db";
import { requireSession, activeDivisionId, isGlobalDivisionRole } from "@/lib/auth";
import { getDivision, forestDivisionLabel } from "@/lib/division";
import { fmt } from "@/lib/utils";
import { PrintButton } from "@/components/PrintButton";
import type { VoucherParticular } from "@/lib/types";

export const dynamic = "force-dynamic";

async function nameOf(supabase: ReturnType<typeof db>, id: string | null) {
  if (!id) return null;
  const { data } = await supabase.from("users").select("full_name").eq("id", id).maybeSingle();
  return data?.full_name ?? null;
}

export default async function VoucherPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const supabase = db();

  const { data: v } = await supabase.from("vouchers").select("*").eq("id", id).maybeSingle();
  const inScope = !v ? false
    : session.role === "admin" ? true
    : isGlobalDivisionRole(session.role) ? v.division_id === (await activeDivisionId(session))
    : v.division_id === session.division_id;
  if (!inScope) {
    return <div className="p-10 text-center text-black/50">Voucher not found or out of scope.</div>;
  }
  const [{ data: rng }, division] = await Promise.all([
    supabase.from("ranges").select("name").eq("id", v.range_id).maybeSingle(),
    getDivision(v.division_id),
  ]);
  const [raisedBy, certifiedBy, passedBy] = await Promise.all([
    nameOf(supabase, v.raised_by), nameOf(supabase, v.certified_by), nameOf(supabase, v.passed_by),
  ]);

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";
  const qr = await QRCode.toDataURL(`${siteUrl}/status/${v.id}`, { margin: 1, width: 160 });
  const particulars: VoucherParticular[] = Array.isArray(v.particulars) ? v.particulars : [];

  return (
    <main className="min-h-screen bg-gray-100 p-6">
      <PrintButton />
      <div className="print-sheet mx-auto max-w-[800px] bg-white p-10 text-[13px] text-black shadow" style={{ fontFamily: "serif" }}>
        <div className="text-center">
          <div className="text-lg font-bold">Form IX-59 · मजदूरी भुगतान पत्रक (Voucher)</div>
          <div className="text-sm">{forestDivisionLabel(division)} · {rng?.name ?? ""}</div>
        </div>
        <hr className="my-3 border-black/40" />

        <div className="flex justify-between">
          <div>
            <div><b>Voucher No:</b> {v.challan_no}</div>
            <div><b>Paid to:</b> {v.payee_name}{v.payee_contact ? ` (${v.payee_contact})` : ""}</div>
            <div><b>Head of Service:</b> {v.head_of_service ?? "—"}</div>
            <div><b>Work period:</b> {v.work_from ?? "—"} to {v.work_to ?? "—"}</div>
            {v.project_name && <div><b>Project:</b> {v.project_name}</div>}
          </div>
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="status QR" width={110} height={110} />
            <div className="text-[9px]">Scan for live status</div>
          </div>
        </div>

        <table className="mt-3 w-full border-collapse text-[12px]">
          <thead>
            <tr>
              {["S.No", "Description · S.O.R.", "SOR No", "Qty", "Unit", "Rate ₹", "Amount ₹"].map((h) => (
                <th key={h} className="border border-black/50 px-2 py-1 text-left">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {particulars.map((p, i) => (
              <tr key={i}>
                <td className="border border-black/50 px-2 py-1">{i + 1}</td>
                <td className="border border-black/50 px-2 py-1">{p.desc}</td>
                <td className="border border-black/50 px-2 py-1">{p.sor ?? ""}</td>
                <td className="border border-black/50 px-2 py-1 text-right">{p.qty ?? ""}</td>
                <td className="border border-black/50 px-2 py-1">{p.unit ?? ""}</td>
                <td className="border border-black/50 px-2 py-1 text-right">{p.rate ?? ""}</td>
                <td className="border border-black/50 px-2 py-1 text-right">{fmt(p.amount)}</td>
              </tr>
            ))}
            {(v.labour_amount ?? 0) > 0 && (
              <tr>
                <td className="border border-black/50 px-2 py-1"></td>
                <td className="border border-black/50 px-2 py-1" colSpan={5}>
                  Labour (श्रमिक) = {v.labour_mandays} मा.दि. @ ₹{v.labour_rate}
                </td>
                <td className="border border-black/50 px-2 py-1 text-right">{fmt(v.labour_amount)}</td>
              </tr>
            )}
            <tr className="font-bold">
              <td className="border border-black/50 px-2 py-1 text-right" colSpan={6}>Total</td>
              <td className="border border-black/50 px-2 py-1 text-right">{fmt(v.total_amount)}</td>
            </tr>
          </tbody>
        </table>

        <div className="mt-2 text-[12px]"><b>Amount in words:</b> {v.amount_words}</div>

        <div className="mt-10 grid grid-cols-3 gap-4 text-center text-[11px]">
          {[
            { role: "Range Officer (Maker)", name: raisedBy, when: v.raised_at },
            { role: "SDO (Checker · Certified)", name: certifiedBy, when: v.certified_at },
            { role: "DFO (Passed & Disbursed)", name: passedBy, when: v.passed_at },
          ].map((s) => (
            <div key={s.role}>
              <div className="mb-8 border-b border-black/50" />
              <div className="font-semibold">{s.name ?? "—"}</div>
              <div>{s.role}</div>
              {s.when && <div className="text-[9px] text-black/50">{new Date(s.when).toLocaleDateString("en-IN")}</div>}
            </div>
          ))}
        </div>

        <div className="mt-4 text-center text-[10px] text-black/50">
          Status: {v.status.toUpperCase()} · Verify live at {siteUrl}/status/{v.id}
        </div>
      </div>
    </main>
  );
}
