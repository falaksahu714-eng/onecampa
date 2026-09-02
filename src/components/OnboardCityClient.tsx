"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, Input, Field, Select } from "@/components/ui";
import { switchDivision } from "@/app/(app)/actions";
import { onboardDivision, type OnboardPayload } from "@/app/(app)/admin/divisions/actions";

interface DivRow { id: string; name: string; name_hi: string | null; code: string | null; ranges: number; officers: number }
interface SubRow { name: string; ranges: string }
interface OffRow { full_name: string; email: string; phone: string; role: "dfo" | "range_maker" | "range_checker"; range: string }

const blankSub = (): SubRow => ({ name: "", ranges: "" });
const blankOff = (): OffRow => ({ full_name: "", email: "", phone: "", role: "range_maker", range: "" });

export function OnboardCityClient({ divisions, activeId }: { divisions: DivRow[]; activeId: string | null }) {
  const router = useRouter();
  const [showForm, setShowForm] = useState(divisions.length === 0);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const [div, setDiv] = useState({ name: "", name_hi: "", code: "" });
  const [subs, setSubs] = useState<SubRow[]>([blankSub()]);
  const [offs, setOffs] = useState<OffRow[]>([blankOff()]);
  const [tempPassword, setTempPassword] = useState("Forest@2026");

  // range names available for the officer "range" dropdown, gathered from the sub-division rows
  const rangeOptions = subs.flatMap((s) => s.ranges.split("\n").map((r) => r.trim()).filter(Boolean));

  async function onSwitch(id: string) {
    setBusy(true);
    try { await switchDivision(id); router.refresh(); } finally { setBusy(false); }
  }

  async function submit() {
    setMsg(null);
    const payload: OnboardPayload = {
      name: div.name, name_hi: div.name_hi, code: div.code,
      subDivisions: subs
        .map((s) => ({ name: s.name.trim(), ranges: s.ranges.split("\n").map((r) => r.trim()).filter(Boolean) }))
        .filter((s) => s.name),
      officers: offs
        .map((o) => ({ full_name: o.full_name.trim(), email: o.email.trim(), phone: o.phone.trim(), role: o.role, range: o.range.trim() }))
        .filter((o) => o.full_name && o.email),
      tempPassword,
    };
    setBusy(true);
    try {
      const res = await onboardDivision(payload);
      if (!res.ok) { setMsg("✗ " + res.error); return; }
      setMsg(`✓ Created ${payload.name}: ${res.ranges} ranges, ${res.officers} officers. Now active.`);
      setDiv({ name: "", name_hi: "", code: "" }); setSubs([blankSub()]); setOffs([blankOff()]);
      router.refresh();
    } finally { setBusy(false); }
  }

  return (
    <div className="p-6">
      <header className="mb-5 flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-extrabold text-forest-dark">Divisions</h1>
          <p className="text-sm text-black/50">Onboard a new forest division (city) and manage which one you are operating on.</p>
        </div>
        <Button onClick={() => setShowForm((v) => !v)}>{showForm ? "Close" : "＋ Onboard a city"}</Button>
      </header>

      <Card className="mb-6 overflow-x-auto p-0">
        <table className="w-full text-sm">
          <thead className="bg-black/[0.03] text-left text-xs uppercase text-black/50">
            <tr>{["Division", "Code", "Ranges", "Officers", ""].map((h) => <th key={h} className="px-4 py-2">{h}</th>)}</tr>
          </thead>
          <tbody>
            {divisions.map((d) => (
              <tr key={d.id} className="border-t border-black/5">
                <td className="px-4 py-2 font-medium">{d.name}{d.name_hi ? <span className="ml-1 text-black/40">· {d.name_hi}</span> : null}</td>
                <td className="px-4 py-2">{d.code ?? "—"}</td>
                <td className="px-4 py-2">{d.ranges}</td>
                <td className="px-4 py-2">{d.officers}</td>
                <td className="px-4 py-2 text-right">
                  {d.id === activeId
                    ? <span className="rounded-full bg-forest-tint px-2 py-1 text-xs font-semibold text-forest-dark">Active</span>
                    : <Button className="!px-3 !py-1 text-xs" disabled={busy} onClick={() => onSwitch(d.id)}>Switch to</Button>}
                </td>
              </tr>
            ))}
            {divisions.length === 0 && <tr><td colSpan={5} className="px-4 py-6 text-center text-black/40">No divisions yet — onboard your first city below.</td></tr>}
          </tbody>
        </table>
      </Card>

      {showForm && (
        <Card className="space-y-5">
          <div>
            <h2 className="mb-2 font-bold text-forest-dark">Division</h2>
            <div className="grid gap-3 sm:grid-cols-3">
              <Field label="Name (English)"><Input value={div.name} onChange={(e) => setDiv({ ...div, name: e.target.value })} placeholder="Surajpur Division" /></Field>
              <Field label="नाम (Hindi)"><Input value={div.name_hi} onChange={(e) => setDiv({ ...div, name_hi: e.target.value })} placeholder="सूरजपुर वनमंडल" /></Field>
              <Field label="Code"><Input value={div.code} onChange={(e) => setDiv({ ...div, code: e.target.value.toUpperCase() })} placeholder="SUR" maxLength={8} /></Field>
            </div>
          </div>

          <div>
            <h2 className="mb-2 font-bold text-forest-dark">Sub-divisions & ranges</h2>
            <p className="mb-2 text-xs text-black/50">One range per line inside each sub-division.</p>
            <div className="space-y-3">
              {subs.map((s, i) => (
                <div key={i} className="grid gap-3 sm:grid-cols-2">
                  <Field label={`Sub-division ${i + 1}`}><Input value={s.name} onChange={(e) => setSubs(subs.map((x, j) => j === i ? { ...x, name: e.target.value } : x))} placeholder="Sub Division Surajpur" /></Field>
                  <Field label="Ranges (one per line)">
                    <textarea className="min-h-[64px] w-full rounded-lg border border-black/15 px-3 py-2 text-sm outline-none focus:border-forest"
                      value={s.ranges} onChange={(e) => setSubs(subs.map((x, j) => j === i ? { ...x, ranges: e.target.value } : x))}
                      placeholder={"Surajpur\nRamanujnagar\nKudargarh"} />
                  </Field>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <Button className="!px-3 !py-1 text-xs" onClick={() => setSubs([...subs, blankSub()])}>＋ Sub-division</Button>
              {subs.length > 1 && <Button className="!px-3 !py-1 text-xs" onClick={() => setSubs(subs.slice(0, -1))}>－ Remove last</Button>}
            </div>
          </div>

          <div>
            <h2 className="mb-2 font-bold text-forest-dark">Officers</h2>
            <p className="mb-2 text-xs text-black/50">DFO = division checker (no range). Maker/Checker must pick a range entered above.</p>
            <div className="space-y-2">
              {offs.map((o, i) => (
                <div key={i} className="grid gap-2 md:grid-cols-5">
                  <Input value={o.full_name} onChange={(e) => setOffs(offs.map((x, j) => j === i ? { ...x, full_name: e.target.value } : x))} placeholder="Full name" />
                  <Input value={o.email} onChange={(e) => setOffs(offs.map((x, j) => j === i ? { ...x, email: e.target.value } : x))} placeholder="email@gov.in" />
                  <Input value={o.phone} onChange={(e) => setOffs(offs.map((x, j) => j === i ? { ...x, phone: e.target.value } : x))} placeholder="Phone" />
                  <Select value={o.role} onChange={(e) => setOffs(offs.map((x, j) => j === i ? { ...x, role: e.target.value as OffRow["role"] } : x))}>
                    <option value="range_maker">Maker (RFO)</option>
                    <option value="range_checker">Checker (SDO)</option>
                    <option value="dfo">DFO</option>
                  </Select>
                  <Select value={o.range} disabled={o.role === "dfo"}
                    onChange={(e) => setOffs(offs.map((x, j) => j === i ? { ...x, range: e.target.value } : x))}>
                    <option value="">— range —</option>
                    {rangeOptions.map((r) => <option key={r} value={r}>{r}</option>)}
                  </Select>
                </div>
              ))}
            </div>
            <div className="mt-2 flex gap-2">
              <Button className="!px-3 !py-1 text-xs" onClick={() => setOffs([...offs, blankOff()])}>＋ Officer</Button>
              {offs.length > 1 && <Button className="!px-3 !py-1 text-xs" onClick={() => setOffs(offs.slice(0, -1))}>－ Remove last</Button>}
            </div>
          </div>

          <div className="flex items-end justify-between gap-3">
            <Field label="Temp password (all officers)"><Input value={tempPassword} onChange={(e) => setTempPassword(e.target.value)} /></Field>
            <Button disabled={busy} onClick={submit}>{busy ? "Onboarding…" : "Create division"}</Button>
          </div>

          {msg && <div className={`rounded-lg px-3 py-2 text-sm ${msg.startsWith("✓") ? "bg-green-50 text-green-800" : "bg-red-50 text-red-700"}`}>{msg}</div>}
          <p className="text-xs text-black/40">Compartments (वनकक्ष) are loaded separately from the Division-Details PDF via the compartment loader — they are not entered here.</p>
        </Card>
      )}
    </div>
  );
}
