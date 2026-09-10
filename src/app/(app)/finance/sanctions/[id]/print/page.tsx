import { db } from "@/lib/db";
import { requireSession, activeDivisionId, isGlobalDivisionRole } from "@/lib/auth";
import { getDivision, officeTitleHi, signDesignationHi } from "@/lib/division";
import { PrintButton } from "@/components/PrintButton";

export const dynamic = "force-dynamic";

export default async function SanctionPrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await requireSession();
  const supabase = db();
  const { data: l } = await supabase.from("sanction_letters").select("*").eq("id", id).maybeSingle();
  const inScope = !l ? false
    : session.role === "admin" ? true
    : isGlobalDivisionRole(session.role) ? l.division_id === (await activeDivisionId(session))
    : l.division_id === session.division_id;
  if (!inScope) {
    return <div className="p-10 text-center text-black/50">Sanction letter not found or out of scope.</div>;
  }
  const division = await getDivision(l.division_id);
  const { data: rows } = await supabase.from("sanction_rows").select("*").eq("sanction_id", id).order("sort_order");
  const total = (rows ?? []).reduce((s: number, r: any) => s + (Number(r.amount_lakh) || 0), 0);

  return (
    <main className="min-h-screen bg-gray-100 p-6">
      <PrintButton />
      <div className="print-sheet mx-auto max-w-[800px] bg-white p-10 text-[13px] leading-relaxed text-black shadow" style={{ fontFamily: "serif" }}>
        <div className="text-center">
          <div className="font-bold">{l.office?.title ?? officeTitleHi(division)}</div>
          {l.office?.address && <div className="text-xs">{l.office.address}</div>}
        </div>
        <div className="my-3 text-center text-base font-bold">// प्रशासकीय स्वीकृति //</div>
        <div className="flex justify-between text-xs">
          <div>क्रमांक / Letter No: <b>{l.letter_no ?? "—"}</b></div>
          <div>{l.place ?? ""}{l.date ? `, दिनांक ${l.date}` : ""}</div>
        </div>

        <p className="mt-3">
          {l.scheme ? <>योजना/घटक <b>“{l.scheme}”</b> </> : null}
          {l.apo_year ? <>वर्ष <b>{l.apo_year}</b> </> : null}
          हेतु{l.ceo_letter_no ? <> मुख्य कार्यपालन अधिकारी कैम्पा के पत्र क्रमांक <b>{l.ceo_letter_no}</b></> : null}
          {l.dfo_order_no ? <> तथा वनमण्डल आदेश क्रमांक <b>{l.dfo_order_no}</b></> : null} के अनुक्रम में
          निम्नानुसार कार्यों हेतु प्रशासकीय स्वीकृति प्रदान की जाती है।
        </p>
        {l.head_line && <div className="mt-1 text-xs">{l.head_line}{l.subhead_line ? ` · ${l.subhead_line}` : ""}</div>}

        <table className="mt-3 w-full border-collapse text-[12px]">
          <thead>
            <tr>
              {["क्र", "परियोजना", "कार्य विवरण", "स्थल", "रकबा (हे.)", "राशि (लाख)"].map((h) => (
                <th key={h} className="border border-black/50 px-2 py-1">{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {(rows ?? []).map((r: any, i: number) => (
              <tr key={r.id}>
                <td className="border border-black/50 px-2 py-1 text-center">{i + 1}</td>
                <td className="border border-black/50 px-2 py-1">{r.project ?? ""}</td>
                <td className="border border-black/50 px-2 py-1">{r.work_desc ?? ""}</td>
                <td className="border border-black/50 px-2 py-1">{r.site ?? ""}</td>
                <td className="border border-black/50 px-2 py-1 text-right">{r.area_ha ?? ""}</td>
                <td className="border border-black/50 px-2 py-1 text-right">{r.amount_lakh ?? ""}</td>
              </tr>
            ))}
            <tr className="font-bold">
              <td className="border border-black/50 px-2 py-1 text-right" colSpan={5}>योग / Total</td>
              <td className="border border-black/50 px-2 py-1 text-right">{total} लाख</td>
            </tr>
          </tbody>
        </table>

        {(l.conditions ?? []).length > 0 && (
          <div className="mt-3">
            <div className="font-semibold">यह स्वीकृति निम्न शर्तों के अधीन होगी :</div>
            <ol className="ml-5 list-decimal text-[12px]">
              {l.conditions.map((c: string, i: number) => <li key={i}>{c}</li>)}
            </ol>
          </div>
        )}

        <div className="mt-10 text-right">
          <div className="inline-block text-center">
            <div className="mb-8 border-b border-black/50" />
            <div className="font-semibold">{l.sign?.name ?? ""}</div>
            <div className="text-xs">{l.sign?.designation ?? signDesignationHi(division)}</div>
          </div>
        </div>

        {(l.copies ?? []).length > 0 && (
          <div className="mt-4 text-[11px]">
            <div className="font-semibold">पृष्ठांकन क्रमांक ......... दिनांक ......... प्रतिलिपि :–</div>
            <ol className="ml-5 list-decimal">{l.copies.map((c: string, i: number) => <li key={i}>{c}</li>)}</ol>
          </div>
        )}
      </div>
    </main>
  );
}
