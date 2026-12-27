// Field rules for supplier products, shared by the supplier portal, the admin panel
// (supplier → Products tab), bulk upload and product verification.
//
// The listing fields mirror the catalogue Product schema so a verified supplier
// product maps 1:1 onto a website product.

const Product = require("../models/Product");
const ProductTranslation = require("../models/ProductTranslation");
const { HttpError } = require("./supplierHelpers");
const { parseSpecifications } = require("./productSpecs");

const INCOTERMS = ["EXW", "FCA", "FOB", "CFR", "CIF", "CPT", "CIP", "DAP", "DPU", "DDP"];
const BIS_STATUSES = ["", "applicable", "not_applicable"];

// Fields every supplier product must have (same rule in both forms, the API and CSV upload)
const REQUIRED_FIELDS = [
  ["productName", "Product name"],
  ["category", "Category"],
  ["subCategory", "Sub category"],
  ["shortDescription", "Short description"],
  ["moq", "MOQ"],
  ["moqUnit", "MOQ unit"],
  ["monthlyCapacity", "Monthly capacity"],
  ["leadTimeDays", "Lead time"],
];

const TEXT_LIMITS = {
  productName: 200,
  category: 120,
  subCategory: 120,
  shortDescription: 500,
  description: 5000,
  specifications: 5000,
  customizationDetails: 500,
  countryOfOrigin: 80,
  modelNumber: 120,
  brandName: 120,
  hsCode: 20,
  moqUnit: 30,
  monthlyCapacity: 120,
  currency: 10,
  portOfLoading: 120,
  packagingDetails: 1000,
  warranty: 300,
  notes: 2000,
};
const NUMBER_FIELDS = { moq: "MOQ", leadTimeDays: "Lead time", indicativePrice: "Indicative price", sampleCost: "Sample cost" };
const BOOLEAN_FIELDS = ["customization", "isFeatured", "isPreferred", "sampleAvailable", "bisServiceRequested"];
const LIST_FIELDS = ["features", "applications", "packageContents"];

// Every field a supplier can fill in on the portal
const SUPPLIER_EDITABLE_FIELDS = [
  ...Object.keys(TEXT_LIMITS),
  ...Object.keys(NUMBER_FIELDS),
  "customization", "isFeatured", "sampleAvailable", "bisServiceRequested", "incoterm",
  ...LIST_FIELDS, "specs", "bis", "translationZh",
];

// Changes to these send a verified supplier product back for review
const REVIEW_FIELDS = [
  "productName", "category", "subCategory", "shortDescription", "description",
  "features", "applications", "packageContents", "specs", "specifications",
  "moq", "moqUnit", "customization", "customizationDetails", "countryOfOrigin",
  "modelNumber", "brandName", "bis", "translationZh",
];

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const isTrue = (v) => v === true || v === "true" || v === 1 || v === "1";

const cleanList = (v, max = 30, len = 300) =>
  (Array.isArray(v) ? v : String(v || "").split(/\r?\n/))
    .map((x) => text(x, len))
    .filter(Boolean)
    .slice(0, max);

const cleanSpecs = (v) =>
  Array.isArray(v)
    ? v
        .map((s) => ({ label: text(s?.label, 80), value: text(s?.value, 500) }))
        .filter((s) => s.label && s.value)
        .slice(0, 40)
    : parseSpecifications(v);

const cleanBis = (v = {}) => {
  const status = BIS_STATUSES.includes(v.status) ? v.status : "";
  return {
    status,
    standard: status === "applicable" ? text(v.standard, 120) : "",
    licenseNumber: status === "applicable" ? text(v.licenseNumber, 80) : "",
    note: status ? text(v.note, 500) : "",
  };
};

const cleanTranslation = (v = {}) => ({
  productName: text(v.productName, 200),
  category: text(v.category, 120),
  subCategory: text(v.subCategory, 120),
  shortDescription: text(v.shortDescription, 500),
  description: text(v.description, 5000),
  features: cleanList(v.features),
  applications: cleanList(v.applications),
  packageContents: cleanList(v.packageContents),
  specs: cleanSpecs(v.specs || []),
  customizationDetails: text(v.customizationDetails, 500),
});

const cleanImages = (v) =>
  (Array.isArray(v) ? v : [])
    .map((i) => ({ url: text(i?.url, 1000), publicId: text(i?.publicId, 300) }))
    .filter((i) => /^https:\/\//.test(i.url) && i.publicId)
    .slice(0, 20);

/**
 * Cleans a request body into SupplierProduct fields. Only keys present in the body
 * (and allowed) are returned, so partial updates keep other fields as they are.
 */
const sanitizeSupplierProduct = (body = {}, allowed = SUPPLIER_EDITABLE_FIELDS) => {
  const data = {};
  const has = (k) => allowed.includes(k) && Object.prototype.hasOwnProperty.call(body, k);

  Object.entries(TEXT_LIMITS).forEach(([k, max]) => {
    if (has(k)) data[k] = text(body[k], max);
  });
  Object.entries(NUMBER_FIELDS).forEach(([k, label]) => {
    if (!has(k)) return;
    const raw = body[k];
    if (raw === "" || raw === null || raw === undefined) return (data[k] = null);
    const n = Number(raw);
    if (!Number.isFinite(n) || n < 0) throw new HttpError(400, `${label} must be a positive number`);
    data[k] = n;
  });
  BOOLEAN_FIELDS.forEach((k) => {
    if (has(k)) data[k] = isTrue(body[k]);
  });
  LIST_FIELDS.forEach((k) => {
    if (has(k)) data[k] = cleanList(body[k]);
  });
  if (has("incoterm")) {
    const t = text(body.incoterm, 10).toUpperCase();
    if (t && !INCOTERMS.includes(t)) throw new HttpError(400, "Choose a valid Incoterm");
    data.incoterm = t;
  }
  if (has("specs")) data.specs = cleanSpecs(body.specs);
  if (has("bis")) data.bis = cleanBis(body.bis || {});
  if (has("translationZh")) data.translationZh = cleanTranslation(body.translationZh || {});
  if (has("images")) data.images = cleanImages(body.images);
  if ("customizationDetails" in data && data.customization === false) data.customizationDetails = "";
  if ("sampleCost" in data && data.sampleAvailable === false) data.sampleCost = null;
  // No BIS service for products that do not need BIS
  if (data.bis?.status === "not_applicable") data.bisServiceRequested = false;
  return data;
};

// Labels of required fields that are empty on a (plain) supplier product
const missingRequired = (p = {}) =>
  REQUIRED_FIELDS.filter(([k]) => {
    const v = p[k];
    return v === null || v === undefined || (typeof v === "string" && !v.trim());
  }).map(([, label]) => label);

const assertRequired = (p) => {
  const missing = missingRequired(p);
  if (missing.length) throw new HttpError(400, `Please fill in: ${missing.join(", ")}`);
};

const productKey = (p) => `${String(p.productName || "").trim().toLowerCase()}|${String(p.modelNumber || "").trim().toLowerCase()}`;

/**
 * Checks bulk-upload rows with the same rules as the product form.
 * Each item is { line, body } (spreadsheet row number + product fields); older clients send
 * flat rows with list cells separated by "|". Returns { valid: [{ line, data }], errors: [{ line, message }] }.
 * Rows matching an existing product (same name and model) or an earlier row are rejected.
 */
const prepareBulkRows = (items, { allowed = SUPPLIER_EDITABLE_FIELDS, existing = [] } = {}) => {
  const seen = new Map(existing.map((p) => [productKey(p), 0]));
  const valid = [];
  const errors = [];
  items.forEach((item, i) => {
    const hasBody = item && typeof item === "object" && item.body && typeof item.body === "object";
    const line = hasBody && Number.isInteger(item.line) && item.line > 0 ? item.line : i + 2;
    const input = { ...(hasBody ? item.body : item) };
    LIST_FIELDS.forEach((k) => {
      if (typeof input[k] === "string") input[k] = input[k].split("|");
    });
    if (typeof input.specs === "string") input.specs = parseSpecifications(input.specs);
    let data;
    try {
      data = sanitizeSupplierProduct(input, allowed);
    } catch (error) {
      return errors.push({ line, message: error.message });
    }
    const missing = missingRequired(data);
    if (missing.length) return errors.push({ line, message: `Missing ${missing.join(", ")}` });
    if (data.moq !== null && data.moq !== undefined && data.moq <= 0) return errors.push({ line, message: "MOQ must be more than 0" });
    if (data.bis?.status === "applicable" && !data.bis.standard) return errors.push({ line, message: "Enter the BIS standard (IS number) when BIS is Applicable" });
    if (data.specifications && !(data.specs || []).length) data.specs = parseSpecifications(data.specifications);
    const key = productKey(data);
    if (seen.has(key)) {
      const first = seen.get(key);
      return errors.push({ line, message: first ? `Same product (name and model) as row ${first}` : "This product (same name and model) is already in the catalogue" });
    }
    seen.set(key, line);
    valid.push({ line, data });
  });
  return { valid, errors };
};

// Existing website catalogue taxonomy: categories, sub categories and category -> sub categories
const catalogueTaxonomy = async ({ activeOnly = false } = {}) => {
  const rows = await Product.aggregate([
    ...(activeOnly ? [{ $match: { status: "active" } }] : []),
    { $group: { _id: { category: "$category", sub: "$subCategory" } } },
  ]);
  const categories = [...new Set(rows.map((r) => r._id.category).filter(Boolean))].sort();
  const tree = {};
  rows.forEach(({ _id: { category, sub } }) => {
    if (!category) return;
    tree[category] = tree[category] || [];
    if (sub && !tree[category].includes(sub)) tree[category].push(sub);
  });
  Object.values(tree).forEach((subs) => subs.sort());
  const subCategories = [...new Set(rows.map((r) => r._id.sub).filter(Boolean))].sort();
  return { categories, subCategories, tree };
};

/**
 * Saves the Chinese ProductTranslation of a catalogue product from the admin ProductForm
 * payload (`translations: [{ language: "zh", ... }]`). Returns the translation or null.
 */
const saveZhTranslation = async (product, translations) => {
  const zh = (Array.isArray(translations) ? translations : []).find((t) => t && t.language === "zh");
  if (!zh || !text(zh.productName, 200)) return null;
  const doc = {
    product: product._id,
    language: "zh",
    productName: text(zh.productName, 200),
    shortDescription: text(zh.shortDescription, 500),
    description: text(zh.description, 5000),
    category: text(zh.category, 120) || product.category,
    subCategory: text(zh.subCategory, 120),
    features: cleanList(zh.features),
    specifications: cleanSpecs(zh.specifications || []),
    applications: cleanList(zh.applications),
    packageContents: cleanList(zh.packageContents),
    customization: { details: text(zh.customization?.details, 500) },
    sourcing: {
      country: text(zh.sourcing?.country, 80) || "中国",
      destination: text(zh.sourcing?.destination, 80) || "印度",
      moq: text(zh.sourcing?.moq, 120),
    },
    landingPage: {
      heroTitle: text(zh.landingPage?.heroTitle, 200),
      heroSubtitle: text(zh.landingPage?.heroSubtitle, 500),
      keyBenefits: cleanList(zh.landingPage?.keyBenefits, 12),
    },
    enquiry: { buttonText: text(zh.enquiry?.buttonText, 60) || "询价" },
    seo: {
      metaTitle: text(zh.seo?.metaTitle, 200),
      metaDescription: text(zh.seo?.metaDescription, 300),
      keywords: cleanList(zh.seo?.keywords, 20, 60),
    },
  };
  return ProductTranslation.findOneAndUpdate({ product: product._id, language: "zh" }, doc, {
    upsert: true,
    returnDocument: "after",
    runValidators: true,
    setDefaultsOnInsert: true,
  });
};

module.exports = {
  INCOTERMS,
  REQUIRED_FIELDS,
  SUPPLIER_EDITABLE_FIELDS,
  REVIEW_FIELDS,
  sanitizeSupplierProduct,
  missingRequired,
  assertRequired,
  cleanList,
  cleanSpecs,
  cleanBis,
  catalogueTaxonomy,
  prepareBulkRows,
  saveZhTranslation,
  parseSpecifications,
};
