import { RecordId } from "surrealdb"
import { connectAdminDb } from "./migrateDb.js"
import { createMemoryClient, whoAmI } from "../packages/core/src/services/memorySetup.js"

interface StaffMember {
  id: string
  fullName: string
  email: string
  designation: string
  office: "pune" | "aurangabad" | "ahmednagar"
  role: "owner" | "admin" | "reviewer" | "member"
  rootScopeId: string
}

interface ScopeNode {
  id: string
  name: string
  path: string
  parentId?: string
}

interface SeedMemoryItem {
  scope: string
  matchKey: string
  text: string
  labels: string[]
}

/**
 * 52 realistic employees modeled on a 50+ person Indian specialist GST firm:
 * - 1 Managing Partner (owner)
 * - 4 Practice / Branch Partners (admin)
 * - 9 Senior Tax & Audit Managers (reviewer)
 * - 38 GST Executives & CA Article Trainees (member)
 */
const STAFF_ROSTER: StaffMember[] = [
  // Managing Partner (Pune HQ)
  { id: "pritam_mahure", fullName: "CA Pritam Mahure", email: "pritam@pma-demo.in", designation: "Managing Partner", office: "pune", role: "owner", rootScopeId: "pma" },

  // Partners / Branch Heads (admin)
  { id: "sneha_kulkarni", fullName: "CA Sneha Kulkarni", email: "sneha.k@pma-demo.in", designation: "Partner — Litigation & Appeals", office: "pune", role: "admin", rootScopeId: "pma" },
  { id: "rohit_deshmukh", fullName: "CA Rohit Deshmukh", email: "rohit.d@pma-demo.in", designation: "Partner — Advisory & Health Checks", office: "pune", role: "admin", rootScopeId: "pma" },
  { id: "amey_joshi", fullName: "CA Amey Joshi", email: "amey.j@pma-demo.in", designation: "Branch Partner", office: "aurangabad", role: "admin", rootScopeId: "pma_aurangabad" },
  { id: "pranjal_patil", fullName: "CA Pranjal Patil", email: "pranjal.p@pma-demo.in", designation: "Branch Partner", office: "ahmednagar", role: "admin", rootScopeId: "pma_ahmednagar" },

  // Senior Tax / Audit Managers (reviewer - 9)
  { id: "vaibhav_gokhale", fullName: "CA Vaibhav Gokhale", email: "vaibhav.g@pma-demo.in", designation: "Senior Manager — Manufacturing & Auto", office: "pune", role: "reviewer", rootScopeId: "pma_pune" },
  { id: "manasi_apte", fullName: "CA Manasi Apte", email: "manasi.a@pma-demo.in", designation: "Senior Manager — SaaS & Export Refunds", office: "pune", role: "reviewer", rootScopeId: "pma_pune" },
  { id: "siddharth_bhave", fullName: "CA Siddharth Bhave", email: "siddharth.b@pma-demo.in", designation: "Manager — Departmental Audits", office: "pune", role: "reviewer", rootScopeId: "pma_pune" },
  { id: "pallavi_sathe", fullName: "CA Pallavi Sathe", email: "pallavi.s@pma-demo.in", designation: "Manager — Monthly Compliance QC", office: "pune", role: "reviewer", rootScopeId: "pma_pune" },
  { id: "nikhil_kale", fullName: "Nikhil Kale", email: "nikhil.k@pma-demo.in", designation: "Tax Manager — Pharma & Healthcare", office: "pune", role: "reviewer", rootScopeId: "pma_pune" },
  { id: "swapnil_jadhav", fullName: "CA Swapnil Jadhav", email: "swapnil.j@pma-demo.in", designation: "Manager — Logistics & RCM", office: "aurangabad", role: "reviewer", rootScopeId: "pma_aurangabad" },
  { id: "ashwini_more", fullName: "Ashwini More", email: "ashwini.m@pma-demo.in", designation: "Senior Consultant — Agro & Rule 42", office: "aurangabad", role: "reviewer", rootScopeId: "pma_aurangabad" },
  { id: "tanmay_kulkarni", fullName: "CA Tanmay Kulkarni", email: "tanmay.k@pma-demo.in", designation: "Manager — Infra & Works Contract", office: "ahmednagar", role: "reviewer", rootScopeId: "pma_ahmednagar" },
  { id: "gauri_shinde", fullName: "Gauri Shinde", email: "gauri.s@pma-demo.in", designation: "Senior Consultant — Annual Returns (9/9C)", office: "ahmednagar", role: "reviewer", rootScopeId: "pma_ahmednagar" },

  // Juniors: GST Executives & CA Article Trainees (member - 38)
  // Pune HQ (22)
  { id: "aarav_deshpande", fullName: "Aarav Deshpande", email: "aarav.d@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "aditi_phadke", fullName: "Aditi Phadke", email: "aditi.p@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "omkar_chavan", fullName: "Omkar Chavan", email: "omkar.c@pma-demo.in", designation: "GST Executive (1.5 yrs)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "rutuja_sawant", fullName: "Rutuja Sawant", email: "rutuja.s@pma-demo.in", designation: "CA Article Trainee (Year 3)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "pranav_mane", fullName: "Pranav Mane", email: "pranav.m@pma-demo.in", designation: "GST Executive (1 yr)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "sayali_kadam", fullName: "Sayali Kadam", email: "sayali.k@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "tejas_gaikwad", fullName: "Tejas Gaikwad", email: "tejas.g@pma-demo.in", designation: "GST Executive (2 yrs)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "shreya_bapat", fullName: "Shreya Bapat", email: "shreya.b@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "kunal_thorat", fullName: "Kunal Thorat", email: "kunal.t@pma-demo.in", designation: "GST Executive (6 mos)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "neha_khot", fullName: "Neha Khot", email: "neha.k@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "atharva_limaye", fullName: "Atharva Limaye", email: "atharva.l@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "pooja_dixit", fullName: "Pooja Dixit", email: "pooja.d@pma-demo.in", designation: "GST Executive (1.5 yrs)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "rohan_naik", fullName: "Rohan Naik", email: "rohan.n@pma-demo.in", designation: "CA Article Trainee (Year 3)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "ketaki_oak", fullName: "Ketaki Oak", email: "ketaki.o@pma-demo.in", designation: "GST Executive (1 yr)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "saurabh_pawar", fullName: "Saurabh Pawar", email: "saurabh.p@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "mugdha_paranjape", fullName: "Mugdha Paranjape", email: "mugdha.p@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "varun_salunkhe", fullName: "Varun Salunkhe", email: "varun.s@pma-demo.in", designation: "GST Executive (2 yrs)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "ishwari_date", fullName: "Ishwari Date", email: "ishwari.d@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "aniket_bhosale", fullName: "Aniket Bhosale", email: "aniket.b@pma-demo.in", designation: "GST Executive (8 mos)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "divya_kulkarni", fullName: "Divya Kulkarni", email: "divya.k@pma-demo.in", designation: "CA Article Trainee (Year 3)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "harsh_wadhwa", fullName: "Harsh Wadhwa", email: "harsh.w@pma-demo.in", designation: "GST Executive (1 yr)", office: "pune", role: "member", rootScopeId: "pma_pune" },
  { id: "bhakti_kane", fullName: "Bhakti Kane", email: "bhakti.k@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "pune", role: "member", rootScopeId: "pma_pune" },

  // Aurangabad Branch (9)
  { id: "shubham_jadhav", fullName: "Shubham Jadhav", email: "shubham.j@pma-demo.in", designation: "GST Executive (1.5 yrs)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "sakshi_patwardhan", fullName: "Sakshi Patwardhan", email: "sakshi.p@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "mandar_wagh", fullName: "Mandar Wagh", email: "mandar.w@pma-demo.in", designation: "GST Executive (1 yr)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "priyanka_mule", fullName: "Priyanka Mule", email: "priyanka.m@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "vivek_solanke", fullName: "Vivek Solanke", email: "vivek.s@pma-demo.in", designation: "GST Executive (2 yrs)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "kalyani_bhide", fullName: "Kalyani Bhide", email: "kalyani.b@pma-demo.in", designation: "CA Article Trainee (Year 3)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "yashwant_rathod", fullName: "Yashwant Rathod", email: "yashwant.r@pma-demo.in", designation: "GST Executive (9 mos)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "ankita_kulkarni", fullName: "Ankita Kulkarni", email: "ankita.k@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },
  { id: "chinmay_deo", fullName: "Chinmay Deo", email: "chinmay.d@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "aurangabad", role: "member", rootScopeId: "pma_aurangabad" },

  // Ahmednagar Branch (7)
  { id: "nikita_shelke", fullName: "Nikita Shelke", email: "nikita.s@pma-demo.in", designation: "GST Executive (1.5 yrs)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" },
  { id: "rushikesh_zende", fullName: "Rushikesh Zende", email: "rushikesh.z@pma-demo.in", designation: "CA Article Trainee (Year 2)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" },
  { id: "pranali_kardile", fullName: "Pranali Kardile", email: "pranali.k@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" },
  { id: "ajinkya_dighe", fullName: "Ajinkya Dighe", email: "ajinkya.d@pma-demo.in", designation: "GST Executive (2 yrs)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" },
  { id: "komal_tambe", fullName: "Komal Tambe", email: "komal.t@pma-demo.in", designation: "CA Article Trainee (Year 3)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" },
  { id: "mayur_kale", fullName: "Mayur Kale", email: "mayur.k@pma-demo.in", designation: "GST Executive (1 yr)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" },
  { id: "sanika_pawar", fullName: "Sanika Pawar", email: "sanika.p@pma-demo.in", designation: "CA Article Trainee (Year 1)", office: "ahmednagar", role: "member", rootScopeId: "pma_ahmednagar" }
]

const SCOPE_TREE: ScopeNode[] = [
  { id: "pma", name: "PMA Firm Playbook", path: "pma" },
  { id: "pma_gst_law", name: "Public GST Law & Circulars", path: "pma/gst-law", parentId: "pma" },
  { id: "pma_pune", name: "Pune HQ", path: "pma/pune", parentId: "pma" },
  { id: "pma_aurangabad", name: "Aurangabad Branch", path: "pma/aurangabad", parentId: "pma" },
  { id: "pma_ahmednagar", name: "Ahmednagar Branch", path: "pma/ahmednagar", parentId: "pma" },
  { id: "pma_clients", name: "Sample Clients", path: "pma/clients", parentId: "pma" },

  // 8 Sample Clients + Year-Specific Scopes
  { id: "client_sahyadri", name: "Sahyadri Auto Components (Sample)", path: "pma/clients/sahyadri-auto", parentId: "pma_clients" },
  { id: "client_sahyadri_19_20", name: "FY 2019-20", path: "pma/clients/sahyadri-auto/fy-2019-20", parentId: "client_sahyadri" },
  { id: "client_sahyadri_21_22", name: "FY 2021-22", path: "pma/clients/sahyadri-auto/fy-2021-22", parentId: "client_sahyadri" },
  { id: "client_sahyadri_23_24", name: "FY 2023-24", path: "pma/clients/sahyadri-auto/fy-2023-24", parentId: "client_sahyadri" },

  { id: "client_deccan", name: "Deccan Cloud SaaS Pvt Ltd (Sample)", path: "pma/clients/deccan-cloud", parentId: "pma_clients" },
  { id: "client_deccan_22_23", name: "FY 2022-23", path: "pma/clients/deccan-cloud/fy-2022-23", parentId: "client_deccan" },

  { id: "client_narmada", name: "Narmada Logistics & Freight (Sample)", path: "pma/clients/narmada-logistics", parentId: "pma_clients" },
  { id: "client_narmada_24_25", name: "FY 2024-25", path: "pma/clients/narmada-logistics/fy-2024-25", parentId: "client_narmada" },

  { id: "client_kaveri", name: "Kaveri Pharma Distributors (Sample)", path: "pma/clients/kaveri-pharma", parentId: "pma_clients" },
  { id: "client_vindhya", name: "Vindhya Infra Projects (Sample)", path: "pma/clients/vindhya-infra", parentId: "pma_clients" },
  { id: "client_godavari", name: "Godavari Agro Exports (Sample)", path: "pma/clients/godavari-agro", parentId: "pma_clients" },
  { id: "client_indrayani", name: "Indrayani Textile Mills (Sample)", path: "pma/clients/indrayani-textiles", parentId: "pma_clients" },
  { id: "client_bhima", name: "Bhima Precision Engineering (Sample)", path: "pma/clients/bhima-precision", parentId: "pma_clients" }
]

const SEED_MEMORIES: SeedMemoryItem[] = [
  // 1. Firm-wide SOPs (pma)
  {
    scope: "pma",
    matchKey: "monthly compliance calendar",
    text: "PMA Monthly Compliance Calendar: 1st-5th collect Sales/Purchase/Bank data from client accounts; 6th-10th validate HSN/B2B splits; 11th file GSTR-1; 12th-15th run GSTR-2B & IMS matching; 16th-18th Manager QC on GSTR-3B working papers; 19th Partner sign-off & PMT-06 challan approval; 20th file GSTR-3B and archive ARN.",
    labels: ["category=sop", "team=compliance", "time_saved=2h_per_client", "status=promoted"]
  },
  {
    scope: "pma",
    matchKey: "working paper QC",
    text: "Mandatory QC Rule before Partner Sign-Off: Article trainees must filter Purchase Registers by Ledger Name (Repairs, Canteen, Motor Car, Building) AND HSN/SAC codes (9963 catering, 8703 passenger vehicles, 9954 works contract), then attach PDF bills for any Repairs entry above ₹1,00,000.",
    labels: ["category=sop", "rule=sec_17_5", "time_saved=3h_review", "status=promoted"]
  },
  {
    scope: "pma",
    matchKey: "vendor default holdback",
    text: "PMA Client Advisory Standard: Under Section 16(2)(c) and Rule 37A, if a supplier fails to report an invoice in GSTR-2B/IMS or fails to file GSTR-3B, advise clients to withhold the 18% GST portion of vendor payment until compliance appears on the portal.",
    labels: ["category=advisory", "rule=rule_37a", "status=promoted"]
  },
  {
    scope: "pma",
    matchKey: "Section 74 downgrade",
    text: "PMA Litigation Playbook: Tax officers routinely invoke Section 74 (fraud/suppression, 100% penalty) on normal ledger mismatches. Always front-load defense checking whether mens rea / willful suppression is proved in the SCN; force reclassification to Section 73 (normal error) where ingredients fail.",
    labels: ["category=litigation", "rule=sec_73_74", "time_saved=5h_drafting", "status=promoted"]
  },

  // 2. Curated Public GST Law & Circulars (pma/gst-law)
  {
    scope: "pma/gst-law",
    matchKey: "08/2026-Central Tax",
    text: "Notification No. 08/2026-Central Tax (issued 25 Nov 2026, effective 1 Dec 2026): Substitutes CGST Rule 20(5) and (6) (amending base 3/2017 after 05/2026). Clean filers applying for GST registration cancellation who filed all returns and paid all dues get automatic electronic cancellation communicated via FORM GST REG-38; applications with pending returns (including CMP-08) or unpaid dues go to the Proper Officer.",
    labels: ["source=CBIC_Notif_08_2026", "effective_from=2026-12-01", "rule=rule_20", "status=promoted"]
  },
  {
    scope: "pma/gst-law",
    matchKey: "Section 16(5) retrospective",
    text: "Section 16(4) vs Section 16(5) & Circular No. 237/31/2024-GST: Enacted via Finance (No. 2) Act, 2024 with retrospective effect from 1 July 2017. Overrides strict Section 16(4) time-bar for FY 2017-18, 2018-19, 2019-20, and 2020-21 if ITC was claimed in GSTR-3B filed on or before 30 Nov 2021. Catch 1: Section 150 bars refunds of tax already paid/reversed. Catch 2: If order already passed, file electronic rectification under Notification 22/2024. Watch out for officers shifting grounds to GSTR-2A mismatches.",
    labels: ["source=CBIC_Circ_237_2024", "fy=2017-18..2020-21", "effective_from=2017-07-01", "time_saved=4.5h_research", "status=promoted"]
  },
  {
    scope: "pma/gst-law",
    matchKey: "Section 128A amnesty",
    text: "Section 128A Amnesty Scheme (Rule 164 via Notification 20/2024 & 21/2024; Circulars 238/32/2024 & 248/05/2025): Waives 100% of interest and penalty on non-fraud Section 73 demands for FY 2017-18, 2018-19, and 2019-20 when full principal tax is paid by the statutory deadline. Use FORM GST SPL-01 (pending notices) or SPL-02 (passed orders).",
    labels: ["source=CBIC_Circ_238_2024", "fy=2017-18..2019-20", "rule=sec_128a", "status=promoted"]
  },
  {
    scope: "pma/gst-law",
    matchKey: "Rule 36(4) caps",
    text: "Rule 36(4) Point-in-Time Provisional ITC Caps: Oct 9–Dec 31 2019 = 20% extra over GSTR-2A; Jan 1–Dec 31 2020 = 10% extra; Jan 1–Dec 31 2021 = 5% extra; Jan 1 2022 onward = 0% extra (strict GSTR-2B match under Sec 16(2)(aa)). Never apply 2022+ strict matching to 2019–2021 audits.",
    labels: ["source=CGST_Rule_36_4", "fy=2019-20..2021-22", "time_saved=2h_audit", "status=promoted"]
  },
  {
    scope: "pma/gst-law",
    matchKey: "Rule 88D DRC-01C",
    text: "Rule 88D Automated Mismatch (FORM GST DRC-01C): Triggered automatically when GSTR-3B ITC exceeds GSTR-2B beyond threshold. Client gets only 7 days to either pay excess ITC + interest via DRC-03 or file Part B structural explanation (e.g., IGST on imports or past-period eligible credit).",
    labels: ["source=CGST_Rule_88D", "rule=drc_01c", "status=promoted"]
  },
  {
    scope: "pma/gst-law",
    matchKey: "Invoice Management System IMS",
    text: "Invoice Management System (IMS, live Oct 2024 onward): Recipient must Accept, Reject, or keep Pending supplier invoices/credit notes on portal before GSTR-2B freezes on the 14th. No action = deemed accepted. IMS does not override Section 16/17(5) eligibility—blocked credits deemed accepted in IMS must still be reversed in GSTR-3B Table 4(B).",
    labels: ["source=GSTN_IMS_Advisory", "effective_from=2024-10-01", "status=promoted"]
  },
  {
    scope: "pma/gst-law",
    matchKey: "Rule 42 FD interest",
    text: "Rule 42 Common ITC Reversal Trap: Exempt incomes (even small bank FD interest or exempt supplies) can trigger proportionate reversal across common overhead ITC (rent, audit fees, software). Check client's interest/non-operating schedule carefully to ensure exempt interest exclusion rules are applied correctly instead of over-reversing working capital.",
    labels: ["source=CGST_Rule_42", "rule=rule_42", "status=promoted"]
  },

  // 3. Sample Clients — Experiential Intelligence & Past Positions
  {
    scope: "pma/clients/sahyadri-auto",
    matchKey: "Ramesh Kulkarni freight",
    text: "Sahyadri Auto (Accounts Team Quirk): Their default Tally export (Sheet 2 Purchase Register) drops GTA freight bills under RCM. Do not email the generic accounts@ mailbox (adds 4-day delay)—message Ramesh Kulkarni directly by the 5th for Freight_RCM_Log.xlsx. Also verify tooling moulds sent to Pune job-workers.",
    labels: ["client=sahyadri-auto", "category=ei_client_quirk", "time_saved=3h_onboarding", "status=promoted"]
  },
  {
    scope: "pma/clients/sahyadri-auto/fy-2019-20",
    matchKey: "FY 2019-20 Oct 2021 GSTR-3B",
    text: "Sahyadri Auto FY 2019-20 Notice Position: Received Sec 73 SCN for ₹14.2L ITC disallowed under Sec 16(4) because Sept 2020 GSTR-3B was filed on 12 Oct 2021. Protected completely by retrospective Section 16(5) + Circular 237/31/2024-GST (filed before 30 Nov 2021 cutoff). Do not admit liability; cite Circular 237 and watch that officer does not switch grounds to GSTR-2A mismatch.",
    labels: ["client=sahyadri-auto", "fy=2019-20", "rule=sec_16_5", "time_saved=4.5h_research", "status=promoted"]
  },
  {
    scope: "pma/clients/sahyadri-auto/fy-2021-22",
    matchKey: "factory canteen blocked 17(5)",
    text: "Sahyadri Auto FY 2021-22 Past Submission (Approved by CA Sneha Kulkarni): During FY 2021-22 audit, Sahyadri had <250 workers and was NOT mandated under Factories Act 1948 to run a canteen; firm formally submitted to the department that all canteen catering ITC was reversed under Section 17(5)(b). Check headcount before claiming canteen ITC in later years so filings never contradict FY 2021-22 stance.",
    labels: ["client=sahyadri-auto", "fy=2021-22", "rule=sec_17_5_b", "category=past_submission", "status=promoted"]
  },
  {
    scope: "pma/clients/deccan-cloud",
    matchKey: "LUT export intermediary",
    text: "Deccan Cloud SaaS (Advisory & Quirk): Exports US SaaS subscriptions under yearly LUT (0% IGST) and files Rule 89(4) accumulated ITC refunds on AWS/office costs. Always collect signed Master Services Agreement + FIRC/BRC bank proofs monthly. CFO Sneha Patil prefers a 5-line WhatsApp summary before challan approval; watch out for DGGI 'intermediary' characterization.",
    labels: ["client=deccan-cloud", "category=ei_client_quirk", "rule=rule_89_4", "time_saved=2.5h_refund", "status=promoted"]
  },
  {
    scope: "pma/clients/deccan-cloud/fy-2022-23",
    matchKey: "deficiency memo FIRC",
    text: "Deccan Cloud FY 2022-23 Refund Lesson: Officer issued RFD-03 deficiency memo because Stripe payout batch IDs didn't match invoice numbers 1-to-1 in FIRC annexures. Always attach the Stripe-to-Invoice mapping Excel sheet as Annexure C inside every Rule 89(4) refund bundle.",
    labels: ["client=deccan-cloud", "fy=2022-23", "category=ei_officer_lesson", "time_saved=3h_rework", "status=promoted"]
  },
  {
    scope: "pma/clients/narmada-logistics",
    matchKey: "GTA 5% RCM vs 12% FCM",
    text: "Narmada Logistics (Aurangabad): Operates mixed owned fleet + attached unregistered truckers (ITOs). Unregistered GTA bills often hide under 'Vehicle Running & Fuel' ledger in Tally—trainees must scan every narration containing 'Lorry', 'Bhada', or 'Bilty' to catch 5% RCM liabilities before filing GSTR-3B.",
    labels: ["client=narmada-logistics", "category=ei_client_quirk", "rule=rcm_gta", "time_saved=3h_monthly", "status=promoted"]
  },
  {
    scope: "pma/clients/kaveri-pharma",
    matchKey: "expired medicines credit notes",
    text: "Kaveri Pharma (Pune): Sends expired stock destruction batches every quarter plus physician starter packs. Starter packs/free samples require mandatory Section 17(5)(h) ITC reversal working paper. Match Section 34 credit notes carefully before IMS 14th cutoff so stockist rejections don't spike tax liability unexpectedly.",
    labels: ["client=kaveri-pharma", "rule=sec_17_5_h", "time_saved=2h_monthly", "status=promoted"]
  },
  {
    scope: "pma/clients/vindhya-infra",
    matchKey: "shed repairs vs construction",
    text: "Vindhya Infra (Ahmednagar): Any cement/steel/fabrication invoice over ₹1L under 'Plant Maintenance' must have site-engineer certificate confirming repair of existing floor/roof (eligible) vs new warehouse construction (blocked u/s 17(5)(c)/(d)). Also earns ₹18L/yr FD interest—verify Rule 42 annexure monthly.",
    labels: ["client=vindhya-infra", "rule=sec_17_5_cd", "time_saved=4h_audit", "status=promoted"]
  },
  {
    scope: "pma/clients/godavari-agro",
    matchKey: "exempt raw vs taxed packaged",
    text: "Godavari Agro Exports: Sells 0% exempt unbranded grains alongside 5%/12% taxed packaged spices. Month-end Rule 42 common credit ratio changes every month—never reuse last month's % formula.",
    labels: ["client=godavari-agro", "rule=rule_42", "status=promoted"]
  },
  {
    scope: "pma/clients/indrayani-textiles",
    matchKey: "inverted duty refund",
    text: "Indrayani Textile Mills: Yarn/chemical inputs at 12%/18% vs finished cotton fabric at 5% creates inverted duty refund claims under Sec 54(3). Ensure input services (job-work/rent) are excluded from the Rule 89(5) Net ITC formula—only inputs count!",
    labels: ["client=indrayani-textiles", "rule=rule_89_5", "time_saved=2.5h_refund", "status=promoted"]
  },
  {
    scope: "pma/clients/bhima-precision",
    matchKey: "180-day vendor ageing",
    text: "Bhima Precision Engineering: Runs 90–210 day vendor credit terms with foundry suppliers. Trainees must pull Tally Payable Ageing >180 days on the 15th of every month to flag mandatory Rule 37 ITC reversals (with 18% interest risk if missed).",
    labels: ["client=bhima-precision", "rule=rule_37", "time_saved=2h_monthly", "status=promoted"]
  }
]

async function seed(): Promise<void> {
  const db = await connectAdminDb()
  const adminMemory = createMemoryClient()
  const me = await whoAmI(adminMemory)
  console.log(`Principal: ${me.displayName} | Role: ADMIN_KEY connected!`)

  console.log("\n1. Registering PMA Agent Memory scopes...")
  const existingScopes = (await adminMemory.scopes.listAll()).map((s) => s.path.replace(/\/+$/, ""))
  for (const s of SCOPE_TREE) {
    if (!existingScopes.includes(s.path)) {
      await adminMemory.scopes.register({ path: s.path })
      console.log(`  + Registered memory scope: ${s.path}`)
    } else {
      console.log(`  ✓ Memory scope active: ${s.path}`)
    }
  }

  console.log("\n2. Cleaning old demo records and seeding PMA workspace (52 staff, 8 clients, queue & audit log)...")
  await db.query(`
    DELETE derivedFrom;
    DELETE promotionRequest;
    DELETE agent;
    DELETE parentOf;
    DELETE memberOf;
    DELETE scope;
    DELETE workspace;
    DELETE user;
  `)

  // Create users + workspace + scopes in parameterized/structured SurrealQL batches
  for (const member of STAFF_ROSTER) {
    await db.query(
      `
      UPSERT type::record("user", $id) SET
        username = $id,
        email = $email,
        passwordHash = crypto::argon2::generate('pmaDemo123!'),
        updatedAt = time::now();
      `,
      { id: member.id, email: member.email }
    )
  }

  await db.query(`
    UPSERT workspace:pma SET
      name = 'CA Pritam Mahure & Associates (Simulation)',
      owner = user:pritam_mahure;
  `)

  for (const s of SCOPE_TREE) {
    await db.query(
      `
      UPSERT type::record("scope", $id) SET
        name = $name,
        path = $path,
        workspace = workspace:pma;
      `,
      { id: s.id, name: s.name, path: s.path }
    )
  }

  for (const s of SCOPE_TREE) {
    if (!s.parentId) continue
    await db.query(
      `RELATE $parent->parentOf->$child;`,
      { parent: new RecordId("scope", s.parentId), child: new RecordId("scope", s.id) }
    )
  }

  for (const member of STAFF_ROSTER) {
    await db.query(
      `
      RELATE $user->memberOf->workspace:pma SET
        role = $role,
        rootScope = $rootScope;
      `,
      {
        user: new RecordId("user", member.id),
        role: member.role,
        rootScope: new RecordId("scope", member.rootScopeId)
      }
    )
  }

  await db.query(`
    UPSERT agent:gst_intake_bot SET
      name = 'CBIC Circular Intake Helper',
      workspace = workspace:pma,
      owner = user:pritam_mahure,
      scope = scope:pma_gst_law;
  `)

  // Pending Review Queue (5 realistic items — including 2 simultaneous contradictory notes + 1 outdated-rule alert)
  await db.query(`
    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_pune,
      toScope: scope:client_sahyadri_23_24,
      originalDraft: 'Pune Trainee (Aarav) note: Claim 100% ITC on Sahyadri FY 2023-24 factory canteen catering invoices (₹3.4L GST) citing mandatory canteen under Factories Act.',
      reviewedFact: 'CONFLICT CHECK NEEDED — Claim full ITC on Sahyadri Auto FY 2023-24 factory canteen invoices under Section 17(5)(b) proviso (verify if headcount crossed 250 workers; conflicts with FY 2021-22 approved stance).',
      author: user:aarav_deshpande,
      workspace: workspace:pma,
      status: 'pending',
      idempotencyKey: 'pma-pending-conflict-canteen-pune-001'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_aurangabad,
      toScope: scope:client_sahyadri_23_24,
      originalDraft: 'Aurangabad Exec (Shubham) simultaneous note: Reverse 100% of Sahyadri FY 2023-24 canteen catering ITC u/s 17(5)(b) following FY 2021-22 position (<250 staff on roll).',
      reviewedFact: 'Reverse entire Sahyadri Auto FY 2023-24 canteen catering ITC (₹3.4L) as blocked under Section 17(5)(b) — HR confirmed Pune plant roll stayed at 218 employees.',
      author: user:shubham_jadhav,
      workspace: workspace:pma,
      status: 'pending',
      idempotencyKey: 'pma-pending-conflict-canteen-abd-002'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_pune,
      toScope: scope:client_sahyadri_19_20,
      originalDraft: 'Article draft for Sahyadri FY 2019-20 SCN reply: Admit liability under Section 16(4) because GSTR-3B was filed in Oct 2021 and apply for Section 128A interest waiver.',
      reviewedFact: 'OUTDATED RULE WARNING — Do NOT concede under Section 16(4). Apply retrospective Section 16(5) + CBIC Circular 237/31/2024-GST (filed prior to Nov 30, 2021 cutoff) to demand full drop of tax + interest + penalty.',
      author: user:aditi_phadke,
      workspace: workspace:pma,
      status: 'pending',
      idempotencyKey: 'pma-pending-sec16-5-correction-003'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_aurangabad,
      toScope: scope:client_narmada_24_25,
      originalDraft: 'Narmada Logistics vendor Bhairav Roadways changed invoicing format in Nov 2024 to charge 12% FCM instead of 5% RCM.',
      reviewedFact: 'Narmada Logistics (FY 2024-25 onward): Bhairav Roadways switched to 12% Forward Charge (FCM) — verify tax invoice declaration before paying 5% RCM so GST is not paid twice.',
      author: user:vivek_solanke,
      workspace: workspace:pma,
      status: 'pending',
      idempotencyKey: 'pma-pending-narmada-rcm-004'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_gst_law,
      toScope: scope:pma,
      originalDraft: 'CBIC issued Notification 08/2026-Central Tax (effective Dec 1, 2026) updating Rule 20 GST registration cancellation via REG-38.',
      reviewedFact: 'Client Alert SOP (effective Dec 1, 2026): Before filing REG-16 cancellation for dormant GSTINs, clear all pending returns (incl. CMP-08) and dues so portal auto-cancels electronically via REG-38 instead of routing to officer scrutiny.',
      author: agent:gst_intake_bot,
      workspace: workspace:pma,
      status: 'pending',
      idempotencyKey: 'pma-pending-notif-08-2026-005'
    };

    -- Audit Log sample history (2 Approved, 1 Rejected)
    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_pune,
      toScope: scope:client_deccan_22_23,
      originalDraft: 'Deccan Cloud refund deficiency memo happened due to Stripe batch payout vs invoice mismatch.',
      reviewedFact: 'Deccan Cloud Rule 89(4) Refunds: Always attach Stripe-to-Invoice reconciliation Excel as Annexure C alongside FIRC/BRC proofs.',
      author: user:rutuja_sawant,
      workspace: workspace:pma,
      status: 'approved',
      reviewedBy: user:manasi_apte,
      reviewedAt: time::now(),
      idempotencyKey: 'pma-audit-approved-deccan-001'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_ahmednagar,
      toScope: scope:client_vindhya,
      originalDraft: 'Site engineer confirmation needed for Vindhya shed repairs > ₹1L.',
      reviewedFact: 'Vindhya Infra QC Rule: Any invoice >₹1L under Plant Maintenance requires signed site-engineer note proving repair vs new construction (Sec 17(5)(c)/(d)).',
      author: user:nikita_shelke,
      workspace: workspace:pma,
      status: 'approved',
      reviewedBy: user:tanmay_kulkarni,
      reviewedAt: time::now(),
      idempotencyKey: 'pma-audit-approved-vindhya-002'
    };

    CREATE promotionRequest CONTENT {
      fromScope: scope:pma_pune,
      toScope: scope:pma,
      originalDraft: 'Use client FD interest gross figure directly in Rule 42 exempt turnover every month.',
      reviewedFact: 'Include 100% of bank FD interest in Rule 42 exempt turnover numerator across all clients.',
      author: user:omkar_chavan,
      workspace: workspace:pma,
      status: 'rejected',
      reviewedBy: user:pritam_mahure,
      reviewedAt: time::now(),
      rejectionReason: 'Incorrect generalization: check Notification 11/2017 / Rule 42 Explanation exclusions for interest income before reversing working capital ITC.',
      idempotencyKey: 'pma-audit-rejected-rule42-003'
    };
  `)
  console.log(`  ✓ Seeded PMA workspace, ${STAFF_ROSTER.length} staff members across 3 offices, ${SCOPE_TREE.length} scopes, 5 pending items, and audit history.`)

  console.log("\n3. Seeding curated GST laws, firm SOPs, and 8 clients' Experiential Intelligence into Agent Memory...")
  await adminMemory.forget("Dry-run", { purge: true }).catch(() => {})
  const [existingAttrs, existingRels] = await Promise.all([
    adminMemory.facts.allAttributes({ limit: 300 }),
    adminMemory.facts.allRelations({ limit: 300 })
  ])

  for (const item of SEED_MEMORIES) {
    const inAttrs = existingAttrs.some((a) => {
      const attrScope = (a.scope?.[0]?.[0] ?? "").replace(/\/+$/, "")
      const text = `${a.summary ?? ""} ${a.value ?? ""}`.toLowerCase()
      return attrScope === item.scope && text.includes(item.matchKey.toLowerCase())
    })
    const inRels = existingRels.some((r) => {
      const relScope = (r.scope?.[0]?.[0] ?? "").replace(/\/+$/, "")
      return relScope === item.scope && (r.summary ?? "").toLowerCase().includes(item.matchKey.toLowerCase())
    })
    if (inAttrs || inRels) {
      console.log(`  ✓ Already present [${item.scope}]: ${item.matchKey}`)
      continue
    }

    await adminMemory.remember(item.text, {
      scopes: item.scope,
      labels: item.labels
    })
    console.log(`  + Remembered [${item.scope}]: ${item.matchKey}`)
  }

  console.log("\nCA Firm simulation seed complete.")
  await db.close()
}

seed().catch((err) => {
  console.error("Seed failed:", err)
  process.exit(1)
})
