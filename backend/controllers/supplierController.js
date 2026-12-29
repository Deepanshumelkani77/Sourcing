const mongoose = require("mongoose");
const { cleanCard, removeUnusedCards, uploadCardHandler } = require("../utils/contactCard");
const Admin = require("../models/Admin");
const Supplier = require("../models/Supplier");
const SupplierProduct = require("../models/SupplierProduct");
const SupplierDocument = require("../models/SupplierDocument");
const SupplierQuotation = require("../models/SupplierQuotation");
const SupplierSample = require("../models/SupplierSample");
const Order = require("../models/Order");
const Issue = require("../models/Issue");
const { DELIVERED, overdueFilter } = require("../utils/supplierOrders");
const SupplierEvaluation = require("../models/SupplierEvaluation");
const SupplierActivity = require("../models/SupplierActivity");
const SupplierAuditLog = require("../models/SupplierAuditLog");
const SupplierAccount = require("../models/SupplierAccount");
const { computeProfileCompletion } = require("../utils/supplierProfileCompletion");
const { resolveSubscription, getPlan } = require("../utils/supplierPlans");
const { subscriptionStats } = require("./supplierSubscriptionAdminController");
const { cloudinary } = require("../config/cloudinary");
const { hasPermission } = require("../middleware/permissionMiddleware");
const { DEFAULT_VERIFICATION_CHECKS, SUPPLIER_STATUSES, CHECK_STATUSES } = require("../utils/supplierConstants");
const {
  HttpError,
  handle,
  escapeRegex,
  pick,
  adminName,
  diffChanges,
  toPlain,
  logAudit,
} = require("../utils/supplierHelpers");

const USER_FIELDS = "firstName lastName email";
const PORTAL_ACCOUNT_FIELDS =
  "firstName lastName designation email phone isActive lastLoginAt loginCount createdAt deactivatedReason deactivatedAt deactivatedBy";
const DAY = 24 * 60 * 60 * 1000;
const ACTIVE_QUOTATION_STATUSES = ["received", "under_review", "shortlisted"];

const EDITABLE_FIELDS = [
  "companyName",
  "companyNameChinese",
  "supplierType",
  "supplierTypeOther",
  "country",
  "province",
  "city",
  "address",
  "latitude",
  "longitude",
  "website",
  "contacts",
  "addresses",
  "business",
  "capabilities",
  "commercial",
  "assignedTo",
  "leadSource",
  "leadSourceDetails",
  "tags",
  "internalNotes",
];

const cleanList = (arr) =>
  Array.isArray(arr) ? [...new Set(arr.map((s) => String(s || "").trim()).filter(Boolean))] : arr;

// A map pin is kept only when both numbers are valid; otherwise it is cleared
const cleanCoords = ({ latitude, longitude }) => {
  const lat = latitude === "" || latitude === null || latitude === undefined ? NaN : Number(latitude);
  const lng = longitude === "" || longitude === null || longitude === undefined ? NaN : Number(longitude);
  const ok = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  return ok ? { latitude: Math.round(lat * 1e6) / 1e6, longitude: Math.round(lng * 1e6) / 1e6 } : { latitude: null, longitude: null };
};

const sanitizeSupplierInput = (body = {}) => {
  const data = pick(body, EDITABLE_FIELDS);
  if ("assignedTo" in data && !data.assignedTo) data.assignedTo = null;
  if ("tags" in data) data.tags = cleanList(data.tags);
  if (Array.isArray(data.contacts)) {
    data.contacts = data.contacts
      .filter((c) => c && String(c.name || "").trim())
      .map((c) => ({ ...c, visitingCard: cleanCard(c.visitingCard), authorizationLetter: cleanCard(c.authorizationLetter) }));
  }
  if (Array.isArray(data.addresses)) {
    data.addresses = data.addresses
      .filter((a) => a && (String(a.address || "").trim() || String(a.city || "").trim()))
      .map((a) => ({ ...a, ...cleanCoords(a) }));
  }
  if ("latitude" in data || "longitude" in data) Object.assign(data, cleanCoords(data));
  ["business", "capabilities", "commercial"].forEach((group) => {
    if (data[group] && typeof data[group] === "object") {
      Object.keys(data[group]).forEach((k) => {
        if (Array.isArray(data[group][k])) data[group][k] = cleanList(data[group][k]);
        if (data[group][k] === "" && ["yearEstablished", "exportExperienceYears", "leadTimeDays", "quotationValidityDays"].includes(k)) {
          data[group][k] = undefined;
        }
      });
    }
  });
  return data;
};

exports.sanitizeSupplierInput = sanitizeSupplierInput;

const findSupplierOr404 = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Supplier not found");
  const supplier = await Supplier.findById(id);
  if (!supplier) throw new HttpError(404, "Supplier not found");
  return supplier;
};

/* ------------------------------------------------------------------ */
/* Directory                                                           */
/* ------------------------------------------------------------------ */

const buildListFilter = async (req) => {
  const { search, status, type, category, province, assignedTo, archived, minRating, channel, plan } = req.query;
  const filter = {};

  if (archived === "only") filter.isArchived = true;
  else if (archived !== "all") filter.isArchived = false;

  if (status) filter.status = { $in: String(status).split(",").filter((s) => SUPPLIER_STATUSES.includes(s)) };
  if (type) filter.supplierType = { $in: String(type).split(",") };
  if (category) filter["capabilities.categories"] = { $regex: `^${escapeRegex(category)}$`, $options: "i" };
  if (province) filter.province = { $regex: `^${escapeRegex(province)}$`, $options: "i" };
  if (minRating) filter["rating.average"] = { $gte: Number(minRating) };

  // Where the record came from: the website supplier portal or the sourcing team
  if (channel === "supplier_portal") filter.registrationChannel = "supplier_portal";
  else if (channel === "admin") filter.registrationChannel = { $ne: "supplier_portal" };
  else if (channel === "portal_access") filter["portal.account"] = { $ne: null };

  // Subscription plan; a paid plan only counts while its period is running
  if (["basic", "professional", "enterprise"].includes(plan)) {
    filter["subscription.plan"] = plan;
    filter["subscription.currentPeriodEnd"] = { $gt: new Date() };
  } else if (plan === "paid") {
    filter["subscription.plan"] = { $in: ["basic", "professional", "enterprise"] };
    filter["subscription.currentPeriodEnd"] = { $gt: new Date() };
  } else if (plan === "free") {
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ "subscription.plan": { $nin: ["basic", "professional", "enterprise"] } }, { "subscription.currentPeriodEnd": { $not: { $gt: new Date() } } }] },
    ];
  }

  if (assignedTo === "me") filter.assignedTo = req.user._id;
  else if (assignedTo === "unassigned") filter.assignedTo = null;
  else if (assignedTo && mongoose.isValidObjectId(assignedTo)) filter.assignedTo = assignedTo;

  if (search && String(search).trim()) {
    const rx = { $regex: escapeRegex(String(search).trim()), $options: "i" };
    const productSupplierIds = await SupplierProduct.distinct("supplier", { productName: rx });
    filter.$or = [
      { companyName: rx },
      { companyNameChinese: rx },
      { supplierCode: rx },
      { city: rx },
      { province: rx },
      { "contacts.name": rx },
      { "contacts.email": rx },
      { "contacts.phone": rx },
      { "contacts.wechatId": rx },
      { "capabilities.mainProducts": rx },
      { "capabilities.categories": rx },
      { "business.unifiedSocialCreditCode": rx },
      { tags: rx },
      { _id: { $in: productSupplierIds } },
    ];
  }
  return filter;
};

const SORTS = {
  updated: { updatedAt: -1 },
  newest: { createdAt: -1 },
  oldest: { createdAt: 1 },
  name: { companyName: 1 },
  rating: { "rating.average": -1, companyName: 1 },
  code: { supplierCode: 1 },
  plan: { "subscription.placementPriority": -1, updatedAt: -1 },
};

exports.listSuppliers = handle(async (req, res) => {
  const filter = await buildListFilter(req);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);
  const sort = SORTS[req.query.sort] || SORTS.updated;

  const { status, ...filterWithoutStatus } = filter;

  const [suppliers, total, statusCounts] = await Promise.all([
    Supplier.find(filter)
      .select("-verification.checks -internalNotes")
      .populate("assignedTo", USER_FIELDS)
      .sort(sort)
      .skip((page - 1) * limit)
      .limit(limit),
    Supplier.countDocuments(filter),
    Supplier.aggregate([{ $match: filterWithoutStatus }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);

  const counts = { all: 0 };
  SUPPLIER_STATUSES.forEach((s) => (counts[s] = 0));
  statusCounts.forEach((c) => {
    counts[c._id] = c.count;
    counts.all += c.count;
  });

  res.json({
    success: true,
    data: suppliers,
    pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) },
    statusCounts: counts,
  });
});

// Distinct values used to populate directory filters
exports.getFilterOptions = handle(async (req, res) => {
  const base = { isArchived: false };
  const [categories, provinces] = await Promise.all([
    Supplier.distinct("capabilities.categories", base),
    Supplier.distinct("province", base),
  ]);
  res.json({
    success: true,
    data: {
      categories: categories.filter(Boolean).sort((a, b) => a.localeCompare(b)),
      provinces: provinces.filter(Boolean).sort((a, b) => a.localeCompare(b)),
    },
  });
});

exports.getAssignees = handle(async (req, res) => {
  const admins = await Admin.find({ isActive: true }).select("firstName lastName email role department").sort({ firstName: 1 });
  res.json({ success: true, data: admins });
});

exports.checkDuplicate = handle(async (req, res) => {
  const { name, uscc, excludeId } = req.query;
  const or = [];
  if (name && String(name).trim().length >= 3) {
    or.push({ companyName: { $regex: `^${escapeRegex(String(name).trim())}$`, $options: "i" } });
    or.push({ companyNameChinese: String(name).trim() });
  }
  if (uscc && String(uscc).trim()) or.push({ "business.unifiedSocialCreditCode": String(uscc).trim() });
  if (!or.length) return res.json({ success: true, data: [] });
  const filter = { $or: or };
  if (excludeId && mongoose.isValidObjectId(excludeId)) filter._id = { $ne: excludeId };
  const matches = await Supplier.find(filter).select("supplierCode companyName status isArchived").limit(5);
  res.json({ success: true, data: matches });
});

/* ------------------------------------------------------------------ */
/* Single supplier                                                     */
/* ------------------------------------------------------------------ */

const buildAlerts = async (supplierId) => {
  const now = new Date();
  const in30 = new Date(now.getTime() + 30 * DAY);
  const in7 = new Date(now.getTime() + 7 * DAY);

  const [expiredDocs, expiringDocs, pendingDocs, expiringQuotes, overdueFollowUps, overdueOrders, openIssues] =
    await Promise.all([
      SupplierDocument.countDocuments({ supplier: supplierId, expiryDate: { $lt: now }, reviewStatus: { $ne: "rejected" } }),
      SupplierDocument.countDocuments({ supplier: supplierId, expiryDate: { $gte: now, $lte: in30 }, reviewStatus: { $ne: "rejected" } }),
      SupplierDocument.countDocuments({ supplier: supplierId, reviewStatus: "pending" }),
      SupplierQuotation.countDocuments({ supplier: supplierId, status: { $in: ACTIVE_QUOTATION_STATUSES }, validUntil: { $gte: now, $lte: in7 } }),
      SupplierActivity.countDocuments({ supplier: supplierId, followUpStatus: "pending", followUpDate: { $lt: now } }),
      Order.countDocuments(overdueFilter(now, supplierId)),
      // Customer issues still open on orders this supplier fulfils
      Order.distinct("_id", { supplier: supplierId }).then((ids) =>
        ids.length ? Issue.countDocuments({ orderId: { $in: ids }, status: { $in: ["Pending", "In Review"] } }) : 0
      ),
    ]);

  const pendingProducts = await SupplierProduct.countDocuments({ supplier: supplierId, source: "supplier_portal", "verification.status": "pending" });

  const alerts = [];
  if (pendingProducts) alerts.push({ level: "info", tab: "products", message: `${pendingProducts} product${pendingProducts > 1 ? "s" : ""} added by the supplier awaiting verification` });
  if (expiredDocs) alerts.push({ level: "danger", tab: "documents", message: `${expiredDocs} document${expiredDocs > 1 ? "s have" : " has"} expired` });
  if (overdueFollowUps) alerts.push({ level: "danger", tab: "communication", message: `${overdueFollowUps} overdue follow-up${overdueFollowUps > 1 ? "s" : ""}` });
  if (overdueOrders) alerts.push({ level: "danger", tab: "orders", message: `${overdueOrders} order${overdueOrders > 1 ? "s are" : " is"} past the agreed delivery date` });
  if (openIssues) alerts.push({ level: "warning", tab: "orders", message: `${openIssues} open customer issue${openIssues > 1 ? "s" : ""} on this supplier's orders` });
  if (expiringDocs) alerts.push({ level: "warning", tab: "documents", message: `${expiringDocs} document${expiringDocs > 1 ? "s expire" : " expires"} within 30 days` });
  if (expiringQuotes) alerts.push({ level: "warning", tab: "quotations", message: `${expiringQuotes} quotation${expiringQuotes > 1 ? "s expire" : " expires"} within 7 days` });
  if (pendingDocs) alerts.push({ level: "info", tab: "documents", message: `${pendingDocs} document${pendingDocs > 1 ? "s are" : " is"} awaiting review` });
  return alerts;
};

exports.getSupplier = handle(async (req, res) => {
  const { id } = req.params;
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Supplier not found");

  const supplier = await Supplier.findById(id)
    .populate("assignedTo", USER_FIELDS)
    .populate("createdBy", USER_FIELDS)
    .populate("updatedBy", USER_FIELDS)
    .populate("statusChangedBy", USER_FIELDS)
    .populate("archivedBy", USER_FIELDS)
    .populate("verification.verifiedBy", USER_FIELDS)
    .populate("verification.rejectedBy", USER_FIELDS)
    .populate("verification.lastReviewedBy", USER_FIELDS)
    .populate("verification.checks.checkedBy", USER_FIELDS)
    .populate({ path: "portal.account", select: PORTAL_ACCOUNT_FIELDS, populate: { path: "deactivatedBy", select: USER_FIELDS } });
  if (!supplier) throw new HttpError(404, "Supplier not found");

  const q = { supplier: supplier._id };
  const [products, documents, quotations, samples, orders, evaluations, activities, alerts, licenceCount] = await Promise.all([
    SupplierProduct.countDocuments(q),
    SupplierDocument.countDocuments(q),
    SupplierQuotation.countDocuments(q),
    SupplierSample.countDocuments(q),
    Order.countDocuments(q),
    SupplierEvaluation.countDocuments(q),
    SupplierActivity.countDocuments(q),
    buildAlerts(supplier._id),
    SupplierDocument.countDocuments({ ...q, documentType: "business_licence", reviewStatus: { $ne: "rejected" } }),
  ]);

  res.json({
    success: true,
    data: supplier,
    counts: { products, documents, quotations, samples, orders, evaluations, activities },
    alerts,
    profileCompletion: computeProfileCompletion(toPlain(supplier), { productCount: products, licenceCount }),
    subscription: resolveSubscription(supplier),
  });
});

exports.createSupplier = handle(async (req, res) => {
  const data = sanitizeSupplierInput(req.body);
  if (!data.companyName || !String(data.companyName).trim()) throw new HttpError(400, "Company name is required");

  const uscc = data.business?.unifiedSocialCreditCode;
  if (uscc) {
    const dup = await Supplier.findOne({ "business.unifiedSocialCreditCode": uscc }).select("supplierCode companyName");
    if (dup) throw new HttpError(409, `A supplier with this Unified Social Credit Code already exists (${dup.supplierCode} – ${dup.companyName})`);
  }

  const supplier = new Supplier({
    ...data,
    assignedTo: data.assignedTo === undefined ? req.user._id : data.assignedTo,
    status: "new",
    statusChangedAt: new Date(),
    statusChangedBy: req.user._id,
    createdBy: req.user._id,
    updatedBy: req.user._id,
  });
  await supplier.save();

  await logAudit(req, {
    supplier: supplier._id,
    action: "created",
    entityId: supplier._id,
    summary: `Created supplier ${supplier.supplierCode} – ${supplier.companyName}`,
  });

  res.status(201).json({ success: true, data: supplier, message: "Supplier created" });
});

exports.uploadContactCard = uploadCardHandler((req) => `admin-${req.user?._id || "x"}`);

exports.updateSupplier = handle(async (req, res) => {
  const supplier = await findSupplierOr404(req.params.id);
  if (supplier.isArchived) throw new HttpError(400, "Archived suppliers are read-only. Restore the supplier to edit it.");

  const data = sanitizeSupplierInput(req.body);
  const uscc = data.business?.unifiedSocialCreditCode;
  if (uscc && uscc !== supplier.business?.unifiedSocialCreditCode) {
    const dup = await Supplier.findOne({ _id: { $ne: supplier._id }, "business.unifiedSocialCreditCode": uscc }).select("supplierCode companyName");
    if (dup) throw new HttpError(409, `Another supplier already uses this Unified Social Credit Code (${dup.supplierCode} – ${dup.companyName})`);
  }

  const before = toPlain(supplier);
  supplier.set(data);
  supplier.updatedBy = req.user._id;
  await supplier.save();
  if (Array.isArray(data.contacts)) removeUnusedCards(before.contacts, supplier.contacts);

  const changes = diffChanges(before, toPlain(supplier), Object.keys(data));
  if (changes.length) {
    // Show names rather than ids for owner changes
    const ownerChange = changes.find((c) => c.field === "assignedTo");
    if (ownerChange) {
      const ids = [ownerChange.from, ownerChange.to].filter((v) => v && mongoose.isValidObjectId(v));
      const admins = await Admin.find({ _id: { $in: ids } }).select("firstName lastName email");
      const nameOf = (v) => (v ? adminName(admins.find((a) => String(a._id) === String(v))) : null);
      ownerChange.from = nameOf(ownerChange.from);
      ownerChange.to = nameOf(ownerChange.to);
    }
    await logAudit(req, {
      supplier: supplier._id,
      action: "updated",
      entityId: supplier._id,
      summary: `Updated ${changes.length} field${changes.length > 1 ? "s" : ""}`,
      changes,
    });
  }

  res.json({ success: true, data: supplier, message: "Supplier updated" });
});

/* ------------------------------------------------------------------ */
/* Status & verification workflow                                      */
/* ------------------------------------------------------------------ */

const STATUS_LABELS = {
  new: "New",
  under_review: "Under Review",
  verified: "Verified",
  rejected: "Rejected",
  inactive: "Inactive",
};

exports.changeStatus = handle(async (req, res) => {
  const { status, reason = "" } = req.body;
  if (!SUPPLIER_STATUSES.includes(status)) throw new HttpError(400, "Invalid status");

  const supplier = await findSupplierOr404(req.params.id);
  if (supplier.isArchived) throw new HttpError(400, "Restore the supplier before changing its status");
  if (supplier.status === status) throw new HttpError(400, `Supplier is already ${STATUS_LABELS[status]}`);

  const canApprove = hasPermission(req.user, "suppliers:approve");
  const isVerificationDecision = ["verified", "rejected"].includes(status) || supplier.status === "verified";
  if (isVerificationDecision && !canApprove) {
    throw new HttpError(403, "Only authorized reviewers can verify, reject or un-verify a supplier");
  }

  if (status === "verified") {
    const checks = supplier.verification?.checks || [];
    const unresolved = checks.filter((c) => c.status === "pending");
    const failed = checks.filter((c) => c.status === "failed");
    if (!checks.some((c) => c.status === "passed")) {
      throw new HttpError(400, "Record at least one passed verification check before verifying this supplier");
    }
    if (failed.length) {
      throw new HttpError(400, `Cannot verify: ${failed.length} verification check${failed.length > 1 ? "s have" : " has"} failed`);
    }
    if (unresolved.length) {
      throw new HttpError(400, `Cannot verify: ${unresolved.length} verification check${unresolved.length > 1 ? "s are" : " is"} still pending`);
    }
  }
  if (status === "rejected" && !String(reason).trim()) {
    throw new HttpError(400, "Please record the reason for rejecting this supplier");
  }

  const from = supplier.status;
  supplier.status = status;
  supplier.statusReason = String(reason).trim();
  supplier.statusChangedAt = new Date();
  supplier.statusChangedBy = req.user._id;
  supplier.updatedBy = req.user._id;

  if (status === "verified") {
    supplier.verification.verifiedBy = req.user._id;
    supplier.verification.verifiedAt = new Date();
    supplier.verification.rejectedBy = undefined;
    supplier.verification.rejectedAt = undefined;
    supplier.verification.rejectionReason = "";
  } else if (status === "rejected") {
    supplier.verification.rejectedBy = req.user._id;
    supplier.verification.rejectedAt = new Date();
    supplier.verification.rejectionReason = String(reason).trim();
  }
  await supplier.save();

  await logAudit(req, {
    supplier: supplier._id,
    action: status === "verified" ? "verified" : status === "rejected" ? "rejected" : "status_changed",
    entityId: supplier._id,
    summary: `Status changed from ${STATUS_LABELS[from]} to ${STATUS_LABELS[status]}${reason ? ` – ${String(reason).trim()}` : ""}`,
    changes: [{ field: "status", from: STATUS_LABELS[from], to: STATUS_LABELS[status] }],
  });

  res.json({ success: true, data: supplier, message: `Supplier marked ${STATUS_LABELS[status]}` });
});

exports.updateVerification = handle(async (req, res) => {
  const { checks } = req.body;
  if (!Array.isArray(checks)) throw new HttpError(400, "checks must be a list");

  const supplier = await findSupplierOr404(req.params.id);
  if (supplier.isArchived) throw new HttpError(400, "Restore the supplier before updating verification");

  const existing = new Map((supplier.verification.checks || []).map((c) => [c.key, c]));
  const now = new Date();
  const changes = [];
  const next = [];

  checks.forEach((incoming) => {
    const key = String(incoming.key || "").trim();
    if (!key) return;
    const status = CHECK_STATUSES.includes(incoming.status) ? incoming.status : "pending";
    const notes = String(incoming.notes || "").trim();
    const prev = existing.get(key);
    const label = String(incoming.label || prev?.label || "").trim();
    if (!label) return;

    const changed = !prev || prev.status !== status || (prev.notes || "") !== notes;
    if (prev && prev.status !== status) changes.push({ field: label, from: prev.status, to: status });
    if (!prev) changes.push({ field: label, from: null, to: status });
    next.push({
      key,
      label,
      status,
      notes,
      checkedBy: changed ? req.user._id : prev?.checkedBy,
      checkedAt: changed ? now : prev?.checkedAt,
    });
    existing.delete(key);
  });

  // Default checklist items cannot be removed, only marked "not applicable"
  DEFAULT_VERIFICATION_CHECKS.forEach((d) => {
    if (existing.has(d.key)) next.push(existing.get(d.key));
  });
  existing.forEach((c, key) => {
    if (!DEFAULT_VERIFICATION_CHECKS.some((d) => d.key === key)) changes.push({ field: c.label, from: c.status, to: "removed" });
  });

  supplier.verification.checks = next;
  supplier.verification.lastReviewedAt = now;
  supplier.verification.lastReviewedBy = req.user._id;
  supplier.updatedBy = req.user._id;

  let revoked = false;
  if (supplier.status === "verified" && next.some((c) => ["pending", "failed"].includes(c.status))) {
    supplier.status = "under_review";
    supplier.statusReason = "Verification checks changed after approval";
    supplier.statusChangedAt = now;
    supplier.statusChangedBy = req.user._id;
    revoked = true;
  } else if (supplier.status === "new" && next.some((c) => c.status !== "pending")) {
    supplier.status = "under_review";
    supplier.statusChangedAt = now;
    supplier.statusChangedBy = req.user._id;
  }
  await supplier.save();

  if (changes.length) {
    await logAudit(req, {
      supplier: supplier._id,
      action: "verification_updated",
      entityId: supplier._id,
      summary: `Updated ${changes.length} verification check${changes.length > 1 ? "s" : ""}`,
      changes,
    });
  }
  if (revoked) {
    await logAudit(req, {
      supplier: supplier._id,
      action: "status_changed",
      entityId: supplier._id,
      summary: "Verification withdrawn: a check was changed to pending or failed. Status moved to Under Review.",
      changes: [{ field: "status", from: "Verified", to: "Under Review" }],
    });
  }

  await supplier.populate("verification.checks.checkedBy", USER_FIELDS);
  res.json({
    success: true,
    data: supplier,
    message: revoked ? "Checks saved. Supplier moved back to Under Review." : "Verification checks saved",
  });
});

/* ------------------------------------------------------------------ */
/* Archive / restore / delete                                          */
/* ------------------------------------------------------------------ */

exports.archiveSupplier = handle(async (req, res) => {
  const supplier = await findSupplierOr404(req.params.id);
  if (supplier.isArchived) throw new HttpError(400, "Supplier is already archived");
  supplier.isArchived = true;
  supplier.archivedAt = new Date();
  supplier.archivedBy = req.user._id;
  supplier.archiveReason = String(req.body?.reason || "").trim();
  supplier.updatedBy = req.user._id;
  await supplier.save();
  await logAudit(req, {
    supplier: supplier._id,
    action: "archived",
    entityId: supplier._id,
    summary: `Archived${supplier.archiveReason ? ` – ${supplier.archiveReason}` : ""}`,
  });
  res.json({ success: true, data: supplier, message: "Supplier archived" });
});

exports.restoreSupplier = handle(async (req, res) => {
  const supplier = await findSupplierOr404(req.params.id);
  if (!supplier.isArchived) throw new HttpError(400, "Supplier is not archived");
  supplier.isArchived = false;
  supplier.archivedAt = undefined;
  supplier.archivedBy = undefined;
  supplier.archiveReason = "";
  supplier.updatedBy = req.user._id;
  await supplier.save();
  await logAudit(req, { supplier: supplier._id, action: "restored", entityId: supplier._id, summary: "Restored from archive" });
  res.json({ success: true, data: supplier, message: "Supplier restored" });
});

// Permanent deletion is limited to the main admin and only for archived records.
exports.deleteSupplier = handle(async (req, res) => {
  if (req.user.role !== "main_admin") throw new HttpError(403, "Only the main admin can permanently delete suppliers");
  const supplier = await findSupplierOr404(req.params.id);
  if (!supplier.isArchived) throw new HttpError(400, "Archive the supplier before deleting it permanently");

  const docs = await SupplierDocument.find({ supplier: supplier._id }).select("file");
  await Promise.all(
    docs.map((d) =>
      cloudinary.uploader
        .destroy(d.file.publicId, { type: "private", resource_type: d.file.resourceType || "image" })
        .catch((e) => console.error("Cloudinary destroy failed:", e.message))
    )
  );
  const q = { supplier: supplier._id };
  await Promise.all([
    SupplierProduct.deleteMany(q),
    SupplierDocument.deleteMany(q),
    SupplierQuotation.deleteMany(q),
    SupplierSample.deleteMany(q),
    // Customer orders stay; they are only unlinked from the deleted supplier
    Order.updateMany(q, { $set: { supplier: null }, $unset: { supplierDetails: 1 } }),
    SupplierEvaluation.deleteMany(q),
    SupplierActivity.deleteMany(q),
    SupplierAccount.deleteMany(q),
  ]);
  await supplier.deleteOne();

  // The audit trail is kept for accountability
  await logAudit(req, {
    supplier: supplier._id,
    action: "deleted",
    entityId: supplier._id,
    summary: `Permanently deleted ${supplier.supplierCode} – ${supplier.companyName}`,
  });
  res.json({ success: true, message: "Supplier permanently deleted" });
});

/* ------------------------------------------------------------------ */
/* Supplier portal access                                              */
/* ------------------------------------------------------------------ */

// Switch a supplier's website portal sign-in on or off. The supplier record itself is untouched.
exports.setPortalAccess = handle(async (req, res) => {
  const supplier = await findSupplierOr404(req.params.id);
  const account = supplier.portal?.account ? await SupplierAccount.findById(supplier.portal.account) : null;
  if (!account) throw new HttpError(404, "This supplier has no website portal account");

  const active = req.body.active === true;
  const reason = String(req.body.reason || "").trim();
  if (!active && !reason) throw new HttpError(400, "Please give a reason for disabling portal access");
  if (account.isActive === active) {
    return res.json({ success: true, message: active ? "Portal access is already enabled" : "Portal access is already disabled" });
  }

  account.isActive = active;
  account.deactivatedReason = active ? "" : reason;
  account.deactivatedAt = active ? undefined : new Date();
  account.deactivatedBy = active ? undefined : req.user._id;
  await account.save();

  await logAudit(req, {
    supplier: supplier._id,
    action: "portal_access_changed",
    entityId: supplier._id,
    summary: active ? `Enabled website portal access for ${account.email}` : `Disabled website portal access for ${account.email}: ${reason}`,
  });
  res.json({ success: true, message: active ? "Portal access enabled" : "Portal access disabled" });
});

/* ------------------------------------------------------------------ */
/* History                                                             */
/* ------------------------------------------------------------------ */

exports.getHistory = handle(async (req, res) => {
  const supplier = await findSupplierOr404(req.params.id);
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 50, 200);
  const [logs, total] = await Promise.all([
    SupplierAuditLog.find({ supplier: supplier._id })
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    SupplierAuditLog.countDocuments({ supplier: supplier._id }),
  ]);
  res.json({ success: true, data: logs, pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) } });
});

/* ------------------------------------------------------------------ */
/* Dashboard                                                           */
/* ------------------------------------------------------------------ */

// Supplier products waiting for verification before they go on the website catalogue
const productReviewStats = async () => {
  const activeSuppliers = await Supplier.distinct("_id", { isArchived: false });
  const filter = { source: "supplier_portal", "verification.status": "pending", supplier: { $in: activeSuppliers } };
  const [pending, recent] = await Promise.all([
    SupplierProduct.countDocuments(filter),
    SupplierProduct.find(filter)
      .select("productName category images supplier verification.submittedAt")
      .populate("supplier", "supplierCode companyName")
      .sort({ "verification.submittedAt": 1 })
      .limit(6),
  ]);
  return { pending, recent };
};

exports.getDashboard = handle(async (req, res) => {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const in7 = new Date(now.getTime() + 7 * DAY);
  const in30 = new Date(now.getTime() + 30 * DAY);
  const active = { isArchived: false };

  const [
    statusAgg,
    typeAgg,
    archived,
    newThisMonth,
    mine,
    categoryAgg,
    quotationAgg,
    quotationsThisMonth,
    expiringQuotations,
    sampleAgg,
    orderAgg,
    deliveredOrders,
    overdueOrders,
    ratingAgg,
    topRated,
    followUps,
    expiringDocuments,
    expiredDocuments,
    pendingDocuments,
    recentActivity,
    portalTotal,
    portalThisMonth,
    portalAwaitingReview,
    portalRecent,
  ] = await Promise.all([
    Supplier.aggregate([{ $match: active }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Supplier.aggregate([{ $match: active }, { $group: { _id: "$supplierType", count: { $sum: 1 } } }]),
    Supplier.countDocuments({ isArchived: true }),
    Supplier.countDocuments({ ...active, createdAt: { $gte: startOfMonth } }),
    Supplier.countDocuments({ ...active, assignedTo: req.user._id }),
    Supplier.aggregate([
      { $match: active },
      { $unwind: "$capabilities.categories" },
      {
        $group: {
          _id: "$capabilities.categories",
          count: { $sum: 1 },
          verified: { $sum: { $cond: [{ $eq: ["$status", "verified"] }, 1, 0] } },
        },
      },
      { $sort: { count: -1 } },
      { $limit: 10 },
    ]),
    SupplierQuotation.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    SupplierQuotation.countDocuments({ createdAt: { $gte: startOfMonth } }),
    SupplierQuotation.find({ status: { $in: ACTIVE_QUOTATION_STATUSES }, validUntil: { $gte: now, $lte: in7 } })
      .populate("supplier", "supplierCode companyName")
      .sort({ validUntil: 1 })
      .limit(6),
    SupplierSample.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.aggregate([{ $match: { supplier: { $ne: null } } }, { $group: { _id: "$status", count: { $sum: 1 } } }]),
    Order.find({
      supplier: { $ne: null },
      status: DELIVERED,
      "supplierDetails.actualDeliveryDate": { $ne: null },
      "supplierDetails.expectedDeliveryDate": { $ne: null },
    }).select("supplierDetails.actualDeliveryDate supplierDetails.expectedDeliveryDate"),
    Order.countDocuments(overdueFilter(now)),
    Supplier.aggregate([
      { $match: { ...active, "rating.average": { $ne: null } } },
      {
        $group: {
          _id: null,
          average: { $avg: "$rating.average" },
          quality: { $avg: "$rating.breakdown.quality" },
          pricing: { $avg: "$rating.breakdown.pricing" },
          delivery: { $avg: "$rating.breakdown.delivery" },
          communication: { $avg: "$rating.breakdown.communication" },
          documentation: { $avg: "$rating.breakdown.documentation" },
          rated: { $sum: 1 },
        },
      },
    ]),
    Supplier.find({ ...active, "rating.average": { $ne: null } })
      .select("supplierCode companyName status rating")
      .sort({ "rating.average": -1, "rating.count": -1 })
      .limit(5),
    // Open follow-ups: handled by an employee, or (older records) dated within the week
    SupplierActivity.find({ followUpStatus: "pending", $or: [{ handledBy: { $ne: null } }, { followUpDate: { $lte: in7 } }] })
      .populate("supplier", "supplierCode companyName isArchived")
      .populate("createdBy", USER_FIELDS)
      .populate("handledBy", USER_FIELDS)
      .sort({ followUpDate: 1, activityDate: 1 })
      .limit(10),
    SupplierDocument.find({ expiryDate: { $gte: now, $lte: in30 }, reviewStatus: { $ne: "rejected" } })
      .populate("supplier", "supplierCode companyName")
      .sort({ expiryDate: 1 })
      .limit(6),
    SupplierDocument.countDocuments({ expiryDate: { $lt: now }, reviewStatus: { $ne: "rejected" } }),
    SupplierDocument.countDocuments({ reviewStatus: "pending" }),
    SupplierAuditLog.find({ supplier: { $ne: null } })
      .populate("supplier", "supplierCode companyName")
      .sort({ createdAt: -1 })
      .limit(12),
    Supplier.countDocuments({ ...active, registrationChannel: "supplier_portal" }),
    Supplier.countDocuments({ ...active, registrationChannel: "supplier_portal", createdAt: { $gte: startOfMonth } }),
    Supplier.countDocuments({ ...active, "portal.account": { $ne: null }, status: "under_review", "portal.submittedForReviewAt": { $ne: null } }),
    Supplier.find({ ...active, registrationChannel: "supplier_portal" })
      .select("supplierCode companyName status country city portal.profileCompletion portal.submittedForReviewAt createdAt")
      .sort({ createdAt: -1 })
      .limit(6),
  ]);

  const toMap = (agg) => agg.reduce((m, r) => ({ ...m, [r._id]: r.count }), {});
  const statusCounts = toMap(statusAgg);
  const total = statusAgg.reduce((s, r) => s + r.count, 0);
  const onTime = deliveredOrders.filter((o) => o.supplierDetails.actualDeliveryDate <= o.supplierDetails.expectedDeliveryDate).length;
  const orderCounts = toMap(orderAgg);
  const activeOrders = Object.entries(orderCounts)
    .filter(([s]) => s !== DELIVERED)
    .reduce((sum, [, c]) => sum + c, 0);
  const quotationCounts = toMap(quotationAgg);

  res.json({
    success: true,
    data: {
      suppliers: {
        total,
        archived,
        newThisMonth,
        assignedToMe: mine,
        byStatus: statusCounts,
        byType: toMap(typeAgg),
      },
      categories: categoryAgg.map((c) => ({ category: c._id, count: c.count, verified: c.verified })),
      quotations: {
        byStatus: quotationCounts,
        total: Object.values(quotationCounts).reduce((a, b) => a + b, 0),
        pending: ACTIVE_QUOTATION_STATUSES.reduce((s, k) => s + (quotationCounts[k] || 0), 0),
        receivedThisMonth: quotationsThisMonth,
        expiringSoon: expiringQuotations,
      },
      samples: { byStatus: toMap(sampleAgg) },
      orders: {
        byStatus: orderCounts,
        active: activeOrders,
        overdue: overdueOrders,
        delivered: deliveredOrders.length,
        onTimeRate: deliveredOrders.length ? Math.round((onTime / deliveredOrders.length) * 100) : null,
      },
      performance: {
        ...(ratingAgg[0] || { average: null, rated: 0 }),
        topRated,
      },
      followUps: followUps.filter((f) => f.supplier && !f.supplier.isArchived),
      documents: { expiringSoon: expiringDocuments, expired: expiredDocuments, pendingReview: pendingDocuments },
      portal: { total: portalTotal, newThisMonth: portalThisMonth, awaitingReview: portalAwaitingReview, recent: portalRecent },
      subscriptions: await subscriptionStats(),
      productReviews: await productReviewStats(),
      recentActivity,
    },
  });
});

/* ------------------------------------------------------------------ */
/* CSV export                                                          */
/* ------------------------------------------------------------------ */

const csvCell = (v) => {
  if (v === undefined || v === null) return "";
  let s = Array.isArray(v) ? v.join("; ") : v instanceof Date ? v.toISOString().slice(0, 10) : String(v);
  // Neutralise spreadsheet formula injection
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

exports.exportSuppliers = handle(async (req, res) => {
  const filter = await buildListFilter(req);
  const suppliers = await Supplier.find(filter)
    .populate("assignedTo", USER_FIELDS)
    .sort(SORTS[req.query.sort] || SORTS.name)
    .limit(5000);

  const header = [
    "Supplier ID", "Company name", "Chinese name", "Type", "Status", "Country", "Province", "City",
    "Categories", "Main products", "Primary contact", "Phone", "Email", "WeChat", "Website",
    "Currency", "Payment terms", "Lead time (days)", "Incoterms", "Rating", "Evaluations",
    "Assigned to", "Lead source", "Registered via", "Plan", "Plan ends", "Archived", "Created",
  ];
  const rows = suppliers.map((s) => {
    const c = s.primaryContact || {};
    return [
      s.supplierCode, s.companyName, s.companyNameChinese, s.supplierType, s.status, s.country, s.province, s.city,
      s.capabilities?.categories, s.capabilities?.mainProducts, c.name, c.phone, c.email, c.wechatId, s.website,
      s.commercial?.currency, s.commercial?.paymentTerms, s.commercial?.leadTimeDays, s.commercial?.incoterms,
      s.rating?.average, s.rating?.count, s.assignedTo ? adminName(s.assignedTo) : "", s.leadSource,
      s.registrationChannel === "supplier_portal" ? "Supplier portal" : "Admin panel",
      getPlan(resolveSubscription(s).plan).shortName, resolveSubscription(s).currentPeriodEnd,
      s.isArchived ? "Yes" : "No", s.createdAt,
    ].map(csvCell).join(",");
  });

  await logAudit(req, {
    action: "exported",
    entityType: "export",
    summary: `Exported ${suppliers.length} supplier record${suppliers.length === 1 ? "" : "s"} to CSV`,
  });

  const filename = `suppliers-${new Date().toISOString().slice(0, 10)}.csv`;
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", `attachment; filename="${filename}"`);
  // BOM so Excel opens Chinese characters correctly
  res.send("﻿" + [header.map(csvCell).join(","), ...rows].join("\r\n"));
});
