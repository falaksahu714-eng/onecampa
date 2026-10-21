// APO 2026-27 (ABSTRACT) — the standard CAMPA tables, transcribed from the sanctioned
// abstract. Each project is tagged with one of these table numbers (forest.projects.apo_table_no),
// and the report groups projects by table, rolling up their works' physical + amount totals.
//
// `rule` is the CAMPA/CAF rule column shown in the abstract; `note` is the italic NPV/Interest
// sub-header printed above each table's rows. A project may override `rule` via projects.campa_rule.

export interface ApoTable {
  no: number;
  head: string;
  rule: string;
  note?: string; // NPV / Interest sub-header line
}

export const APO_TABLES: ApoTable[] = [
  { no: 1, head: "Compensatory Afforestation Plantation", rule: "5(2)", note: "Mandatory Activities (Table 01 to 04)" },
  { no: 2, head: "Catchment Area Treatment Plan", rule: "5(2)", note: "Mandatory Activities (Table 01 to 04)" },
  { no: 3, head: "Integrated Wildlife Management Plan", rule: "5(2)", note: "Mandatory Activities (Table 01 to 04)" },
  { no: 4, head: "Other Works (Mandatory Activities)", rule: "CAF Act 2016", note: "Mandatory Activities (Table 01 to 04)" },
  { no: 5, head: "Artificial Regeneration (Plantation)", rule: "5(2)", note: "Net Present Value (NPV): 80% of NPV Fund as per Rule 5(2) & (3) of CAF Rules 2018 (Plantation)" },
  { no: 6, head: "Regeneration Works", rule: "5(2)", note: "Net Present Value (NPV): 80% of NPV Fund as per Rule 5(2) of CAF Rules 2018 (ANR)" },
  { no: 7, head: "Soil-Moisture Conservation", rule: "6(a)(vi)", note: "Interest Amount: 60% of Interest Amount as per Rule 6(a)(vi) of CAF Rules 2018 (Soil & Moisture Conservation)" },
  { no: 8, head: "Wildlife Habitat Improvement", rule: "5(2)", note: "Net Present Value (NPV): 80% of NPV Fund as per Rule 5(2) of CAF Rules 2018 (Wildlife Habitat Improvement)" },
  { no: 9, head: "Fire Management", rule: "5(2)", note: "Net Present Value (NPV): 80% of NPV Fund as per Rule 5(2) of CAF Rules 2018 (Fire Management)" },
  { no: 10, head: "Capacity Building / Awareness Activities", rule: "6(b)(vi)", note: "Interest Amount: 40% of Interest Amount as per Rule 6(b)(vi) of CAF Rules 2018 (Capacity Building / Awareness Activities)" },
  { no: 11, head: "Frontline Staff Quarters", rule: "5(3)", note: "Net Present Value (NPV): 20% of NPV Fund as per Rule 5(3) of CAF Rules 2018 (Frontline Staff Quarters)" },
  { no: 12, head: "Casual Labours", rule: "5(3)", note: "Net Present Value (NPV): 20% of NPV Fund as per Rule 5(3) of CAF Rules 2018 (Casual Labours)" },
  { no: 13, head: "Protection", rule: "6(b)(vi)", note: "Interest Amount: 40% of Interest Amount as per Rule 6(b)(vi) of CAF Rules 2018 (Protection)" },
  { no: 14, head: "Other Activities (Protection / Wildlife Management)", rule: "5(2)", note: "Net Present Value (NPV): 80% of NPV Fund as per Rule 5(2) of CAF Rules 2018 (Other Activities)" },
  { no: 15, head: "Other Activities", rule: "6(a)(vi)", note: "Interest Amount: 60% of Interest Amount as per Rule 6(a)(vi) of CAF Rules 2018 (Other Activities)" },
  { no: 16, head: "CAMPA Administrative Works", rule: "6(a)", note: "Proposed Activity from 60% Interest Amount as per CAP Rules 6(a)" },
  { no: 17, head: "CAMPA Administrative Works", rule: "6(b)", note: "Proposed Activity from 40% Interest Amount as per CAP Rules 6(b)" },
];

export const APO_TABLE_BY_NO: Map<number, ApoTable> = new Map(APO_TABLES.map((t) => [t.no, t]));

/** Short dropdown label, e.g. "Table-01 · Compensatory Afforestation Plantation · 5(2)" */
export function apoTableLabel(t: ApoTable): string {
  return `Table-${String(t.no).padStart(2, "0")} · ${t.head} · ${t.rule}`;
}
