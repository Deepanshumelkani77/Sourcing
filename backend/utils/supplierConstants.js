// Shared enums for the Supplier Management System.
// Keep in sync with admin/src/utils/supplierConstants.js

const SUPPLIER_TYPES = ["manufacturer", "trading_company", "wholesaler", "agent", "other"];

const SUPPLIER_STATUSES = ["new", "under_review", "verified", "rejected", "inactive"];

const LEAD_SOURCES = [
  "alibaba",
  "1688",
  "made_in_china",
  "global_sources",
  "canton_fair",
  "trade_show",
  "referral",
  "existing_network",
  "website",
  "cold_outreach",
  "other",
];

const FACILITY_TYPES = ["own_factory", "leased_factory", "office_only", "warehouse", "other", ""];

const ADDRESS_TYPES = ["registered_office", "factory", "warehouse", "showroom", "other"];

// Default verification checklist (section 7 of the proposal)
const DEFAULT_VERIFICATION_CHECKS = [
  { key: "company_identity", label: "Registered company identity and registration information confirmed" },
  { key: "details_match", label: "Business name and details match the documents supplied" },
  { key: "business_type", label: "Business type confirmed (manufacturer / trading company / agent / wholesaler)" },
  { key: "certificates", label: "Product certificates and test reports reviewed for scope and validity" },
  { key: "inspection", label: "Factory visit or third-party inspection findings recorded" },
  { key: "references_samples", label: "References, sample results and unresolved concerns recorded" },
];

const CHECK_STATUSES = ["pending", "passed", "failed", "not_applicable"];

const DOCUMENT_TYPES = [
  "business_licence",
  "product_certificate",
  "test_report",
  "factory_audit",
  "inspection_report",
  "iso_certificate",
  "export_licence",
  "agreement",
  "catalogue",
  "price_list",
  "other",
];

const DOCUMENT_REVIEW_STATUSES = ["pending", "approved", "rejected"];

const CURRENCIES = ["USD", "CNY", "INR", "EUR", "GBP", "AED", "HKD"];

const INCOTERMS = ["EXW", "FCA", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"];

const QUOTATION_STATUSES = ["received", "under_review", "shortlisted", "accepted", "rejected", "expired"];

const SAMPLE_STATUSES = ["requested", "in_transit", "received", "approved", "rejected", "cancelled"];

const INSPECTION_RESULTS = ["pending", "pass", "conditional", "fail"];

const ORDER_STATUSES = [
  "draft",
  "confirmed",
  "in_production",
  "quality_check",
  "ready_to_ship",
  "shipped",
  "delivered",
  "cancelled",
];

const ACTIVITY_TYPES = ["call", "email", "meeting", "wechat", "whatsapp", "visit", "note", "follow_up"];

const EVALUATION_MEASURES = ["quality", "pricing", "delivery", "communication", "documentation"];
// Reviewer recommendation recorded with each evaluation
const EVALUATION_RECOMMENDATIONS = ["preferred", "approved", "conditional", "not_recommended"];

module.exports = {
  SUPPLIER_TYPES,
  SUPPLIER_STATUSES,
  LEAD_SOURCES,
  FACILITY_TYPES,
  ADDRESS_TYPES,
  DEFAULT_VERIFICATION_CHECKS,
  CHECK_STATUSES,
  DOCUMENT_TYPES,
  DOCUMENT_REVIEW_STATUSES,
  CURRENCIES,
  INCOTERMS,
  QUOTATION_STATUSES,
  SAMPLE_STATUSES,
  INSPECTION_RESULTS,
  ORDER_STATUSES,
  ACTIVITY_TYPES,
  EVALUATION_MEASURES,
  EVALUATION_RECOMMENDATIONS,
};
