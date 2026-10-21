export type Role = "super_admin" | "admin" | "dfo" | "range_maker" | "range_checker" | "ceo_campa" | "ccf";
export type VoucherStatus = "raised" | "certified" | "passed" | "returned";
export type ClarificationAudience = "dfo" | "range" | "admin" | "exec";
export type ClarificationStatus = "open" | "resolved";
export type WorkCategory = "labour" | "material" | "composite";
export type TrackStatus =
  | "not_started" | "in_progress" | "on_hold" | "delayed" | "completed";
export type CompartmentType = "RF" | "PF" | "OA";
export type JobStatus = "queued" | "running" | "partial" | "done" | "error";

export interface Profile {
  id: string;
  full_name: string;
  email: string;
  phone: string | null;
  role: Role;
  division_id: string | null;
  range_id: string | null;
  is_active: boolean;
}

export interface Division { id: string; name: string; name_hi: string | null; code: string | null; }
export interface SubDivision { id: string; division_id: string; name: string; name_hi: string | null; }
export interface Range {
  id: string; sub_division_id: string; division_id: string;
  name: string; name_hi: string | null; code: string | null;
}

export interface Project {
  id: string; division_id: string; range_id: string | null;
  name: string; name_hi: string | null; scheme: string | null;
  kind: "anr" | "campa" | null; year: string | null;
  area_ha: number | null; wage_rate: number | null;
  description: string | null; source_pdf: string | null;
}
export interface Subproject {
  id: string; project_id: string; division_id: string;
  name: string; name_hi: string | null; sanctioned: number | null;
  description: string | null; sort_order: number | null;
}
export interface Work {
  id: string; subproject_id: string; project_id: string; division_id: string;
  name: string; name_hi: string | null; category: WorkCategory;
  amount: number; qty: number | null; unit: string | null;
  rate: number | null; sor_no: string | null; sort_order: number | null;
}

export interface VoucherParticular {
  sno: number; desc: string; sor?: string;
  qty?: number | null; unit?: string | null; rate?: number | null; amount: number;
}
export interface Voucher {
  id: string; challan_no: string;
  division_id: string; range_id: string;
  project_id: string | null; subproject_id: string | null; work_id: string | null;
  project_name: string | null; head_of_service: string | null;
  payee_name: string; payee_contact: string | null;
  work_from: string | null; work_to: string | null;
  particulars: VoucherParticular[];
  labour_mandays: number | null; labour_rate: number | null; labour_amount: number | null;
  gst_rate: number | null; gst_amount: number | null;
  tds_rate: number | null; tds_amount: number | null; net_payable: number | null;
  total_amount: number; amount_words: string | null;
  status: VoucherStatus;
  raised_by: string | null; raised_at: string | null;
  certified_by: string | null; certified_at: string | null;
  passed_by: string | null; passed_at: string | null;
  bank_paid: boolean; bank_paid_at: string | null; bank_ref: string | null; bank_paid_by: string | null;
  return_remark: string | null;
  created_at: string;
}
