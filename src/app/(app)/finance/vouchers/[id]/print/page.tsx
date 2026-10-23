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

const dstr = (x: string | null | undefined) => (x ? new Date(x).toLocaleDateString("en-IN") : "____________");

/** Digital "verified" stamp shown once a stage (raise/certify/pass) is processed in the system. */
function VerifiedStamp({ name, role, when }: { name: string | null; role: string; when: string | null }) {
  if (!name || !when) {
    return <div className="mb-8 border-b border-black/50" />;
  }
  return (
    <div className="mb-2 inline-block -rotate-3 rounded-md border-2 border-emerald-600 px-2 py-1 leading-tight text-emerald-700">
      <div className="text-[8px] font-bold tracking-wider">✓ DIGITALLY VERIFIED</div>
      <div className="text-[10px] font-semibold text-emerald-800">{name}</div>
      <div className="text-[7.5px]">{role} · {new Date(when).toLocaleString("en-IN")}</div>
    </div>
  );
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
  const [raisedBy, certifiedBy] = await Promise.all([
    nameOf(supabase, v.raised_by), nameOf(supabase, v.certified_by),
  ]);

  // the four statutory certification statements from the paper voucher.
  // Only the Ranger (RFO, who raises) and SDO (who certifies) are live/digital in the app;
  // the Forest Guard & Forester lines are signed manually (blank lines).
  const certifications = [
    {
      text: "प्रमाणित किया जाता है कि कार्य मेरे द्वारा कराया गया है तथा प्रमाणक में अंकित कार्य की प्रगति, श्रमिकों के नाम एवं सकुनत एवं कार्य दिवस सही है।",
      role: "वनरक्षक", area: "परिसर", name: null as string | null, when: null as string | null,
    },
    {
      text: "प्रमाणित किया जाता है कि कार्य मेरे मार्ग-दर्शन में कराया गया है। प्रमाणक में दर्शित कार्य का भौतिक सत्यापन मेरे द्वारा किया गया। प्रमाणक में अंकित कार्य, प्रगति, श्रमिकों के नाम एवं सकुनत सही है तथा व्यय जॉबदर के अनुरूप है।",
      role: "परिक्षेत्र सहायक", area: "वृत्त", name: null as string | null, when: null as string | null,
    },
    {
      text: "प्रमाणित किया जाता है कि उपरोक्तानुसार कार्य का निरीक्षण मेरे द्वारा किया गया। व्यय जॉबदर एवं कार्य के अनुरूप है।",
      role: "परिक्षेत्र अधिकारी", area: "परिक्षेत्र", name: raisedBy, when: v.raised_at,
    },
    {
      text: "प्रमाणित किया जाता है कि प्रमाणक में दर्शित कार्य का सत्यापन/परीक्षण मेरे द्वारा किया गया। कार्य स्वीकृत राशि एवं व्यय के अनुरूप है।",
      role: "उप वनमंडलाधिकारी", area: "उपवनमंडल", name: certifiedBy, when: v.certified_at,
    },
  ];

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "";
  const qr = await QRCode.toDataURL(`${siteUrl}/status/${v.id}`, { margin: 1, width: 160 });
  const particulars: VoucherParticular[] = Array.isArray(v.particulars) ? v.particulars : [];
  const hasParticulars = particulars.length > 0;
  const cancelled = v.status === "cancelled";

  // supporting documents (bills etc.) → signed URLs, printed on page 2+
  const atts: { path: string; name: string; type: string }[] = Array.isArray(v.attachments) ? v.attachments : [];
  let signed: { name: string; type: string; url: string }[] = [];
  if (atts.length) {
    const { data } = await supabase.storage.from("voucher-attachments").createSignedUrls(atts.map((a) => a.path), 60 * 60 * 24 * 7);
    const byPath = new Map((data ?? []).map((d: any) => [d.path, d.signedUrl]));
    signed = atts.map((a) => ({ name: a.name, type: a.type, url: byPath.get(a.path) ?? "" })).filter((a) => a.url);
  }
  const imgs = signed.filter((a) => a.type.startsWith("image/"));
  const pdfs = signed.filter((a) => a.type === "application/pdf");

  return (
    <main className="min-h-screen bg-gray-100 p-6">
      <PrintButton />
      <div className="print-sheet relative mx-auto max-w-[800px] bg-white p-10 text-[13px] text-black shadow" style={{ fontFamily: "serif" }}>
        {cancelled && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <span className="-rotate-12 rounded border-4 border-red-500/60 px-6 py-2 text-5xl font-extrabold tracking-widest text-red-500/40">CANCELLED</span>
          </div>
        )}

        {/* top: IX-59 marker + QR */}
        <div className="flex items-start justify-between">
          <div className="text-center">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src={qr} alt="status QR" width={84} height={84} />
            <div className="text-[8px]">Scan to verify</div>
          </div>
          <div className="text-right text-[11px] leading-tight">
            <div className="font-bold">IX-59</div>
            <div>For Eng.</div>
          </div>
        </div>

        {/* heading */}
        <div className="-mt-10 text-center">
          <div className="text-lg font-bold tracking-wide">FOREST DEPARTMENT</div>
          <div className="text-base font-semibold">{forestDivisionLabel(division).toUpperCase()} {rng?.name ? `· ${rng.name}` : ""}</div>
        </div>

        {/* voucher no / date / head of service */}
        <div className="mt-5 flex justify-between">
          <div><b>Voucher No.</b> {v.challan_no}</div>
          <div><b>Date</b> {dstr(v.raised_at || v.created_at)}</div>
        </div>
        <div className="mt-1"><b>Head of Service</b> — {v.head_of_service || <span className="inline-block min-w-[300px] border-b border-dotted border-black/50">&nbsp;</span>}</div>

        {/* PARTICULARS | AMOUNT */}
        <table className="mt-3 w-full border-collapse text-[12px]">
          <thead>
            <tr>
              <th className="w-[75%] border border-black/60 px-2 py-1 text-center">PARTICULARS</th>
              <th className="border border-black/60 px-2 py-1 text-center">AMOUNT ₹</th>
            </tr>
          </thead>
          <tbody>
            {hasParticulars ? (
              <>
                {particulars.map((p, i) => (
                  <tr key={i}>
                    <td className="border border-black/60 px-2 py-1">
                      {i + 1}. {p.desc}
                      {(p.qty || p.rate) ? <span className="text-black/60"> {" "}({p.qty ?? "—"} {p.unit ?? ""} @ ₹{p.rate ?? "—"})</span> : null}
                    </td>
                    <td className="border border-black/60 px-2 py-1 text-right">{fmt(p.amount)}</td>
                  </tr>
                ))}
                {(v.labour_amount ?? 0) > 0 && (
                  <tr>
                    <td className="border border-black/60 px-2 py-1">Labour (श्रमिक) = {v.labour_mandays} मा.दि. @ ₹{v.labour_rate}</td>
                    <td className="border border-black/60 px-2 py-1 text-right">{fmt(v.labour_amount)}</td>
                  </tr>
                )}
                {/* pad for the tall blank bill body */}
                <tr><td className="h-16 border border-black/60 px-2 py-1 align-top">&nbsp;</td><td className="border border-black/60 px-2 py-1">&nbsp;</td></tr>
              </>
            ) : (
              // content-based voucher: the whole particulars text is one cell, amount alongside
              <tr>
                <td className="h-72 border border-black/60 px-3 py-2 align-top whitespace-pre-wrap leading-relaxed">{v.narrative}</td>
                <td className="border border-black/60 px-2 py-2 text-right align-top">{fmt(v.total_amount)}</td>
              </tr>
            )}
            <tr className="font-bold">
              <td className="border border-black/60 px-2 py-1 text-right">Total</td>
              <td className="border border-black/60 px-2 py-1 text-right">{fmt(v.total_amount)}</td>
            </tr>
          </tbody>
        </table>

        {hasParticulars && ((v.gst_amount ?? 0) > 0 || (v.tds_amount ?? 0) > 0) && (() => {
          // GST is "added" (vendor/material bill) when net ≈ goods + gst − tds; otherwise it's a deduction
          const gstAdditive = Math.round(Number(v.net_payable ?? 0)) === Math.round(Number(v.total_amount) + Number(v.gst_amount || 0) - Number(v.tds_amount || 0));
          return (
            <div className="mt-2 ml-auto w-64 text-[12px]">
              <div className="flex justify-between"><span>{gstAdditive ? "Sub-total (goods)" : "Gross total"}</span><span>{fmt(v.total_amount)}</span></div>
              {(v.gst_amount ?? 0) > 0 && <div className="flex justify-between"><span>{gstAdditive ? "Add GST" : "Less GST"}{v.gst_rate ? ` @ ${v.gst_rate}%` : ""}</span><span>{gstAdditive ? "+ " : "− "}{fmt(v.gst_amount)}</span></div>}
              {(v.tds_amount ?? 0) > 0 && <div className="flex justify-between"><span>Less TDS{v.tds_rate ? ` @ ${v.tds_rate}%` : ""}</span><span>− {fmt(v.tds_amount)}</span></div>}
              <div className="mt-0.5 flex justify-between border-t border-black/40 pt-0.5 font-bold"><span>Net payable</span><span>{fmt(v.net_payable ?? v.total_amount)}</span></div>
            </div>
          );
        })()}

        {/* statutory certification block */}
        <div className="mt-4 space-y-2 text-[12px] leading-relaxed">
          <div>
            Certified that the measurement on which the entries in this bill are based were made by{" "}
            <u>{certifiedBy ?? "____________"}</u> (Name) <u>SDO</u> (Rank) on <u>{dstr(v.certified_at)}</u> (Date)
            and recorded at page <span className="border-b border-dotted border-black/50">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span> of Register No. <span className="border-b border-dotted border-black/50">&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;</span>.
          </div>
          <div>Received the above amount of Rs. <u>{v.amount_words}</u></div>
          <div className="pt-1">This amount of Rs. <u>{fmt(v.total_amount)}</u> has been disbursed by me.</div>
          <div className="pt-1">Passed for Rs. <u>{fmt(v.total_amount)}</u>.</div>
        </div>

        {/* statutory certifications (प्रमाणीकरण) — Ranger & SDO are digitally verified, others signed manually */}
        <div className="mt-6 space-y-5 text-[12px] leading-relaxed">
          {certifications.map((c, i) => (
            <div key={i} className="break-inside-avoid">
              <p className="text-justify">{c.text}</p>
              <div className="ml-auto mt-2 w-60 text-center">
                {c.name && c.when
                  ? <VerifiedStamp name={c.name} role={c.role} when={c.when} />
                  : <div className="mb-7 border-b border-black/50" />}
                <div className="font-semibold">{c.role}</div>
                <div className="text-[11px] text-black/70">{c.area} ___________________</div>
              </div>
            </div>
          ))}
        </div>

        {cancelled && (
          <div className="mt-4 rounded border border-red-500 bg-red-50 px-3 py-1.5 text-center text-[11px] text-red-700">
            ⊘ <b>Cancelled</b>{v.return_remark ? ` · ${v.return_remark}` : ""}
          </div>
        )}
        {v.bank_paid && !cancelled && (
          <div className="mt-3 rounded border border-emerald-500 bg-emerald-50 px-3 py-1.5 text-center text-[11px] text-emerald-800">
            💳 <b>Paid in bank</b>{v.bank_ref ? ` · UTR/Ref: ${v.bank_ref}` : ""}{v.bank_paid_at ? ` · ${new Date(v.bank_paid_at).toLocaleDateString("en-IN")}` : ""}
          </div>
        )}

        <div className="mt-4 text-[9px] italic text-black/50">
          If it is impracticable to mark measurements, a remark to this effect specifying the reasons should be recorded.
        </div>
        <div className="mt-1 text-center text-[10px] text-black/50">
          Status: {v.status.toUpperCase()} · Verify live at {siteUrl}/status/{v.id}
        </div>
      </div>

      {(imgs.length > 0 || pdfs.length > 0) && (
        <div className="print-sheet mx-auto mt-6 max-w-[800px] bg-white p-10 text-black shadow" style={{ fontFamily: "serif", breakBefore: "page" }}>
          <div className="mb-3 text-center text-sm font-bold">Supporting documents · Voucher {v.challan_no}</div>
          <div className="space-y-6">
            {imgs.map((a, i) => (
              <figure key={i}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={a.url} alt={a.name} className="mx-auto max-h-[900px] w-auto max-w-full border border-black/20" />
                <figcaption className="mt-1 text-center text-[10px] text-black/50">{a.name}</figcaption>
              </figure>
            ))}
          </div>
          {pdfs.length > 0 && (
            <div className="mt-6 text-[11px]">
              <div className="font-bold">PDF attachments:</div>
              <ul className="ml-4 list-disc">
                {pdfs.map((a, i) => <li key={i}><a href={a.url} target="_blank" rel="noreferrer" className="underline">{a.name}</a></li>)}
              </ul>
            </div>
          )}
        </div>
      )}
    </main>
  );
}
