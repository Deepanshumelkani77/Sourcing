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
const { parseSpecifications, cleanList, cleanSpecs, cleanBis, catalogueTaxonomy, saveZhTranslation } = require("../utils/supplierProductFields");
const ProductTranslation = require("../models/ProductTranslation");
const { countPublished } = require("../utils/supplierPublishing");
const { resolveSubscription } = require("../utils/supplierPlans");

const USER_FIELDS = "firstName lastName email";
const LISTING_FIELDS = "productName slug category subCategory status images";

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

const text = (v, max = 5000) => String(v ?? "").trim().slice(0, max);
const moqText = (doc) => (doc.moq !== null && doc.moq !== undefined ? `${doc.moq} ${doc.moqUnit || ""}`.trim() : "");
const supplierSpecs = (doc) => ((doc.specs || []).length ? cleanSpecs(doc.specs) : parseSpecifications(doc.specifications));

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
  res.json({ success: true, data: await catalogueTaxonomy() });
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
    // `listing` is the admin ProductForm payload (every catalogue Product field), pre-filled
    // from the supplier's submission. Anything left out falls back to the supplier's data.
    const l = req.body.listing || {};
    const productName = text(l.productName || doc.productName, 200);
    const category = text(l.category || doc.category, 120);
    const subCategory = text(l.subCategory ?? doc.subCategory, 120);
    if (!productName) throw new HttpError(400, "Product name is required");
    if (!category) throw new HttpError(400, "Please choose a catalogue category");
    const status = ["active", "draft", "inactive"].includes(l.status) ? l.status : "active";
    // The supplier's plan limits how many of their products are live on the website
    if (status === "active") {
      const sub = resolveSubscription(supplier);
      if (!sub.setup.live) {
        throw new HttpError(
          400,
          `${supplier.companyName} hasn't paid the one-time platform setup fee (${sub.currency} ${sub.setup.due.toLocaleString("en-US")}), so their products can't be published yet. Save this listing as a draft, or record the setup fee in the supplier's Subscription tab.`
        );
      }
      const published = await countPublished(supplier._id);
      if (published >= sub.limits.products) {
        throw new HttpError(
          400,
          `${supplier.companyName}'s ${sub.planName} allows ${sub.limits.products} published product${sub.limits.products === 1 ? "" : "s"} and ${published} ${published === 1 ? "is" : "are"} already live. Ask the supplier to upgrade, unpublish another product, or save this listing as a draft.`
        );
      }
    }

    const slugWanted = text(l.slug, 120);
    let slug;
    if (slugWanted) {
      slug = slugify(slugWanted);
      if (await Product.exists({ slug })) throw new HttpError(409, `The URL "${slug}" is already used by another product`);
    } else {
      slug = await uniqueSlug(productName);
    }

    const has = (k) => Object.prototype.hasOwnProperty.call(l, k);
    const shortDescription = text(has("shortDescription") ? l.shortDescription : doc.shortDescription, 500);
    const features = cleanList(has("features") ? l.features : doc.features);
    const images = Array.isArray(l.images)
      ? l.images.map((u) => String(u || "").trim()).filter((u) => /^https?:\/\//.test(u)).slice(0, 20)
      : (doc.images || []).map((i) => i.url);

    product = await Product.create({
      productName,
      slug,
      category,
      subCategory,
      shortDescription,
      description: text(has("description") ? l.description : doc.description),
      images,
      features,
      specifications: Array.isArray(l.specifications) ? cleanSpecs(l.specifications) : supplierSpecs(doc),
      applications: cleanList(has("applications") ? l.applications : doc.applications),
      packageContents: cleanList(has("packageContents") ? l.packageContents : doc.packageContents),
      customization: {
        available: l.customization ? !!l.customization.available : !!doc.customization,
        details: text(l.customization ? l.customization.details : doc.customizationDetails, 500),
      },
      sourcing: {
        country: text(l.sourcing?.country || doc.countryOfOrigin || supplier.country || "China", 80),
        destination: text(l.sourcing?.destination || "India", 80),
        moq: text(l.sourcing && "moq" in l.sourcing ? l.sourcing.moq : moqText(doc), 120),
      },
      landingPage: {
        heroTitle: text(l.landingPage?.heroTitle || productName, 200),
        heroSubtitle: text(l.landingPage?.heroSubtitle ?? shortDescription, 500),
        keyBenefits: cleanList(l.landingPage?.keyBenefits ?? features.slice(0, 8), 12),
      },
      enquiry: {
        enabled: l.enquiry ? l.enquiry.enabled !== false : true,
        buttonText: text(l.enquiry?.buttonText || "Request a Product", 60),
      },
      bis: cleanBis(l.bis || doc.bis || {}),
      seo: {
        metaTitle: text(l.seo?.metaTitle || productName, 200),
        metaDescription: text(l.seo?.metaDescription || shortDescription.slice(0, 160), 300),
        keywords: cleanList(l.seo?.keywords || [], 20, 60),
      },
      status,
      origin: "supplier_portal",
      sourceSupplier: supplier._id,
      sourceSupplierProduct: doc._id,
    });
    try {
      await saveZhTranslation(product, l.translations);
    } catch (error) {
      await Product.deleteOne({ _id: product._id }).catch(() => {});
      throw error;
    }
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
      // Copies the supplier's latest catalogue details; the team's own copy (descriptions,
      // landing page, SEO) is left as it is. Empty supplier fields never wipe the listing.
      const images = (doc.images || []).map((i) => i.url);
      if (images.length) product.images = [...new Set([...images, ...(product.images || [])])];
      const specs = supplierSpecs(doc);
      if (specs.length) product.specifications = specs;
      ["features", "applications", "packageContents"].forEach((k) => {
        if ((doc[k] || []).length) product[k] = cleanList(doc[k]);
      });
      product.customization = {
        available: !!doc.customization,
        details: doc.customizationDetails || product.customization?.details || "",
      };
      if (doc.bis?.status) product.bis = cleanBis(doc.bis);
      const sourcing = product.sourcing?.toObject?.() || {};
      if (doc.moq !== null && doc.moq !== undefined) sourcing.moq = moqText(doc);
      if (doc.countryOfOrigin) sourcing.country = doc.countryOfOrigin;
      product.sourcing = sourcing;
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
    if (mode === "create") {
      await Product.deleteOne({ _id: product._id }).catch(() => {});
      await ProductTranslation.deleteMany({ product: product._id }).catch(() => {});
    }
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
