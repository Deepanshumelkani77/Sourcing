// Admin review of products suppliers add on the website portal.
//
// Verify  → publish as a new website catalogue Product, or link to an existing one.
//           SupplierProduct.product then points at the catalogue Product, which
//           shows on the website's product pages while its status is "active".
// Reject  → the supplier sees the reason, edits the product and it returns to review.

const mongoose = require("mongoose");
const Product = require("../models/Product");
const Supplier = require("../models/Supplier");
const SupplierProduct = require("../models/SupplierProduct");
const { HttpError, handle, escapeRegex, logAudit } = require("../utils/supplierHelpers");
const { hasPermission } = require("../middleware/permissionMiddleware");

const USER_FIELDS = "firstName lastName email";
const LISTING_FIELDS = "productName slug category mainCategory status images";

const loadPortalProduct = async (req) => {
  const { id, recordId } = req.params;
  if (!mongoose.isValidObjectId(id) || !mongoose.isValidObjectId(recordId)) throw new HttpError(404, "Product not found");
  const supplier = await Supplier.findById(id);
  if (!supplier) throw new HttpError(404, "Supplier not found");
  if (supplier.isArchived) throw new HttpError(400, "This supplier is archived. Restore it first.");
  const doc = await SupplierProduct.findOne({ _id: recordId, supplier: supplier._id });
  if (!doc) throw new HttpError(404, "Product not found");
  if (doc.source !== "supplier_portal") throw new HttpError(400, "Only products added by suppliers on the website need verification");
  return { supplier, doc };
};

const slugify = (s) =>
  String(s || "")
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80) || "product";

const uniqueSlug = async (wanted) => {
  const base = slugify(wanted);
  let slug = base;
  for (let i = 2; await Product.exists({ slug }); i += 1) slug = `${base}-${i}`;
  return slug;
};

// "Power: 2 kW" lines become label/value pairs; other lines are kept as general specifications
const parseSpecifications = (text) =>
  String(text || "")
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([^:：]{1,60})[:：]\s*(.+)$/);
      return m ? { label: m[1].trim(), value: m[2].trim() } : { label: "Specification", value: line };
    })
    .slice(0, 40);

const cleanList = (v, max = 30) =>
  (Array.isArray(v) ? v : String(v || "").split("\n"))
    .map((x) => String(x || "").trim())
    .filter(Boolean)
    .slice(0, max);

/* ------------------------------------------------------------------ */
/* Queue & lookups                                                     */
/* ------------------------------------------------------------------ */

// Supplier products awaiting verification, across all suppliers
exports.listReviewQueue = handle(async (req, res) => {
  const status = ["pending", "verified", "rejected"].includes(req.query.status) ? req.query.status : "pending";
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 25, 100);
  const filter = { source: "supplier_portal", "verification.status": status };
  if (req.query.search && String(req.query.search).trim()) {
    filter.productName = { $regex: escapeRegex(String(req.query.search).trim()), $options: "i" };
  }
  const activeSuppliers = await Supplier.distinct("_id", { isArchived: false });
  filter.supplier = { $in: activeSuppliers };
  const [items, total] = await Promise.all([
    SupplierProduct.find(filter)
      .populate("supplier", "supplierCode companyName status country city")
      .populate("product", LISTING_FIELDS)
      .populate("verification.reviewedBy", USER_FIELDS)
      .sort(status === "pending" ? { "verification.submittedAt": 1 } : { "verification.reviewedAt": -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    SupplierProduct.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) } });
});

// Existing catalogue taxonomy, for the publish form
exports.catalogueCategories = handle(async (req, res) => {
  const rows = await Product.aggregate([
    { $group: { _id: { main: "$mainCategory", category: "$category", sub: "$subCategory" } } },
  ]);
  const mainCategories = [...new Set(rows.map((r) => r._id.main).filter(Boolean))].sort();
  const categories = [...new Set(rows.map((r) => r._id.category).filter(Boolean))].sort();
  const subCategories = [...new Set(rows.map((r) => r._id.sub).filter(Boolean))].sort();
  const categoryMain = {};
  rows.forEach((r) => {
    if (r._id.category && r._id.main && !categoryMain[r._id.category]) categoryMain[r._id.category] = r._id.main;
  });
  res.json({ success: true, data: { mainCategories, categories, subCategories, categoryMain } });
});

/* ------------------------------------------------------------------ */
/* Verify                                                              */
/* ------------------------------------------------------------------ */

/**
 * body.mode = "create": publish a new catalogue product from body.listing
 * body.mode = "link":   link to existing catalogue product body.productId
 * body.mode = "approve": product already linked; approve the supplier's latest changes
 *                        (body.syncListing copies their images/specs to the listing)
 */
exports.verifyProduct = handle(async (req, res) => {
  const { supplier, doc } = await loadPortalProduct(req);
  const mode = String(req.body.mode || "");
  const reviewer = req.user;
  let product = null;
  let summary = "";

  if (mode === "create") {
    if (!hasPermission(reviewer, "products:create")) throw new HttpError(403, "You need permission to create catalogue products to publish this product");
    if (doc.product && (await Product.exists({ _id: doc.product }))) {
      throw new HttpError(400, "This product is already on the website catalogue. Approve the changes instead.");
    }
    const l = req.body.listing || {};
    const productName = String(l.productName || doc.productName).trim();
    const category = String(l.category || doc.category || "").trim();
    if (!productName) throw new HttpError(400, "Product name is required");
    if (!category) throw new HttpError(400, "Please choose a catalogue category");
    const status = ["active", "draft"].includes(l.status) ? l.status : "active";

    const slugWanted = String(l.slug || "").trim();
    let slug;
    if (slugWanted) {
      slug = slugify(slugWanted);
      if (await Product.exists({ slug })) throw new HttpError(409, `The URL "${slug}" is already used by another product`);
    } else {
      slug = await uniqueSlug(productName);
    }

    const specifications = Array.isArray(l.specifications)
      ? l.specifications
          .map((s) => ({ label: String(s?.label || "").trim(), value: String(s?.value || "").trim() }))
          .filter((s) => s.label && s.value)
          .slice(0, 40)
      : parseSpecifications(doc.specifications);
    const supplierImages = (doc.images || []).map((i) => i.url);
    const images = Array.isArray(l.images) ? l.images.filter((u) => /^https?:\/\//.test(String(u))) : supplierImages;
    const moq = doc.moq !== null && doc.moq !== undefined ? `${doc.moq} ${doc.moqUnit || ""}`.trim() : "";

    product = await Product.create({
      productName,
      slug,
      category,
      mainCategory: String(l.mainCategory || "").trim(),
      subCategory: String(l.subCategory || "").trim(),
      shortDescription: String(l.shortDescription || "").trim(),
      description: String(l.description || "").trim(),
      images,
      features: cleanList(l.features),
      specifications,
      applications: cleanList(l.applications),
      customization: { available: !!doc.customization, details: String(l.customizationDetails || "").trim() },
      sourcing: {
        country: String(l.sourcingCountry || supplier.country || "China").trim(),
        destination: String(l.sourcingDestination || "India").trim(),
        moq: String(l.moq ?? moq).trim(),
      },
      landingPage: { heroTitle: productName, heroSubtitle: String(l.shortDescription || "").trim(), keyBenefits: cleanList(l.features, 8) },
      seo: { metaTitle: productName, metaDescription: String(l.shortDescription || "").trim().slice(0, 160), keywords: [] },
      status,
      origin: "supplier_portal",
      sourceSupplier: supplier._id,
      sourceSupplierProduct: doc._id,
    });
    doc.verification.publishMode = "created";
    summary = `Verified supplier product "${doc.productName}" and ${status === "active" ? "published it" : "saved it as a draft"} on the website catalogue (${slug})`;
  } else if (mode === "link") {
    if (!mongoose.isValidObjectId(req.body.productId)) throw new HttpError(400, "Choose the catalogue product to link to");
    product = await Product.findById(req.body.productId);
    if (!product) throw new HttpError(404, "Catalogue product not found");
    const clash = await SupplierProduct.findOne({ _id: { $ne: doc._id }, supplier: supplier._id, product: product._id });
    if (clash) throw new HttpError(409, `This supplier already has "${clash.productName}" linked to that catalogue product`);
    doc.verification.publishMode = "linked";
    summary = `Verified supplier product "${doc.productName}" and linked it to catalogue product "${product.productName}"`;
  } else if (mode === "approve") {
    if (!doc.product) throw new HttpError(400, "This product isn't on the catalogue yet. Publish or link it.");
    product = await Product.findById(doc.product);
    if (!product) throw new HttpError(400, "The linked catalogue product no longer exists. Publish or link it again.");
    if (req.body.syncListing) {
      if (!hasPermission(reviewer, "products:edit")) throw new HttpError(403, "You need permission to edit catalogue products to update the listing");
      const images = (doc.images || []).map((i) => i.url);
      if (images.length) product.images = [...new Set([...images, ...(product.images || [])])];
      const specs = parseSpecifications(doc.specifications);
      if (specs.length) product.specifications = specs;
      product.customization = { available: !!doc.customization, details: product.customization?.details || "" };
      if (doc.moq !== null && doc.moq !== undefined) product.sourcing = { ...(product.sourcing?.toObject?.() || {}), moq: `${doc.moq} ${doc.moqUnit || ""}`.trim() };
      await product.save();
    }
    summary = `Approved changes to supplier product "${doc.productName}"${req.body.syncListing ? " and updated the website listing" : ""}`;
  } else {
    throw new HttpError(400, "Choose how to verify this product");
  }

  doc.product = product._id;
  doc.verification.status = "verified";
  doc.verification.notes = "";
  doc.verification.reviewedBy = reviewer._id;
  doc.verification.reviewedAt = new Date();
  try {
    await doc.save();
  } catch (error) {
    if (mode === "create") await Product.deleteOne({ _id: product._id }).catch(() => {});
    throw error;
  }

  await logAudit(req, {
    supplier: supplier._id,
    action: "product_verified",
    entityType: "product",
    entityId: doc._id,
    summary,
  });

  await doc.populate([{ path: "product", select: LISTING_FIELDS }, { path: "verification.reviewedBy", select: USER_FIELDS }]);
  res.json({
    success: true,
    message: mode === "create" ? (product.status === "active" ? "Product verified and published on the website" : "Product verified and saved as a catalogue draft") : "Product verified",
    data: doc,
  });
});

/* ------------------------------------------------------------------ */
/* Reject / unpublish                                                  */
/* ------------------------------------------------------------------ */

exports.rejectProduct = handle(async (req, res) => {
  const { supplier, doc } = await loadPortalProduct(req);
  const reason = String(req.body.reason || "").trim();
  if (!reason) throw new HttpError(400, "Please give the supplier a reason");
  const wasVerified = doc.verification.status === "verified";

  // A listing that this review created is taken off the website; a listing it was only linked to stays
  let unpublished = null;
  if (doc.product && doc.verification.publishMode === "created" && req.body.unpublish !== false) {
    const product = await Product.findOne({ _id: doc.product, sourceSupplierProduct: doc._id }).select("+sourceSupplierProduct");
    if (product && product.status === "active") {
      if (!hasPermission(req.user, "products:edit")) throw new HttpError(403, "You need permission to edit catalogue products to unpublish this listing");
      product.status = "inactive";
      await product.save();
      unpublished = product.slug;
    }
  }

  doc.verification.status = "rejected";
  doc.verification.notes = reason;
  doc.verification.reviewedBy = req.user._id;
  doc.verification.reviewedAt = new Date();
  await doc.save();

  await logAudit(req, {
    supplier: supplier._id,
    action: "product_rejected",
    entityType: "product",
    entityId: doc._id,
    summary: `${wasVerified ? "Withdrew verification of" : "Rejected"} supplier product "${doc.productName}": ${reason}${unpublished ? ` (website listing ${unpublished} set to inactive)` : ""}`,
  });

  await doc.populate([{ path: "product", select: LISTING_FIELDS }, { path: "verification.reviewedBy", select: USER_FIELDS }]);
  res.json({ success: true, message: unpublished ? "Product rejected and removed from the website" : "Product rejected. The supplier can see your reason.", data: doc });
});

exports.parseSpecifications = parseSpecifications;
