// Supplier portal: subscription plans, brand presentation, product media,
// bulk upload and analytics. Every feature here is gated by the supplier's
// current plan (utils/supplierPlans.js), checked on the server.

const crypto = require("crypto");
const mongoose = require("mongoose");

const Supplier = require("../models/Supplier");
const SupplierProduct = require("../models/SupplierProduct");
const { prepareBulkRows, SUPPLIER_EDITABLE_FIELDS } = require("../utils/supplierProductFields");
const SupplierDocument = require("../models/SupplierDocument");
const SupplierQuotation = require("../models/SupplierQuotation");
const SupplierSample = require("../models/SupplierSample");
const Order = require("../models/Order");
const { deliveryStats, STATS_FIELDS } = require("../utils/supplierOrders");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");
const { cloudinary } = require("../config/cloudinary");
const { HttpError, handle, pick, logAudit } = require("../utils/supplierHelpers");
const { computeProfileCompletion } = require("../utils/supplierProfileCompletion");
const {
  publicPlans,
  resolveSubscription,
  analyticsAtLeast,
  requiredPlanFor,
  SUPPORT_LEVELS,
  RENEWAL_WINDOW_DAYS,
  addMonths,
  DAY,
} = require("../utils/supplierPlans");
const subscriptions = require("../services/supplierSubscriptionService");
const payments = require("../services/supplierPaymentGateway");
const offers = require("../services/supplierOfferService");
const paymentCurrency = require("../services/paymentCurrency");
const { helpers } = require("./supplierPortalController");

const {
  actorName,
  productView,
  productUsage,
  loadOwnProduct,
  refreshCompletion,
  subscriptionSummary,
  brandingView,
  requireFeature,
  ownProductCount,
  syncCategory,
  resubmitForReview,
  destroyImageUnlessPublished,
  productInput,
  MAX_PRODUCTS,
} = helpers;

const toPlain = (d) => (d && typeof d.toObject === "function" ? d.toObject({ virtuals: false }) : d || {});
const actor = (req) => ({ req, name: actorName(req.supplierAccount), via: "supplier_portal" });

/* ------------------------------------------------------------------ */
/* Plans & subscription                                                */
/* ------------------------------------------------------------------ */

// Public: the plan table on the website
exports.listPlans = handle(async (req, res) => {
  res.json({ success: true, data: publicPlans(), offer: await offers.activeOffer(), paymentsEnabled: payments.paymentsEnabled(), paymentCharge: await paymentCurrency.publicInfo() });
});

// Latest failed online attempt on a pending invoice, so the supplier knows why
const lastPaymentError = (i) => {
  if (i.status !== "pending") return null;
  const failed = [...(i.paymentAttempts || [])].reverse().find((a) => a.status === "failed");
  return failed ? { description: failed.errorDescription || "The payment did not go through", at: failed.at } : null;
};

const invoiceView = (i) => ({
  _id: i._id,
  invoiceNumber: i.invoiceNumber,
  plan: i.plan,
  product: i.product || "plan",
  planName: i.planName,
  kind: i.kind,
  months: i.months,
  bonusMonths: i.bonusMonths || 0,
  currency: i.currency,
  listPrice: i.listPrice,
  credit: i.credit,
  setupFee: i.setupFee || 0,
  amount: i.amount,
  status: i.status,
  dueDate: i.dueDate,
  paidAt: i.paidAt,
  paymentMethod: i.paymentMethod,
  onlinePayment: i.status === "paid" && i.gateway?.paymentId ? { provider: i.gateway.provider, paymentId: i.gateway.paymentId, method: i.gateway.method, chargeCurrency: i.gateway.chargeCurrency || "", chargeAmount: i.gateway.chargeAmount || 0, exchangeRate: i.gateway.exchangeRate || 0 } : null,
  lastPaymentError: lastPaymentError(i),
  periodStart: i.periodStart,
  periodEnd: i.periodEnd,
  cancelledAt: i.cancelledAt,
  createdAt: i.createdAt,
});

const accountManagerFor = async (supplier, sub) => {
  if (!sub.features.accountManager) return null;
  const s = await Supplier.findById(supplier._id).select("assignedTo").populate("assignedTo", "firstName lastName email");
  const m = s?.assignedTo;
  return m ? { name: `${m.firstName || ""} ${m.lastName || ""}`.trim() || "Your account manager", email: m.email } : { pending: true };
};

exports.getSubscription = handle(async (req, res) => {
  const supplier = req.supplier;
  const summary = await subscriptionSummary(supplier);
  const [invoices, usage, brochures, accountManager] = await Promise.all([
    SupplierSubscriptionInvoice.find({ supplier: supplier._id }).sort({ createdAt: -1 }).limit(24).lean(),
    productUsage(supplier, summary),
    SupplierDocument.countDocuments({ supplier: supplier._id, source: "supplier_portal", documentType: "catalogue" }),
    accountManagerFor(supplier, summary),
  ]);

  // Enterprise accounts get a quarterly performance review from their start date
  let nextReviewAt = null;
  if (summary.features.performanceReview && summary.startedAt) {
    let d = new Date(summary.startedAt);
    while (d <= new Date()) d = addMonths(d, 3);
    nextReviewAt = d;
  }

  res.json({
    success: true,
    data: {
      subscription: summary,
      plans: publicPlans(),
      invoices: invoices.map(invoiceView),
      usage: { ...usage, brochures, brochureLimit: summary.limits.brochures },
      support: { level: summary.features.support, label: SUPPORT_LEVELS[summary.features.support] },
      accountManager,
      nextReviewAt,
      renewalWindowDays: RENEWAL_WINDOW_DAYS,
      paymentsEnabled: payments.paymentsEnabled(),
      paymentMode: payments.paymentsEnabled() ? payments.mode() : null,
      paymentCharge: await paymentCurrency.publicInfo(),
    },
  });
});

exports.quotePlan = handle(async (req, res) => {
  const quote = subscriptions.quotePlanChange(req.supplier, String(req.query.plan || ""), { offer: await offers.offerForSupplier(req.supplier._id), months: req.query.months });
  res.json({ success: true, data: quote });
});

exports.changePlan = handle(async (req, res) => {
  const planKey = String(req.body.plan || "");
  const result = await subscriptions.requestPlanChange(req.supplier, planKey, actor(req), { months: req.body.months });
  res.json({
    success: true,
    message: result.message,
    data: { action: result.action, invoice: result.invoice ? invoiceView(result.invoice) : null, subscription: await subscriptionSummary(req.supplier) },
  });
});

exports.resumePlan = handle(async (req, res) => {
  await subscriptions.resumeSubscription(req.supplier, actor(req));
  res.json({ success: true, message: "Your current plan will continue", data: { subscription: await subscriptionSummary(req.supplier) } });
});

const loadOwnInvoice = async (req) => {
  if (!mongoose.isValidObjectId(req.params.invoiceId)) throw new HttpError(404, "Invoice not found");
  const invoice = await SupplierSubscriptionInvoice.findOne({ _id: req.params.invoiceId, supplier: req.supplier._id });
  if (!invoice) throw new HttpError(404, "Invoice not found");
  return invoice;
};

exports.cancelInvoice = handle(async (req, res) => {
  const invoice = await loadOwnInvoice(req);
  const name = actorName(req.supplierAccount);
  await subscriptions.cancelInvoice(invoice, { reason: "Cancelled by the supplier", byName: name, req, actorName: name });
  res.json({ success: true, message: "Plan request cancelled" });
});

// Online payment: opens Razorpay Checkout for a pending invoice
exports.checkoutInvoice = handle(async (req, res) => {
  const invoice = await loadOwnInvoice(req);
  if (invoice.status !== "pending") throw new HttpError(400, "This invoice is not awaiting payment");
  const checkout = payments.paymentsEnabled() ? await payments.createCheckout(invoice, req.supplier, req.supplierAccount) : null;
  if (!checkout) {
    throw new HttpError(503, "Online payment isn't available yet. Our team will contact you with payment details for this invoice.");
  }
  if (checkout.alreadyPaid) {
    return res.json({ success: true, message: "This invoice has already been paid. Your plan is active.", data: { alreadyPaid: true, subscription: await subscriptionSummary(await Supplier.findById(req.supplier._id)) } });
  }
  res.json({ success: true, data: checkout });
});

const PAYMENT_MESSAGES = {
  paid: "Payment successful. Your plan is now active.",
  already_paid: "Payment successful. Your plan is now active.",
  pending: "We're confirming your payment with the bank. This usually takes a moment.",
  failed: "The payment did not go through. No money was taken; please try again.",
  refund_required: "We received your payment, but this invoice was no longer open. Our team will refund or apply it and contact you.",
};

const paymentMessage = (invoice, state) =>
  invoice?.product === "warehouse" && ["paid", "already_paid"].includes(state)
    ? "Payment successful. Your warehouse service is now active."
    : invoice?.product === "setup" && ["paid", "already_paid"].includes(state)
      ? "Payment successful. Your setup fee is paid and your products can now go live."
      : PAYMENT_MESSAGES[state] || "";

// Result of Razorpay Checkout: verify the signature, then confirm the payment with Razorpay
exports.verifyPayment = handle(async (req, res) => {
  const invoice = await loadOwnInvoice(req);
  const orderId = String(req.body.razorpay_order_id || "");
  const paymentId = String(req.body.razorpay_payment_id || "");
  const signature = String(req.body.razorpay_signature || "");
  if (!payments.paymentsEnabled()) throw new HttpError(503, "Online payment isn't available");
  if (!orderId || !paymentId || !signature) throw new HttpError(400, "Payment details are missing");
  if (!payments.verifyCheckoutSignature({ orderId, paymentId, signature })) {
    await logAudit(req, { supplier: req.supplier._id, action: "subscription_payment_signature_invalid", entityId: req.supplier._id, summary: `Invalid Razorpay signature for invoice ${invoice.invoiceNumber} (payment ${paymentId})`, actorName: actorName(req.supplierAccount) });
    throw new HttpError(400, "We couldn't verify this payment. If money was deducted, it will be confirmed automatically or refunded.");
  }
  const payment = await payments.fetchPayment(paymentId);
  if (payment.order_id !== orderId) throw new HttpError(400, "This payment does not match the order");
  const result = await payments.settlePayment(invoice, payment, { source: "checkout", req });
  const supplier = await Supplier.findById(req.supplier._id);
  res.json({ success: ["paid", "already_paid", "pending"].includes(result.state), message: paymentMessage(invoice, result.state), data: { state: result.state, subscription: await subscriptionSummary(supplier) } });
});

// Polled by the website after checkout: picks up payments confirmed by webhook or still settling
exports.paymentStatus = handle(async (req, res) => {
  let invoice = await loadOwnInvoice(req);
  let state = invoice.status === "paid" ? "paid" : invoice.status === "cancelled" ? "cancelled" : "pending";
  if (state === "pending" && invoice.gateway?.orderId && payments.paymentsEnabled()) {
    const result = await payments.reconcileInvoice(invoice, { req });
    invoice = result.invoice;
    state = result.state === "already_paid" ? "paid" : result.state;
  }
  res.json({ success: true, data: { state, invoiceStatus: invoice.status, message: paymentMessage(invoice, state), lastPaymentError: lastPaymentError(invoice) } });
});

/* ------------------------------------------------------------------ */
/* Brand presentation                                                  */
/* ------------------------------------------------------------------ */

const HEX_RX = /^#[0-9a-f]{6}$/i;
const URL_RX = /^https?:\/\/[\w-]+(\.[\w-]+)+([/?#].*)?$/i;

exports.updateBranding = handle(async (req, res) => {
  const supplier = req.supplier;
  const sub = resolveSubscription(supplier);
  const data = pick(req.body, ["tagline", "about", "videoUrl", "accentColor", "highlights"]);
  const current = toPlain(supplier).branding || {};
  const changed = (k) => k in data && JSON.stringify(data[k] ?? "") !== JSON.stringify(current[k] ?? (k === "highlights" ? [] : ""));

  ["tagline", "about", "videoUrl", "accentColor"].forEach((k) => {
    if (k in data) data[k] = String(data[k] ?? "").trim();
  });
  if ("highlights" in data) {
    data.highlights = (Array.isArray(data.highlights) ? data.highlights : [])
      .map((h) => String(h || "").trim().slice(0, 120))
      .filter(Boolean);
  }

  if (["tagline", "about"].some(changed) && (data.tagline || data.about)) requireFeature(supplier, "brandPresentation");
  if (changed("videoUrl") && data.videoUrl) requireFeature(supplier, "promotionalMedia");
  if ((changed("accentColor") && data.accentColor) || (changed("highlights") && data.highlights.length)) {
    requireFeature(supplier, "customStorefront");
  }

  if (data.tagline && data.tagline.length > 140) throw new HttpError(400, "Keep your tagline under 140 characters");
  if (data.about && data.about.length > 3000) throw new HttpError(400, "Keep your company story under 3,000 characters");
  if (data.videoUrl && !URL_RX.test(data.videoUrl)) throw new HttpError(400, "Please enter a valid video link (https://...)");
  if (data.accentColor && !HEX_RX.test(data.accentColor)) throw new HttpError(400, "Please choose a valid colour");
  if (data.highlights && data.highlights.length > sub.limits.highlights) {
    throw new HttpError(400, `You can add up to ${sub.limits.highlights} highlights`);
  }

  Object.entries(data).forEach(([k, v]) => supplier.set(`branding.${k}`, v));
  await supplier.save();
  await refreshCompletion(supplier);
  await logAudit(req, {
    supplier: supplier._id,
    action: "branding_updated",
    entityId: supplier._id,
    summary: "Supplier updated their brand presentation on the website",
    actorName: actorName(req.supplierAccount),
  });
  res.json({ success: true, message: "Brand details saved", data: { branding: brandingView(supplier.branding) } });
});

const uploadPublicImage = (file, folder, preset) =>
  new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: "image",
        public_id: `${Date.now()}_${crypto.randomBytes(4).toString("hex")}`,
        transformation: [preset, { quality: "auto", fetch_format: "auto" }],
      },
      (error, result) => (error ? reject(error) : resolve(result))
    );
    stream.end(file.buffer);
  });

const BRAND_IMAGES = {
  logo: { feature: "companyLogo", preset: { width: 512, height: 512, crop: "limit" }, label: "Logo" },
  banner: { feature: "brandPresentation", preset: { width: 1920, height: 640, crop: "limit" }, label: "Banner" },
};

exports.uploadBrandingImage = handle(async (req, res) => {
  const kind = BRAND_IMAGES[req.params.kind];
  if (!kind) throw new HttpError(404, "Not found");
  requireFeature(req.supplier, kind.feature);
  if (!req.file) throw new HttpError(400, "Please choose an image to upload");

  let result;
  try {
    result = await uploadPublicImage(req.file, `supplier-media/${req.supplier.supplierCode}`, kind.preset);
  } catch (error) {
    console.error("Supplier branding upload failed:", error.message);
    throw new HttpError(502, "Image storage is unavailable. Please try again.");
  }

  const previous = req.supplier.branding?.[req.params.kind]?.publicId;
  req.supplier.set(`branding.${req.params.kind}`, { url: result.secure_url, publicId: result.public_id });
  await req.supplier.save();
  if (previous) cloudinary.uploader.destroy(previous).catch(() => {});
  await logAudit(req, {
    supplier: req.supplier._id,
    action: "branding_updated",
    entityId: req.supplier._id,
    summary: `Supplier uploaded a new company ${req.params.kind} on the website`,
    actorName: actorName(req.supplierAccount),
  });
  res.json({ success: true, message: `${kind.label} updated`, data: { branding: brandingView(req.supplier.branding) } });
});

exports.deleteBrandingImage = handle(async (req, res) => {
  if (!BRAND_IMAGES[req.params.kind]) throw new HttpError(404, "Not found");
  const previous = req.supplier.branding?.[req.params.kind]?.publicId;
  req.supplier.set(`branding.${req.params.kind}`, { url: "", publicId: "" });
  await req.supplier.save();
  if (previous) cloudinary.uploader.destroy(previous).catch(() => {});
  res.json({ success: true, message: "Image removed", data: { branding: brandingView(req.supplier.branding) } });
});

/* ------------------------------------------------------------------ */
/* Product images                                                      */
/* ------------------------------------------------------------------ */

exports.addProductImage = handle(async (req, res) => {
  const sub = requireFeature(req.supplier, "productImages");
  const doc = await loadOwnProduct(req);
  if (!req.file) throw new HttpError(400, "Please choose an image to upload");
  if ((doc.images || []).length >= sub.limits.imagesPerProduct) {
    throw new HttpError(400, `Your ${sub.planName} allows ${sub.limits.imagesPerProduct} images per product`);
  }

  let result;
  try {
    result = await uploadPublicImage(req.file, `supplier-media/${req.supplier.supplierCode}/products`, { width: 1600, height: 1600, crop: "limit" });
  } catch (error) {
    console.error("Supplier product image upload failed:", error.message);
    throw new HttpError(502, "Image storage is unavailable. Please try again.");
  }
  doc.images.push({ url: result.secure_url, publicId: result.public_id });
  if (doc.verification?.status !== "pending") resubmitForReview(doc);
  await doc.save();
  await doc.populate("product", "slug productName status");
  res.status(201).json({ success: true, message: "Image added", data: productView(doc, sub) });
});

exports.deleteProductImage = handle(async (req, res) => {
  const doc = await loadOwnProduct(req);
  const img = doc.images.id(req.params.imageId);
  if (!img) throw new HttpError(404, "Image not found");
  const removed = { url: img.url, publicId: img.publicId };
  img.deleteOne();
  if (doc.verification?.status !== "pending") resubmitForReview(doc);
  await doc.save();
  await doc.populate("product", "slug productName status");
  await destroyImageUnlessPublished(removed);
  res.json({ success: true, message: "Image removed", data: productView(doc, resolveSubscription(req.supplier)) });
});

/* ------------------------------------------------------------------ */
/* Bulk product upload                                                 */
/* ------------------------------------------------------------------ */

const BULK_MAX_ROWS = 50;

exports.bulkCreateProducts = handle(async (req, res) => {
  const sub = requireFeature(req.supplier, "bulkUpload");
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (!rows.length) throw new HttpError(400, "No products found in the file");
  if (rows.length > BULK_MAX_ROWS) throw new HttpError(400, `Upload up to ${BULK_MAX_ROWS} products at a time`);

  // Any number of products can be saved (up to MAX_PRODUCTS); the plan limits publishing
  const available = MAX_PRODUCTS - (await ownProductCount(req.supplier._id));
  if (available <= 0) throw new HttpError(403, `You can save up to ${MAX_PRODUCTS} products. Remove products you no longer supply to add new ones.`);

  const existing = await SupplierProduct.find({ supplier: req.supplier._id }).select("productName modelNumber").lean();
  const checked = prepareBulkRows(rows.map((r) => (r && r.body ? { ...r, body: { ...r.body, isFeatured: false } } : { ...r, isFeatured: false })), { allowed: SUPPLIER_EDITABLE_FIELDS, existing });
  const errors = checked.errors;
  const valid = checked.valid.map(({ data }) => {
    if (!data.countryOfOrigin) data.countryOfOrigin = req.supplier.country || "";
    return { ...data, supplier: req.supplier._id, source: "supplier_portal", verification: { status: "pending", submittedAt: new Date() } };
  });

  const toCreate = valid.slice(0, available);
  const skipped = valid.length - toCreate.length;
  const created = toCreate.length ? await SupplierProduct.insertMany(toCreate, { ordered: false }) : [];
  for (const c of new Set(created.map((p) => p.category).filter(Boolean))) await syncCategory(req.supplier, c);
  await refreshCompletion(req.supplier);

  if (created.length) {
    await logAudit(req, {
      supplier: req.supplier._id,
      action: "product_created",
      entityType: "product",
      entityId: req.supplier._id,
      summary: `Supplier bulk-uploaded ${created.length} product${created.length > 1 ? "s" : ""} on the website`,
      actorName: actorName(req.supplierAccount),
    });
  }

  res.status(created.length ? 201 : 400).json({
    success: created.length > 0,
    message: created.length
      ? `${created.length} product${created.length > 1 ? "s" : ""} added${skipped ? `, ${skipped} skipped (the ${MAX_PRODUCTS}-product limit was reached)` : ""}${errors.length ? `, ${errors.length} row${errors.length > 1 ? "s" : ""} had errors` : ""}`
      : errors.length
        ? "None of the rows could be imported. Check the errors and try again."
        : "No products were added",
    data: { created: created.length, skipped, errors },
  });
});

/* ------------------------------------------------------------------ */
/* Analytics                                                           */
/* ------------------------------------------------------------------ */

const productQuality = (p) => {
  const checks = [
    ["Category", !!p.category && !!p.subCategory],
    ["Description", !!String(p.description || "").trim()],
    ["Key features", (p.features || []).length > 0],
    ["Specifications", !!String(p.specifications || "").trim()],
    ["Images", (p.images || []).length > 0],
    ["MOQ", p.moq !== null && p.moq !== undefined],
    ["Lead time", p.leadTimeDays !== null && p.leadTimeDays !== undefined],
    ["Indicative price", p.indicativePrice !== null && p.indicativePrice !== undefined],
    ["Monthly capacity", !!String(p.monthlyCapacity || "").trim()],
  ];
  const done = checks.filter(([, ok]) => ok).length;
  return { score: Math.round((done / checks.length) * 100), missing: checks.filter(([, ok]) => !ok).map(([l]) => l) };
};

const locked = (feature) => ({ locked: true, requiredPlan: requiredPlanFor(feature).key, requiredPlanName: requiredPlanFor(feature).name });

exports.getAnalytics = handle(async (req, res) => {
  const supplier = req.supplier;
  const sub = resolveSubscription(supplier);
  if (!analyticsAtLeast(sub, "basic")) {
    return res.json({ success: true, data: { level: "none", ...locked("productImages") } });
  }

  const [products, docs, licenceCount] = await Promise.all([
    SupplierProduct.find({ supplier: supplier._id }).lean(),
    SupplierDocument.find({ supplier: supplier._id }).select("documentType reviewStatus expiryDate").lean(),
    SupplierDocument.countDocuments({ supplier: supplier._id, documentType: "business_licence", reviewStatus: { $ne: "rejected" } }),
  ]);
  const completion = computeProfileCompletion(toPlain(supplier), { productCount: products.length, licenceCount });
  const own = products.filter((p) => p.source === "supplier_portal");
  const qualities = products.map((p) => ({ p, q: productQuality(p) }));
  const now = new Date();

  const data = {
    level: sub.features.analytics,
    generatedAt: now,
    profile: {
      completion: completion.percent,
      sections: completion.sections.map((s) => ({ key: s.key, label: s.label, complete: s.complete, done: s.done, total: s.total })),
      lastUpdatedAt: supplier.portal?.lastUpdatedAt || supplier.updatedAt,
      status: supplier.status,
      hasLogo: !!supplier.branding?.logo?.url,
    },
    catalogue: {
      total: products.length,
      listed: own.length,
      limit: Math.min(sub.publishLimit, MAX_PRODUCTS),
      withImages: products.filter((p) => (p.images || []).length).length,
      withSpecifications: products.filter((p) => String(p.specifications || "").trim()).length,
      withPrice: products.filter((p) => p.indicativePrice !== null && p.indicativePrice !== undefined).length,
      customizable: products.filter((p) => p.customization).length,
      featured: sub.features.featuredPlacement ? products.filter((p) => p.isFeatured).length : 0,
      averageQuality: qualities.length ? Math.round(qualities.reduce((s, x) => s + x.q.score, 0) / qualities.length) : 0,
      categories: (supplier.capabilities?.categories || []).length,
    },
    documents: {
      total: docs.length,
      approved: docs.filter((d) => d.reviewStatus === "approved").length,
      pending: docs.filter((d) => d.reviewStatus === "pending").length,
      expiringSoon: docs.filter((d) => d.expiryDate && d.expiryDate > now && d.expiryDate - now < 30 * DAY).length,
    },
  };

  // ---- Advanced: per-product quality, category mix and sourcing activity ----
  if (analyticsAtLeast(sub, "advanced")) {
    data.productQuality = qualities
      .map(({ p, q }) => ({ _id: p._id, productName: p.productName, category: p.category, score: q.score, missing: q.missing, isFeatured: !!p.isFeatured }))
      .sort((a, b) => a.score - b.score);

    const byCategory = {};
    products.forEach((p) => {
      const c = p.category || "Uncategorised";
      byCategory[c] = (byCategory[c] || 0) + 1;
    });
    data.categoryMix = Object.entries(byCategory).map(([category, count]) => ({ category, count })).sort((a, b) => b.count - a.count);

    const since = new Date(now.getTime() - 180 * DAY);
    const [quotes, samples] = await Promise.all([
      SupplierQuotation.find({ supplier: supplier._id, quotationDate: { $gte: since } }).select("status quotationDate").lean(),
      SupplierSample.find({ supplier: supplier._id, requestDate: { $gte: since } }).select("status").lean(),
    ]);
    const count = (list, statuses) => list.filter((x) => statuses.includes(x.status)).length;
    const months = [];
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const next = new Date(d.getFullYear(), d.getMonth() + 1, 1);
      months.push({
        month: d.toISOString().slice(0, 7),
        quotations: quotes.filter((q) => q.quotationDate >= d && q.quotationDate < next).length,
      });
    }
    data.sourcing = {
      periodDays: 180,
      quotations: quotes.length,
      quotationsShortlisted: count(quotes, ["shortlisted", "accepted"]),
      quotationsAccepted: count(quotes, ["accepted"]),
      samplesRequested: samples.length,
      samplesApproved: count(samples, ["approved"]),
      trend: months,
    };
  } else {
    data.advanced = locked("categoryInsights");
  }

  // ---- Category visibility insights ----
  if (sub.features.categoryInsights) {
    const categories = (supplier.capabilities?.categories || []).slice(0, 12);
    data.categoryInsights = await Promise.all(
      categories.map(async (category) => {
        const match = {
          _id: { $ne: supplier._id },
          isArchived: false,
          status: { $nin: ["rejected", "inactive"] },
          "capabilities.categories": { $regex: `^${category.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, $options: "i" },
        };
        const [competitors, ahead, verified] = await Promise.all([
          Supplier.countDocuments(match),
          Supplier.countDocuments({ ...match, "subscription.placementPriority": { $gt: sub.features.placementPriority }, "subscription.currentPeriodEnd": { $gt: now } }),
          Supplier.countDocuments({ ...match, status: "verified" }),
        ]);
        const yourProducts = products.filter((p) => String(p.category || "").toLowerCase() === category.toLowerCase()).length;
        const competition = competitors >= 25 ? "High" : competitors >= 8 ? "Medium" : "Low";
        return { category, competitors, verifiedCompetitors: verified, rankedAhead: ahead, yourProducts, competition };
      })
    );
  } else {
    data.categoryInsights = null;
  }

  // ---- Performance (Enterprise) ----
  if (analyticsAtLeast(sub, "performance")) {
    const stats = deliveryStats(await Order.find({ supplier: supplier._id }).select(STATS_FIELDS).lean());
    data.performance = {
      orders: stats.total,
      activeOrders: stats.active,
      delivered: stats.delivered,
      onTimeRate: stats.onTimeRate,
      quotationWinRate: data.sourcing?.quotations ? Math.round((data.sourcing.quotationsAccepted / data.sourcing.quotations) * 100) : null,
      sampleApprovalRate: data.sourcing?.samplesRequested ? Math.round((data.sourcing.samplesApproved / data.sourcing.samplesRequested) * 100) : null,
    };
  } else {
    data.performance = null;
    data.performanceLocked = locked("bulkUpload");
  }

  res.json({ success: true, data });
});
