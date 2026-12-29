// Profile completeness for supplier records. Shared by the website supplier
// portal (to guide the supplier) and the admin panel (to show how much
// information a self-registered supplier has provided).

const filled = (v) => {
  if (Array.isArray(v)) return v.some((x) => String(x || "").trim());
  if (typeof v === "number") return !Number.isNaN(v);
  return v !== undefined && v !== null && String(v).trim() !== "";
};

// `required` sections must be complete before a supplier can submit for review.
const SECTIONS = [
  {
    key: "company",
    label: "Company information",
    required: true,
    checks: (s) => [
      ["Company name", s.companyName],
      ["Company name (Chinese)", s.companyNameChinese],
      ["Unified Social Credit Code", s.business?.unifiedSocialCreditCode],
      ["Company registration number", s.business?.registrationNumber],
      ["Business type", s.supplierType],
      ["Country", s.country],
      ["City", s.city],
      ["Company registered address", s.address],
    ],
  },
  {
    key: "contact",
    label: "Contact / authorized person",
    required: true,
    checks: (s) => {
      const c = (s.contacts || []).find((x) => x.isPrimary) || (s.contacts || [])[0] || {};
      return [
        ["Contact name", c.name],
        ["Contact phone", c.phone],
        ["Contact email", c.email],
      ];
    },
  },
  {
    key: "business",
    label: "Registration & export details",
    required: false,
    checks: (s) => {
      const b = s.business || {};
      return [
        ["Facility type", b.facilityType],
        ["Years of export experience", b.exportExperienceYears],
      ];
    },
  },
  {
    key: "capabilities",
    label: "Capabilities",
    required: true,
    checks: (s) => {
      const c = s.capabilities || {};
      return [
        ["Product categories", c.categories],
        ["Main products", c.mainProducts],
      ];
    },
  },
  {
    key: "commercial",
    label: "Agreement terms",
    required: false,
    checks: (s) => {
      const c = s.commercial || {};
      return [
        ["Payment terms", c.paymentTerms],
        ["Lead time", c.leadTimeDays],
        ["Incoterms", c.incoterms],
      ];
    },
  },
  {
    key: "products",
    label: "Product catalogue",
    required: false,
    checks: (s, extra) => [["At least one product listed", extra.productCount > 0 ? 1 : ""]],
  },
  {
    key: "documents",
    label: "Business licence",
    required: false,
    checks: (s, extra) => [["Business licence uploaded", extra.licenceCount > 0 ? 1 : ""]],
  },
];

/**
 * @param {object} supplier  plain supplier object or mongoose document
 * @param {{productCount?: number, licenceCount?: number}} extra
 */
const computeProfileCompletion = (supplier, extra = {}) => {
  const counts = { productCount: extra.productCount || 0, licenceCount: extra.licenceCount || 0 };
  let done = 0;
  let total = 0;

  const sections = SECTIONS.map((section) => {
    const items = section.checks(supplier || {}, counts).map(([label, value]) => ({ label, done: filled(value) }));
    const sectionDone = items.filter((i) => i.done).length;
    done += sectionDone;
    total += items.length;
    return {
      key: section.key,
      label: section.label,
      required: section.required,
      done: sectionDone,
      total: items.length,
      complete: sectionDone === items.length,
      missing: items.filter((i) => !i.done).map((i) => i.label),
    };
  });

  const percent = total ? Math.round((done / total) * 100) : 0;
  const readyForReview = sections.filter((s) => s.required).every((s) => s.complete);
  return { percent, sections, readyForReview };
};

module.exports = { computeProfileCompletion };
