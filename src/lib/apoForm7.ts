// AUTO-GENERATED from 'APO Format (New Form - 7) 2026-27'. The fixed Form-VII template:
// Tables 1-15 with heads, works, and total rows. Each total row carries the exact work
// keys it sums, so auto-totals are computed by summing entries for those keys.

export interface F7Work { kind: 'work'; key: string; headNo: string; head: string; subHeadNo: string; name: string; }
export interface F7Table { kind: 'table'; no: number; title: string; }
export interface F7HeadGroup { kind: 'headGroup'; code: string; name: string; }
export interface F7Total { kind: 'total'; label: string; sumKeys: string[]; strong?: boolean; }
export type F7Row = F7Work | F7Table | F7HeadGroup | F7Total;

export const APO_F7_ROWS: F7Row[] = [
  {
    "kind": "table",
    "no": 1,
    "title": "Table 1: Mandatory Activities-Compensatory Afforestation (CA)"
  },
  {
    "kind": "headGroup",
    "code": "(1)",
    "name": "Mandatory Works"
  },
  {
    "kind": "work",
    "key": "w1_1",
    "headNo": "1.1",
    "head": "Compensatory Afforestation Plantations",
    "subHeadNo": "001",
    "name": "1st year (Site Preparation)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w1_1"
    ]
  },
  {
    "kind": "work",
    "key": "w1_2",
    "headNo": "1.1",
    "head": "Penal Compensatory Afforestation (PCA)",
    "subHeadNo": "002",
    "name": "1st year (Site Preparation)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w1_2"
    ]
  },
  {
    "kind": "work",
    "key": "w1_3",
    "headNo": "1.1",
    "head": "Maintenance of Committed liabilities Old CA Plantation, Other Mandatory Actitivities & Wildlife Management Plan ( 2nd Yr. To 10th Yr.)",
    "subHeadNo": "003",
    "name": "a) 2nd Year (Plantation)"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_3"
    ]
  },
  {
    "kind": "work",
    "key": "w1_4",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "b) 3rd year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_4"
    ]
  },
  {
    "kind": "work",
    "key": "w1_5",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "c) 4th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_5"
    ]
  },
  {
    "kind": "work",
    "key": "w1_6",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "d) 5th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_6"
    ]
  },
  {
    "kind": "work",
    "key": "w1_7",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "e) 6th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_7"
    ]
  },
  {
    "kind": "work",
    "key": "w1_8",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "f) 7th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_8"
    ]
  },
  {
    "kind": "work",
    "key": "w1_9",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "g) 8th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_9"
    ]
  },
  {
    "kind": "work",
    "key": "w1_10",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "h) 9th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_10"
    ]
  },
  {
    "kind": "work",
    "key": "w1_11",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "i) 10th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w1_11"
    ]
  },
  {
    "kind": "total",
    "label": "Sub Total (2nd to 10th Year)",
    "sumKeys": [
      "w1_3",
      "w1_4",
      "w1_5",
      "w1_6",
      "w1_7",
      "w1_8",
      "w1_9",
      "w1_10",
      "w1_11"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-01",
    "sumKeys": [
      "w1_1",
      "w1_2",
      "w1_3",
      "w1_4",
      "w1_5",
      "w1_6",
      "w1_7",
      "w1_8",
      "w1_9",
      "w1_10",
      "w1_11"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 2,
    "title": "Table 2: Mandatory Activity: Catchment Area Treatment Plan"
  },
  {
    "kind": "headGroup",
    "code": "(2)",
    "name": "Mandatory Activity"
  },
  {
    "kind": "work",
    "key": "w2_12",
    "headNo": "2.1",
    "head": "Catchment Area Treatment Plan",
    "subHeadNo": "001",
    "name": "a) Proposed Works (1st Year)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w2_12"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-02",
    "sumKeys": [
      "w2_12"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 3,
    "title": "Table 3. Mandatory Activity: Integrated wildlife Management Plan (IWMP)"
  },
  {
    "kind": "headGroup",
    "code": "(3)",
    "name": "Mandatory Activity"
  },
  {
    "kind": "work",
    "key": "w3_13",
    "headNo": "3.1",
    "head": "Integrated wildlife Management Plan (IWMP)",
    "subHeadNo": "001",
    "name": "a) Proposed Works (1st Year)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w3_13"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-03",
    "sumKeys": [
      "w3_13"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 4,
    "title": "Table 4: Mandatory Activity: Other Component (Plantation below Transmission Line/Creation of Safety Zone/Soil water conservation/Avi-fauna/"
  },
  {
    "kind": "headGroup",
    "code": "(4)",
    "name": "Other Mandatory Activity"
  },
  {
    "kind": "work",
    "key": "w4_14",
    "headNo": "4.1",
    "head": "Plantation below Transmission Line",
    "subHeadNo": "001",
    "name": "a) Proposed Works (1st Year)"
  },
  {
    "kind": "work",
    "key": "w4_15",
    "headNo": "4.1",
    "head": "Avi-fauna Plan",
    "subHeadNo": "002",
    "name": "b) Proposed Works (1st Year)"
  },
  {
    "kind": "work",
    "key": "w4_16",
    "headNo": "4.1",
    "head": "Soil Water Conservation Works",
    "subHeadNo": "003",
    "name": "c) Proposed Works (1st Year)"
  },
  {
    "kind": "work",
    "key": "w4_17",
    "headNo": "4.1",
    "head": "GAP PLANTATION",
    "subHeadNo": "004",
    "name": "d) Proposed Works (1st Year)"
  },
  {
    "kind": "work",
    "key": "w4_18",
    "headNo": "4.1",
    "head": "Creation of Safety Zone",
    "subHeadNo": "005",
    "name": "e) Proposed Works (1st Year)"
  },
  {
    "kind": "work",
    "key": "w4_19",
    "headNo": "4.1",
    "head": "Other works under Mandatory Activity",
    "subHeadNo": "006",
    "name": "f) Proposed Works (1st Year)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w4_14",
      "w4_15",
      "w4_16",
      "w4_17",
      "w4_18",
      "w4_19"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-04",
    "sumKeys": [
      "w4_14",
      "w4_15",
      "w4_16",
      "w4_17",
      "w4_18",
      "w4_19"
    ],
    "strong": true
  },
  {
    "kind": "total",
    "label": "Total of Mandatory Works Table-01 to Table04",
    "sumKeys": [
      "w1_1",
      "w1_2",
      "w1_3",
      "w1_4",
      "w1_5",
      "w1_6",
      "w1_7",
      "w1_8",
      "w1_9",
      "w1_10",
      "w1_11",
      "w2_12",
      "w3_13",
      "w4_14",
      "w4_15",
      "w4_16",
      "w4_17",
      "w4_18",
      "w4_19"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 5,
    "title": "Table - Table - 05 - Net Present Value (NPV):- 80% of NPV Fund As per Rule 5 (2) (Plantation)"
  },
  {
    "kind": "headGroup",
    "code": "(5)",
    "name": "5.1-Artificial regeneration (Plantations)"
  },
  {
    "kind": "work",
    "key": "w5_20",
    "headNo": "5.1",
    "head": "Maintenance of Committed Liabilities (2nd 5th Year & 9th Yr. Maintenance of Old NPV Plantations & Other Works",
    "subHeadNo": "001",
    "name": "2nd Year (Plantation)"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w5_20"
    ]
  },
  {
    "kind": "work",
    "key": "w5_21",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "3rd year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w5_21"
    ]
  },
  {
    "kind": "work",
    "key": "w5_22",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "4th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w5_22"
    ]
  },
  {
    "kind": "work",
    "key": "w5_23",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "5th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w5_23"
    ]
  },
  {
    "kind": "work",
    "key": "w5_24",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "6th year Maintenance"
  },
  {
    "kind": "total",
    "label": "Total",
    "sumKeys": [
      "w5_24"
    ]
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w5_20",
      "w5_21",
      "w5_22",
      "w5_23",
      "w5_24"
    ]
  },
  {
    "kind": "headGroup",
    "code": "(5)",
    "name": "5.2-Hi-tech Barrier-Net Present Value (NPV):- 80% of NPV Fund As per Rule 5(2)"
  },
  {
    "kind": "work",
    "key": "w5_25",
    "headNo": "5.2",
    "head": "Hi-tech Barrier",
    "subHeadNo": "001",
    "name": "Upgradation/Maintenance of Hi-Tech Barrier"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w5_25"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-05",
    "sumKeys": [
      "w5_20",
      "w5_21",
      "w5_22",
      "w5_23",
      "w5_24",
      "w5_25"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 6,
    "title": "Table - 06 - Net Present Value (NPV):- 80% of NPV Fund As per Rule 5 (2) of CAF Rules 2018 (ANR)"
  },
  {
    "kind": "headGroup",
    "code": "(6)",
    "name": "6.1-Regeneration Works"
  },
  {
    "kind": "work",
    "key": "w6_26",
    "headNo": "6.1",
    "head": "Rehabilitation of Existing degraded Bamboo Areas",
    "subHeadNo": "001",
    "name": "Rehabilitation of Existing degraded Bamboo Areas (1st Year)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w6_26"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-06",
    "sumKeys": [
      "w6_26"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 7,
    "title": "Table - 07 - Interest Amount: 60% of Interest Amount As per Rule 6 (a)(vi) of CAF Rules 2018 (Soil & Moisture Conservation)"
  },
  {
    "kind": "headGroup",
    "code": "(7)",
    "name": "7.1-Soil & Moisture Conservation"
  },
  {
    "kind": "work",
    "key": "w7_27",
    "headNo": "7.1",
    "head": "Soil & Moisture Conservation works",
    "subHeadNo": "001",
    "name": "Soil & Moisture Conservation works"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w7_27"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-07",
    "sumKeys": [
      "w7_27"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 8,
    "title": "Table - 08 - Net Present Value (NPV):- 80% of NPV Fund As per Rule 5 (2) of CAF Rules 2018 (Wildlife Habitat Improvement)"
  },
  {
    "kind": "headGroup",
    "code": "(8)",
    "name": "8.1-Wildlife Habitat Improvement"
  },
  {
    "kind": "work",
    "key": "w8_28",
    "headNo": "8.1",
    "head": "Wildlife habitat improvements other works (Territorial and wildlife protected areas)",
    "subHeadNo": "001",
    "name": "Grass land/Pasture development (with Seed Sowing) - 1st Year"
  },
  {
    "kind": "work",
    "key": "w8_29",
    "headNo": "",
    "head": "",
    "subHeadNo": "002",
    "name": "Trap Camera"
  },
  {
    "kind": "work",
    "key": "w8_30",
    "headNo": "",
    "head": "",
    "subHeadNo": "003",
    "name": "Village relocation"
  },
  {
    "kind": "work",
    "key": "w8_31",
    "headNo": "",
    "head": "",
    "subHeadNo": "004",
    "name": "Construction of Pond/Tank/Dam"
  },
  {
    "kind": "work",
    "key": "w8_32",
    "headNo": "",
    "head": "",
    "subHeadNo": "005",
    "name": "Construction of Patrolling Camp"
  },
  {
    "kind": "work",
    "key": "w8_33",
    "headNo": "",
    "head": "",
    "subHeadNo": "006",
    "name": "E- Surveillance System Maintenance for real time Monitoring"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w8_28",
      "w8_29",
      "w8_30",
      "w8_31",
      "w8_32",
      "w8_33"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-08",
    "sumKeys": [
      "w8_28",
      "w8_29",
      "w8_30",
      "w8_31",
      "w8_32",
      "w8_33"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 9,
    "title": "Table - 09 -Net Present Value (NPV):- 80% of NPV Fund As per Rule 5 (2) of CAF Rules 2018 (Fire Management)"
  },
  {
    "kind": "headGroup",
    "code": "(9)",
    "name": "9.1-Fire Management"
  },
  {
    "kind": "work",
    "key": "w9_34",
    "headNo": "9.1",
    "head": "Fire Management",
    "subHeadNo": "001",
    "name": "Fire Watcher (Fire Protection - during the fire Season 15 Feb. To 15 June by Fire Watcher Engagement of Local Resident )"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w9_34"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-09",
    "sumKeys": [
      "w9_34"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 10,
    "title": "Table - 10 - Interest Amount: 40% of Interest Amount As per Rule 6 (b)(vi) of CAF Rules 2018 (Capacity Building/ Awareness Activities)"
  },
  {
    "kind": "headGroup",
    "code": "(10)",
    "name": "10-Capacity Building/ Awareness Activities"
  },
  {
    "kind": "work",
    "key": "w10_35",
    "headNo": "10.1",
    "head": "Capacity Building/ Awareness Activities",
    "subHeadNo": "001",
    "name": "Capacity Building/ Workshop/ awareness programme Refresher Courses of 1. Deputy Rangers 2. Foresters 3. Forest Guards 4. Clerical/office Staffs"
  },
  {
    "kind": "work",
    "key": "w10_36",
    "headNo": "",
    "head": "",
    "subHeadNo": "002",
    "name": "Publicity and exhibition"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w10_35",
      "w10_36"
    ]
  },
  {
    "kind": "work",
    "key": "w10_37",
    "headNo": "10.2",
    "head": "Monitoring & Evaluation",
    "subHeadNo": "001",
    "name": "Monitoring & Evaluation and third party monitoring of various work of State Fund"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w10_37"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-10",
    "sumKeys": [
      "w10_35",
      "w10_36",
      "w10_37"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 11,
    "title": "Table - 11 - Net Present Value (NPV):- 20% of NPV Fund As per Rule 5 (3) of CAF Rules 2018 (Frontline Staff Quarters)"
  },
  {
    "kind": "headGroup",
    "code": "(11)",
    "name": "11.1-Frontline Staff Quarters"
  },
  {
    "kind": "work",
    "key": "w11_38",
    "headNo": "11.1",
    "head": "Frontline Staff Quarters",
    "subHeadNo": "001",
    "name": "Range Office Building"
  },
  {
    "kind": "work",
    "key": "w11_39",
    "headNo": "",
    "head": "",
    "subHeadNo": "002",
    "name": "Range Officer Residence"
  },
  {
    "kind": "work",
    "key": "w11_40",
    "headNo": "",
    "head": "",
    "subHeadNo": "003",
    "name": "Forester/Dy. Ranger Residence"
  },
  {
    "kind": "work",
    "key": "w11_41",
    "headNo": "",
    "head": "",
    "subHeadNo": "004",
    "name": "Forest Guard Residence"
  },
  {
    "kind": "work",
    "key": "w11_42",
    "headNo": "",
    "head": "",
    "subHeadNo": "005",
    "name": "Development of staff amenities in forest colonies"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w11_38",
      "w11_39",
      "w11_40",
      "w11_41",
      "w11_42"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-11",
    "sumKeys": [
      "w11_38",
      "w11_39",
      "w11_40",
      "w11_41",
      "w11_42"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 12,
    "title": "Table - 12 - Net Present Value (NPV):- 20% of NPV Fund As per Rule 5 (3) of CAF Rules 2018 (Casual Labours)"
  },
  {
    "kind": "headGroup",
    "code": "(12)",
    "name": "12.1-Casual Labours"
  },
  {
    "kind": "work",
    "key": "w12_43",
    "headNo": "12.1",
    "head": "Casual Labours",
    "subHeadNo": "001",
    "name": "Casual engagement of local villagers to assist regular staff of State Forest Department for protection of forest and wildlife (42 Divisions/ 10 labor each Division)"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w12_43"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-12",
    "sumKeys": [
      "w12_43"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 13,
    "title": "Table - 13 - Interest Amount: 40% of Interest Amount As per Rule 6 (b)(vi) of CAF Rules 2018 (Protection)"
  },
  {
    "kind": "headGroup",
    "code": "(13)",
    "name": "13.1-Protection"
  },
  {
    "kind": "work",
    "key": "w13_44",
    "headNo": "13.1",
    "head": "Protection",
    "subHeadNo": "001",
    "name": "Patrolling in forest area by Territorial & Wildlife staff to prevent illicit felling, poaching, encroachment, illegal mining, illegal transportation of forest produce"
  },
  {
    "kind": "work",
    "key": "w13_45",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "Replacement of old strike force vehicles (purchase of New vehicles-Mahindra Bolero/camper)"
  },
  {
    "kind": "work",
    "key": "w13_46",
    "headNo": "",
    "head": "",
    "subHeadNo": "002",
    "name": "Construction of Munara inside Forest Areas"
  },
  {
    "kind": "work",
    "key": "w13_47",
    "headNo": "",
    "head": "",
    "subHeadNo": "",
    "name": "Construction of Munara inside Forest Areas (CGRVVN)"
  },
  {
    "kind": "work",
    "key": "w13_48",
    "headNo": "",
    "head": "",
    "subHeadNo": "003",
    "name": "Installation of Solar High Mast Light for human-Wildlife conflict management"
  },
  {
    "kind": "work",
    "key": "w13_49",
    "headNo": "",
    "head": "",
    "subHeadNo": "004",
    "name": "Regeneration & Protection of Forest in highly Sensitive Areas"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w13_44",
      "w13_45",
      "w13_46",
      "w13_47",
      "w13_48",
      "w13_49"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-13",
    "sumKeys": [
      "w13_44",
      "w13_45",
      "w13_46",
      "w13_47",
      "w13_48",
      "w13_49"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 14,
    "title": "Table - 14 - Net Present Value (NPV):- 80% of NPV Fund As per Rule 5 (2) of CAF Rules 2018 (Other Activities)"
  },
  {
    "kind": "headGroup",
    "code": "(14)",
    "name": "14.1-Other Activities"
  },
  {
    "kind": "work",
    "key": "w14_50",
    "headNo": "14.1",
    "head": "Other Activities (Protection/Wildlife Management)",
    "subHeadNo": "001",
    "name": "Conservation & Protection of Sacred Woodland inside forest areas"
  },
  {
    "kind": "work",
    "key": "w14_51",
    "headNo": "",
    "head": "",
    "subHeadNo": "002",
    "name": "Covering Open Wells around forest areas for safety of wildlife"
  },
  {
    "kind": "work",
    "key": "w14_52",
    "headNo": "",
    "head": "",
    "subHeadNo": "003",
    "name": "Creation of Van Vigyan Kendra"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w14_50",
      "w14_51",
      "w14_52"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-14",
    "sumKeys": [
      "w14_50",
      "w14_51",
      "w14_52"
    ],
    "strong": true
  },
  {
    "kind": "table",
    "no": 15,
    "title": "Table - 15 - Interest Amount: 60% of Interest Amount As per Rule 6 (a)(vi) of CAF Rules 2018 (Other Activities)"
  },
  {
    "kind": "headGroup",
    "code": "(15)",
    "name": "15.1-Other Activities"
  },
  {
    "kind": "work",
    "key": "w15_53",
    "headNo": "15.1",
    "head": "Other Activities/ Overhead Expenditure",
    "subHeadNo": "001",
    "name": "Information Technology (IT) in Forestry -Man power for Geomatic Center (One GIS Operator & 01 Computer Operator in each Center)"
  },
  {
    "kind": "work",
    "key": "w15_54",
    "headNo": "",
    "head": "",
    "subHeadNo": "002",
    "name": "Establishment of Hi-tech Barrier for Forest Protection"
  },
  {
    "kind": "work",
    "key": "w15_55",
    "headNo": "",
    "head": "",
    "subHeadNo": "003",
    "name": "Construction of Causeway/Culvert on forest road mentioned in the working plan in territorial and protected areas"
  },
  {
    "kind": "work",
    "key": "w15_56",
    "headNo": "",
    "head": "",
    "subHeadNo": "004",
    "name": "Construction of Watch Tower"
  },
  {
    "kind": "work",
    "key": "w15_57",
    "headNo": "",
    "head": "",
    "subHeadNo": "005",
    "name": "Establishment of Hi-tech Nursery for Plant Production/Strengthening of nursery"
  },
  {
    "kind": "work",
    "key": "w15_58",
    "headNo": "",
    "head": "",
    "subHeadNo": "006",
    "name": "Study on Habitat Utilization by Wild Ungulates in selected grasslands of Guru-Ghasidas Tiger Reserve"
  },
  {
    "kind": "work",
    "key": "w15_59",
    "headNo": "",
    "head": "",
    "subHeadNo": "007",
    "name": "Plant Production for Govt. Lands (Distribution in Subsidised Rates)"
  },
  {
    "kind": "work",
    "key": "w15_60",
    "headNo": "",
    "head": "",
    "subHeadNo": "008",
    "name": "Strengthening of office of Nodal officer (VSSA) by PMV"
  },
  {
    "kind": "total",
    "label": "Sub Total",
    "sumKeys": [
      "w15_53",
      "w15_54",
      "w15_55",
      "w15_56",
      "w15_57",
      "w15_58",
      "w15_59",
      "w15_60"
    ]
  },
  {
    "kind": "total",
    "label": "Total of Table-15",
    "sumKeys": [
      "w15_53",
      "w15_54",
      "w15_55",
      "w15_56",
      "w15_57",
      "w15_58",
      "w15_59",
      "w15_60"
    ],
    "strong": true
  },
  {
    "kind": "total",
    "label": "Grand Total APO 2026-27 (Table-01 to 15)",
    "sumKeys": [
      "w1_1",
      "w1_2",
      "w1_3",
      "w1_4",
      "w1_5",
      "w1_6",
      "w1_7",
      "w1_8",
      "w1_9",
      "w1_10",
      "w1_11",
      "w2_12",
      "w3_13",
      "w4_14",
      "w4_15",
      "w4_16",
      "w4_17",
      "w4_18",
      "w4_19",
      "w5_20",
      "w5_21",
      "w5_22",
      "w5_23",
      "w5_24",
      "w5_25",
      "w6_26",
      "w7_27",
      "w8_28",
      "w8_29",
      "w8_30",
      "w8_31",
      "w8_32",
      "w8_33",
      "w9_34",
      "w10_35",
      "w10_36",
      "w10_37",
      "w11_38",
      "w11_39",
      "w11_40",
      "w11_41",
      "w11_42",
      "w12_43",
      "w13_44",
      "w13_45",
      "w13_46",
      "w13_47",
      "w13_48",
      "w13_49",
      "w14_50",
      "w14_51",
      "w14_52",
      "w15_53",
      "w15_54",
      "w15_55",
      "w15_56",
      "w15_57",
      "w15_58",
      "w15_59",
      "w15_60"
    ],
    "strong": true
  }
];

export const APO_F7_WORK_KEYS: string[] = ["w1_1", "w1_2", "w1_3", "w1_4", "w1_5", "w1_6", "w1_7", "w1_8", "w1_9", "w1_10", "w1_11", "w2_12", "w3_13", "w4_14", "w4_15", "w4_16", "w4_17", "w4_18", "w4_19", "w5_20", "w5_21", "w5_22", "w5_23", "w5_24", "w5_25", "w6_26", "w7_27", "w8_28", "w8_29", "w8_30", "w8_31", "w8_32", "w8_33", "w9_34", "w10_35", "w10_36", "w10_37", "w11_38", "w11_39", "w11_40", "w11_41", "w11_42", "w12_43", "w13_44", "w13_45", "w13_46", "w13_47", "w13_48", "w13_49", "w14_50", "w14_51", "w14_52", "w15_53", "w15_54", "w15_55", "w15_56", "w15_57", "w15_58", "w15_59", "w15_60"];

/** work keys in sheet order — used to map an uploaded Excel's work rows positionally. */
