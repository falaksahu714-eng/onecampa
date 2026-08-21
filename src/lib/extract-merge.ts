import type { ExtractedProject, ExtractedSub, ExtractedWork } from "@/lib/gemini";

const key = (s: string) => s.trim().toLowerCase().replace(/\s+/g, " ");

/** Merge page-batch extraction results: same project name → merge subprojects;
 *  same subproject name within a project → concat works. Handles a coupe/year
 *  that straddles a page-batch boundary. */
export function mergeProjects(base: ExtractedProject[], incoming: ExtractedProject[]): ExtractedProject[] {
  const byName = new Map<string, ExtractedProject>();
  const order: string[] = [];
  const add = (p: ExtractedProject) => {
    const k = key(p.name || "");
    if (!k) return;
    let cur = byName.get(k);
    if (!cur) { cur = { ...p, subprojects: [] }; byName.set(k, cur); order.push(k); }
    else {
      cur.scheme ||= p.scheme; cur.kind ||= p.kind; cur.year ||= p.year; cur.area_ha ??= p.area_ha;
    }
    const subMap = new Map<string, ExtractedSub>();
    for (const sp of cur.subprojects ?? []) subMap.set(key(sp.name || ""), sp);
    for (const sp of p.subprojects ?? []) {
      const sk = key(sp.name || "");
      const ex = subMap.get(sk);
      if (ex) {
        ex.sanctioned ??= sp.sanctioned;
        ex.works = ([] as ExtractedWork[]).concat(ex.works ?? [], sp.works ?? []);
      } else {
        const copy: ExtractedSub = { ...sp, works: [...(sp.works ?? [])] };
        subMap.set(sk, copy);
        cur.subprojects = cur.subprojects ?? [];
        cur.subprojects.push(copy);
      }
    }
  };
  base.forEach(add);
  incoming.forEach(add);
  return order.map((k) => byName.get(k)!);
}
