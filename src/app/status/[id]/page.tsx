import { db } from "@/lib/db";
import { fmt, fmtL } from "@/lib/utils";

export const dynamic = "force-dynamic";

const STEP = [
  { key: "raised", label: "Raised", at: "raised_at" },
  { key: "certified", label: "Certified", at: "certified_at" },
  { key: "passed", label: "Passed & Disbursed", at: "passed_at" },
] as const;

export default async function StatusPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = db();
  let v: any = null;
  try {
    const { data: row } = await supabase
      .from("vouchers")
      .select("challan_no,payee_name,range_id,total_amount,amount_words,status,return_remark,particulars,raised_at,certified_at,passed_at")
      .eq("id", id)
      .maybeSingle();
    if (row) {
      let range_name: string | null = null;
      if (row.range_id) {
        const { data: rng } = await supabase.from("ranges").select("name").eq("id", row.range_id).maybeSingle();
        range_name = rng?.name ?? null;
      }
      // project only safe fields (never expose full particulars/contact)
      v = {
        ...row,
        range_name,
        particulars: Array.isArray(row.particulars)
          ? row.particulars.map((p: any) => ({ desc: p.desc, qty: p.qty, amount: p.amount }))
          : [],
      };
    }
  } catch {
    v = null;
  }

  if (!v) {
    return (
      <main className="grid min-h-screen place-items-center bg-forest-tint p-6">
        <div className="rounded-2xl bg-white p-8 text-center shadow">
          <div className="mb-2 text-4xl">🔍</div>
          <div className="font-bold text-forest-dark">Voucher not found</div>
          <div className="text-sm text-black/50">This QR code does not match any IX-59 voucher.</div>
        </div>
      </main>
    );
  }

  const reachedIdx = STEP.findIndex((s) => s.key === v.status);
  return (
    <main className="min-h-screen bg-forest-tint p-4">
      <div className="mx-auto max-w-md">
        <div className="mb-3 flex items-center gap-2 pt-4">
          <div className="grid h-9 w-9 place-items-center rounded-lg bg-forest text-xl">🌿</div>
          <div className="font-extrabold text-forest-dark">CAMPA One · Live Voucher Status</div>
        </div>
        <div className="rounded-2xl bg-white p-6 shadow">
          <div className="mb-1 text-xs text-black/50">IX-59 Voucher</div>
          <div className="text-xl font-extrabold text-forest-dark">{v.challan_no}</div>
          <div className="mt-1 text-sm text-black/60">{v.range_name}</div>

          <div className="my-4 rounded-xl bg-forest-tint p-4 text-center">
            <div className="text-3xl font-extrabold text-forest-dark">{fmt(v.total_amount)}</div>
            <div className="text-xs text-black/50">{v.amount_words}</div>
          </div>

          <dl className="mb-4 space-y-1 text-sm">
            <div className="flex justify-between"><dt className="text-black/50">Payee</dt><dd className="font-semibold">{v.payee_name}</dd></div>
          </dl>

          <ol className="relative border-l-2 border-forest/20 pl-5">
            {STEP.map((s, i) => {
              const done = v.status === "returned" ? i === 0 : i <= reachedIdx;
              return (
                <li key={s.key} className="mb-3 last:mb-0">
                  <span className={`absolute -left-[9px] grid h-4 w-4 place-items-center rounded-full text-[9px] ${done ? "bg-forest text-white" : "bg-gray-200"}`}>{done ? "✓" : ""}</span>
                  <div className={`text-sm font-semibold ${done ? "text-forest-dark" : "text-black/30"}`}>{s.label}</div>
                  {v[s.at] && <div className="text-[11px] text-black/40">{new Date(v[s.at]).toLocaleString("en-IN")}</div>}
                </li>
              );
            })}
          </ol>

          {v.status === "returned" && (
            <div className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
              Returned: {v.return_remark || "sent back for correction"}
            </div>
          )}

          {v.status === "cancelled" && (
            <div className="mt-3 rounded-lg bg-slate-100 px-3 py-2 text-xs font-semibold text-slate-700">
              ⊘ This voucher has been cancelled{v.return_remark ? ` · ${v.return_remark}` : ""}.
            </div>
          )}

          {Array.isArray(v.particulars) && v.particulars.length > 0 && (
            <div className="mt-4">
              <div className="mb-1 text-xs font-bold text-black/50">Particulars</div>
              <div className="divide-y divide-black/5 text-sm">
                {v.particulars.map((p: any, i: number) => (
                  <div key={i} className="flex justify-between py-1">
                    <span>{p.desc}</span>
                    <span className="font-semibold">{fmtL(p.amount)}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
        <p className="mt-3 text-center text-[11px] text-black/40">Scan verified against the live CAMPA One ledger.</p>
      </div>
    </main>
  );
}
