const mongoose = require("mongoose");
const path = require("path");
const crypto = require("crypto");
const Supplier = require("../models/Supplier");
const Product = require("../models/Product");
const SupplierProduct = require("../models/SupplierProduct");
const SupplierDocument = require("../models/SupplierDocument");
const SupplierQuotation = require("../models/SupplierQuotation");
const SupplierSample = require("../models/SupplierSample");
const Order = require("../models/Order");
const SupplierEvaluation = require("../models/SupplierEvaluation");
const SupplierActivity = require("../models/SupplierActivity");
const Admin = require("../models/Admin");
const { cloudinary } = require("../config/cloudinary");
const { EVALUATION_MEASURES } = require("../utils/supplierConstants");
const { HttpError, handle, escapeRegex, pick, diffChanges, toPlain, logAudit } = require("../utils/supplierHelpers");
const { SUPPLIER_EDITABLE_FIELDS, sanitizeSupplierProduct, assertRequired, prepareBulkRows } = require("../utils/supplierProductFields");

const USER_FIELDS = "firstName lastName email";
const HANDLER_FIELDS = "firstName lastName email role department";
const SUPPLIER_SUMMARY = "supplierCode companyName companyNameChinese status supplierType province city rating isArchived";

/* ------------------------------------------------------------------ */
/* Shared helpers                                                      */
/* ------------------------------------------------------------------ */

const loadSupplier = async (id, { writable = false } = {}) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Supplier not found");
  const supplier = await Supplier.findById(id).select("supplierCode companyName isArchived status");
  if (!supplier) throw new HttpError(404, "Supplier not found");
  if (writable && supplier.isArchived) {
    throw new HttpError(400, "Archived suppliers are read-only. Restore the supplier to make changes.");
  }
  return supplier;
};

const loadRecord = async (Model, supplierId, recordId, label) => {
  if (!mongoose.isValidObjectId(recordId)) throw new HttpError(404, `${label} not found`);
  const doc = await Model.findOne({ _id: recordId, supplier: supplierId });
  if (!doc) throw new HttpError(404, `${label} not found`);
  return doc;
};

// Empty strings from forms must not be cast into ObjectIds / Dates / Numbers
const blankToNull = (data, keys) => {
  keys.forEach((k) => {
    if (k in data && (data[k] === "" || data[k] === undefined)) data[k] = null;
  });
  return data;
};

const recomputeNextFollowUp = async (supplierId) => {
  const next = await SupplierActivity.findOne({ supplier: supplierId, followUpStatus: "pending", followUpDate: { $ne: null } })
    .sort({ followUpDate: 1 })
    .select("followUpDate");
  await Supplier.updateOne({ _id: supplierId }, { $set: { nextFollowUpDate: next ? next.followUpDate : null } });
};

const recomputeRating = async (supplierId) => {
  const evaluations = await SupplierEvaluation.find({ supplier: supplierId }).select("scores overallScore evaluationDate recommendation createdAt");
  const avg = (vals) => {
    const v = vals.filter((x) => typeof x === "number");
    return v.length ? Math.round((v.reduce((a, b) => a + b, 0) / v.length) * 10) / 10 : null;
  };
  const breakdown = {};
  EVALUATION_MEASURES.forEach((m) => {
    breakdown[m] = avg(evaluations.map((e) => e.scores?.[m]?.score));
  });
  const last = evaluations.reduce((d, e) => (!d || e.evaluationDate > d ? e.evaluationDate : d), null);
  const latestRec = evaluations
    .filter((e) => e.recommendation)
    .sort((a, b) => b.evaluationDate - a.evaluationDate || b.createdAt - a.createdAt)[0];
  await Supplier.updateOne(
    { _id: supplierId },
    {
      $set: {
        "rating.average": avg(evaluations.map((e) => e.overallScore)),
        "rating.count": evaluations.length,
        "rating.lastEvaluatedAt": last,
        "rating.breakdown": breakdown,
        "rating.recommendation": latestRec?.recommendation || "",
      },
    }
  );
};

/**
 * Builds list/create/update/remove handlers for a supplier sub-record.
 * Every write is recorded in the supplier audit trail.
 */
const makeRecordHandlers = ({ Model, entityType, label, fields, refFields = [], populate = [], sort, describe, beforeSave, afterChange, sanitize }) => {
  // Works for both queries and documents (document.populate returns a promise)
  const applyPopulate = (target) => (populate.length ? target.populate(populate) : target);

  const prepare = sanitize || ((body) => blankToNull(pick(body, fields), refFields));

  return {
    list: handle(async (req, res) => {
      const supplier = await loadSupplier(req.params.id);
      const items = await applyPopulate(Model.find({ supplier: supplier._id }).sort(sort));
      res.json({ success: true, data: items });
    }),

    create: handle(async (req, res) => {
      const supplier = await loadSupplier(req.params.id, { writable: true });
      const doc = new Model({ ...prepare(req.body), supplier: supplier._id, createdBy: req.user._id, updatedBy: req.user._id });
      if (beforeSave) await beforeSave(doc, { req, isNew: true });
      await doc.save();
      await logAudit(req, {
        supplier: supplier._id,
        action: `${entityType}_created`,
        entityType,
        entityId: doc._id,
        summary: `Added ${label}: ${describe(doc)}`,
      });
      if (afterChange) await afterChange(supplier._id);
      await applyPopulate(doc);
      res.status(201).json({ success: true, data: doc, message: `${label[0].toUpperCase()}${label.slice(1)} added` });
    }),

    update: handle(async (req, res) => {
      const supplier = await loadSupplier(req.params.id, { writable: true });
      const doc = await loadRecord(Model, supplier._id, req.params.recordId, label);
      const data = prepare(req.body);
      const before = toPlain(doc);
      doc.set(data);
      if (doc.schema.path("updatedBy")) doc.updatedBy = req.user._id;
      if (beforeSave) await beforeSave(doc, { req, isNew: false, before });
      await doc.save();
      const changes = diffChanges(before, toPlain(doc), Object.keys(data));
      if (changes.length) {
        await logAudit(req, {
          supplier: supplier._id,
          action: `${entityType}_updated`,
          entityType,
          entityId: doc._id,
          summary: `Updated ${label}: ${describe(doc)}`,
          changes,
        });
      }
      if (afterChange) await afterChange(supplier._id);
      await applyPopulate(doc);
      res.json({ success: true, data: doc, message: `${label[0].toUpperCase()}${label.slice(1)} updated` });
    }),

    remove: handle(async (req, res) => {
      const supplier = await loadSupplier(req.params.id, { writable: true });
      const doc = await loadRecord(Model, supplier._id, req.params.recordId, label);
      await doc.deleteOne();
      await logAudit(req, {
        supplier: supplier._id,
        action: `${entityType}_deleted`,
        entityType,
        entityId: doc._id,
        summary: `Deleted ${label}: ${describe(doc)}`,
      });
      if (afterChange) await afterChange(supplier._id);
      res.json({ success: true, message: `${label[0].toUpperCase()}${label.slice(1)} deleted` });
    }),
  };
};

/* ------------------------------------------------------------------ */
/* Products & capabilities                                             */
/* ------------------------------------------------------------------ */

// The team can edit everything a supplier can (except their own "featured" choice),
// plus the internal preferred flag and images.
const ADMIN_PRODUCT_FIELDS = [
  ...SUPPLIER_EDITABLE_FIELDS.filter((k) => k !== "isFeatured"),
  "isPreferred",
  "images",
];

exports.products = makeRecordHandlers({
  Model: SupplierProduct,
  entityType: "product",
  label: "product",
  sanitize: (body) => {
    const data = sanitizeSupplierProduct(body, ADMIN_PRODUCT_FIELDS);
    if ("product" in body) {
      if (body.product && !mongoose.isValidObjectId(body.product)) throw new HttpError(400, "Invalid catalogue product");
      data.product = body.product || null;
    }
    return data;
  },
  populate: [
    { path: "product", select: "productName slug category subCategory status images" },
    { path: "verification.reviewedBy", select: "firstName lastName email" },
  ],
  sort: { isPreferred: -1, productName: 1 },
  describe: (d) => d.productName,
  beforeSave: async (doc) => {
    // A product linked to the catalogue borrows its listing details where the form left them empty
    if (doc.product && (!doc.productName || !doc.category || !doc.subCategory || !doc.shortDescription)) {
      const p = await Product.findById(doc.product).select("productName category subCategory shortDescription");
      if (!p) throw new HttpError(400, "Linked catalogue product not found");
      ["productName", "category", "subCategory", "shortDescription"].forEach((k) => {
        if (!doc[k]) doc[k] = p[k];
      });
    }
    assertRequired(toPlain(doc));
  },
});

// Bulk upload from the admin panel (Excel / CSV). Every row is checked; valid rows are saved,
// the others come back with their spreadsheet row number and the reason.
const ADMIN_BULK_MAX_ROWS = 500;
exports.bulkCreateProducts = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id, { writable: true });
  const rows = Array.isArray(req.body.rows) ? req.body.rows : [];
  if (!rows.length) throw new HttpError(400, "No products found in the file");
  if (rows.length > ADMIN_BULK_MAX_ROWS) throw new HttpError(400, `Upload up to ${ADMIN_BULK_MAX_ROWS} products at a time`);

  const existing = await SupplierProduct.find({ supplier: supplier._id }).select("productName modelNumber").lean();
  const { valid, errors } = prepareBulkRows(rows, { allowed: ADMIN_PRODUCT_FIELDS, existing });

  let created = 0;
  if (valid.length) {
    const docs = valid.map(({ data }) => ({ ...data, supplier: supplier._id, source: "admin", createdBy: req.user._id, updatedBy: req.user._id }));
    try {
      created = (await SupplierProduct.insertMany(docs, { ordered: false })).length;
    } catch (error) {
      // With ordered:false the good rows are still saved; report the rows that failed
      created = error.insertedDocs?.length ?? error.result?.insertedCount ?? 0;
      (error.writeErrors || []).forEach((w) => {
        const i = w.index ?? w.err?.index;
        errors.push({ line: valid[i]?.line ?? 0, message: w.errmsg || w.err?.errmsg || "Could not be saved" });
      });
      if (!error.writeErrors) throw error;
    }
  }
  errors.sort((a, b) => a.line - b.line);

  if (created) {
    await logAudit(req, {
      supplier: supplier._id,
      action: "product_created",
      entityType: "product",
      entityId: supplier._id,
      summary: `Bulk-uploaded ${created} product${created > 1 ? "s" : ""}`,
    });
  }
  res.status(created ? 201 : 400).json({
    success: created > 0,
    message: created
      ? `${created} product${created > 1 ? "s" : ""} added${errors.length ? `, ${errors.length} row${errors.length > 1 ? "s" : ""} not saved` : ""}`
      : "None of the rows could be imported. Check the errors and try again.",
    data: { created, skipped: 0, errors },
  });
});

/* ------------------------------------------------------------------ */
/* Quotations                                                          */
/* ------------------------------------------------------------------ */

const REVISION_FIELDS = SupplierQuotation.REVISION_FIELDS;

exports.quotations = makeRecordHandlers({
  Model: SupplierQuotation,
  entityType: "quotation",
  label: "quotation",
  fields: [
    "quotationNumber", "rfqReference", "product", "productName", "specifications", "sourcingRequest",
    "currency", "unitPrice", "usdRate", "unit", "moq", "priceBreaks", "leadTimeDays", "paymentTerms",
    "incoterm", "portOfLoading", "packaging", "toolingCost", "sampleAvailable", "sampleCost",
    "sampleLeadTimeDays", "shippingAssumptions", "exclusions", "notes", "quotationDate", "validUntil",
    "status", "statusReason",
  ],
  refFields: [
    "product", "sourcingRequest", "moq", "leadTimeDays", "toolingCost", "sampleCost", "sampleLeadTimeDays",
    "validUntil", "usdRate",
  ],
  populate: [
    { path: "product", select: "productName slug category" },
    { path: "createdBy", select: USER_FIELDS },
    { path: "revisions.changedBy", select: USER_FIELDS },
  ],
  sort: { quotationDate: -1, createdAt: -1 },
  describe: (d) => `${d.productName} @ ${d.currency} ${d.unitPrice}`,
  beforeSave: async (doc, { req, isNew, before }) => {
    if (doc.currency === "USD") doc.usdRate = 1;
    if (Array.isArray(doc.priceBreaks)) doc.priceBreaks.sort((a, b) => a.minQty - b.minQty);
    if (isNew || !before) return;
    // Keep a revision history whenever the commercial terms of the offer change
    const changed = REVISION_FIELDS.filter(
      (f) => JSON.stringify(before[f] ?? null) !== JSON.stringify(toPlain(doc)[f] ?? null)
    );
    if (changed.length) {
      const snapshot = {};
      REVISION_FIELDS.forEach((f) => (snapshot[f] = before[f] ?? null));
      doc.revisions.push({
        revisionNumber: before.revisionNumber || 1,
        snapshot,
        note: String(req.body.revisionNote || "").trim(),
        changedBy: req.user._id,
        changedAt: new Date(),
      });
      doc.revisionNumber = (before.revisionNumber || 1) + 1;
    }
  },
});

/* ------------------------------------------------------------------ */
/* Samples                                                             */
/* ------------------------------------------------------------------ */

exports.samples = makeRecordHandlers({
  Model: SupplierSample,
  entityType: "sample",
  label: "sample",
  fields: [
    "quotation", "productName", "description", "quantity", "requestDate", "cost", "currency", "paidBy",
    "courier", "trackingNumber", "dispatchedDate", "receivedDate", "status", "inspection", "feedback",
  ],
  refFields: ["quotation", "cost", "dispatchedDate", "receivedDate"],
  populate: [
    { path: "quotation", select: "productName unitPrice currency quotationNumber" },
    { path: "inspection.inspectedBy", select: USER_FIELDS },
  ],
  sort: { requestDate: -1 },
  describe: (d) => `${d.productName} (${d.status.replace(/_/g, " ")})`,
  beforeSave: async (doc, { req, before }) => {
    if (doc.status === "in_transit" && !doc.dispatchedDate) doc.dispatchedDate = new Date();
    if (["received", "approved", "rejected"].includes(doc.status) && !doc.receivedDate) doc.receivedDate = new Date();
    const result = doc.inspection?.result;
    if (result && result !== "pending" && result !== before?.inspection?.result) {
      doc.inspection.inspectedBy = req.user._id;
      doc.inspection.inspectedAt = new Date();
    }
  },
});

/* ------------------------------------------------------------------ */
/* Orders                                                              */
/* ------------------------------------------------------------------ */

// Orders are customer orders (Order model) linked to this supplier from the admin Orders page.
// They are created, linked and edited there (PATCH /api/orders/:id/supplier); this list is read-only.
exports.listSupplierOrders = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id);
  const orders = await Order.find({ supplier: supplier._id })
    .select("orderNumber userId items totalQuantity totalAmount status shipperInfo.name supplier supplierDetails createdAt updatedAt")
    .populate("userId", "firstName lastName email")
    .populate("items.productId", "productName slug")
    .sort({ createdAt: -1 });
  res.json({ success: true, data: orders });
});

/* ------------------------------------------------------------------ */
/* Communication / activities                                          */
/* ------------------------------------------------------------------ */

exports.activities = makeRecordHandlers({
  Model: SupplierActivity,
  entityType: "activity",
  label: "activity",
  fields: ["type", "subject", "notes", "contactName", "activityDate", "handledBy", "followUpDate", "followUpStatus"],
  refFields: ["followUpDate", "handledBy"],
  populate: [
    { path: "createdBy", select: USER_FIELDS },
    { path: "handledBy", select: HANDLER_FIELDS },
    { path: "completedBy", select: USER_FIELDS },
  ],
  sort: { activityDate: -1, createdAt: -1 },
  describe: (d) => `${d.type.replace(/_/g, " ")} – ${d.subject}`,
  beforeSave: async (doc, { req, before }) => {
    if (doc.handledBy && String(doc.handledBy) !== String(before?.handledBy || "")) {
      const handler = mongoose.isValidObjectId(doc.handledBy) && (await Admin.findOne({ _id: doc.handledBy, isActive: true }).select("_id"));
      if (!handler) throw new HttpError(400, "Choose an active employee to handle this");
      // Handing it to someone new re-opens it for them
      if (before) doc.followUpStatus = "pending";
    }
    if (doc.followUpStatus === "done" && !doc.completedAt) {
      doc.completedAt = new Date();
      doc.completedBy = req.user._id;
    }
    if (doc.followUpStatus !== "done") {
      doc.completedAt = undefined;
      doc.completedBy = undefined;
      doc.completionNote = "";
    }
  },
  afterChange: recomputeNextFollowUp,
});

// Marks a follow-up done, with an optional note on the outcome
const completeActivity = async (req, doc) => {
  if (doc.followUpStatus !== "pending") throw new HttpError(400, "This follow-up is not open");
  doc.followUpStatus = "done";
  doc.completedAt = new Date();
  doc.completedBy = req.user._id;
  doc.completionNote = String(req.body?.note || "").trim().slice(0, 1000);
  await doc.save();
  await logAudit(req, {
    supplier: doc.supplier,
    action: "followup_completed",
    entityType: "activity",
    entityId: doc._id,
    summary: `Completed follow-up: ${doc.subject}${doc.completionNote ? ` – ${doc.completionNote}` : ""}`,
  });
  await recomputeNextFollowUp(doc.supplier);
  await doc.populate([
    { path: "createdBy", select: USER_FIELDS },
    { path: "completedBy", select: USER_FIELDS },
    { path: "handledBy", select: HANDLER_FIELDS },
  ]);
  return doc;
};

/**
 * Supplier follow-ups handled by the signed-in employee (their dashboard).
 * Needs no supplier permission: staff only ever see their own items.
 */
exports.myFollowUps = handle(async (req, res) => {
  const status = req.query.status === "done" ? "done" : "pending";
  const items = await SupplierActivity.find({ handledBy: req.user._id, followUpStatus: status })
    .populate("supplier", "supplierCode companyName isArchived")
    .populate("createdBy", USER_FIELDS)
    .populate("completedBy", USER_FIELDS)
    .sort(status === "done" ? { completedAt: -1 } : { activityDate: 1 })
    .limit(status === "done" ? 20 : 100);
  res.json({ success: true, data: items.filter((a) => a.supplier && !a.supplier.isArchived) });
});

exports.completeMyFollowUp = handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.recordId)) throw new HttpError(404, "Follow-up not found");
  const doc = await SupplierActivity.findById(req.params.recordId);
  if (!doc) throw new HttpError(404, "Follow-up not found");
  const isHandler = doc.handledBy && String(doc.handledBy) === String(req.user._id);
  if (!isHandler && req.user.role !== "main_admin") throw new HttpError(403, "Only the person handling this follow-up can complete it");
  await loadSupplier(doc.supplier, { writable: true });
  await completeActivity(req, doc);
  res.json({ success: true, data: doc, message: "Follow-up completed" });
});

exports.completeFollowUp = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id, { writable: true });
  const doc = await loadRecord(SupplierActivity, supplier._id, req.params.recordId, "Activity");
  await completeActivity(req, doc);
  res.json({ success: true, data: doc, message: "Follow-up completed" });
});

/* ------------------------------------------------------------------ */
/* Evaluations                                                         */
/* ------------------------------------------------------------------ */

const evaluationHandlers = makeRecordHandlers({
  Model: SupplierEvaluation,
  entityType: "evaluation",
  label: "evaluation",
  fields: ["evaluationDate", "period", "relatedOrder", "scores", "summary", "recommendation"],
  refFields: ["relatedOrder"],
  populate: [
    { path: "evaluatedBy", select: USER_FIELDS },
    { path: "relatedOrder", select: "orderNumber supplierDetails.poNumber" },
  ],
  sort: { evaluationDate: -1 },
  describe: (d) => `overall ${d.overallScore ?? "n/a"}${d.period ? ` (${d.period})` : ""}`,
  beforeSave: async (doc, { req, isNew }) => {
    if (isNew) doc.evaluatedBy = req.user._id;
    EVALUATION_MEASURES.forEach((m) => {
      const s = doc.scores?.[m]?.score;
      if (s === "" || s === 0) doc.scores[m].score = null;
    });
    const scored = EVALUATION_MEASURES.filter((m) => typeof doc.scores?.[m]?.score === "number");
    if (!scored.length) throw new HttpError(400, "Score at least one measure. Leave a measure blank only when there is not enough evidence.");
  },
  afterChange: recomputeRating,
});
exports.evaluations = evaluationHandlers;

/* ------------------------------------------------------------------ */
/* Documents (private storage)                                         */
/* ------------------------------------------------------------------ */

const DOC_FIELDS = ["documentType", "documentTypeOther", "title", "documentNumber", "issuingAuthority", "issueDate", "expiryDate", "notes"];
const REVIEW_RESET_FIELDS = ["documentType", "documentNumber", "issueDate", "expiryDate"];

exports.ALLOWED_DOCUMENT_TYPES = {
  "application/pdf": "pdf",
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
};

const uploadPrivate = (file, supplierCode) =>
  new Promise((resolve, reject) => {
    const ext = exports.ALLOWED_DOCUMENT_TYPES[file.mimetype];
    // PDFs and images are "image" resources on Cloudinary; office files are "raw"
    const resourceType = ["pdf", "jpg", "png", "webp"].includes(ext) ? "image" : "raw";
    const id = `${supplierCode || "supplier"}_${Date.now()}_${crypto.randomBytes(4).toString("hex")}`;
    const stream = cloudinary.uploader.upload_stream(
      {
        folder: "supplier-documents",
        type: "private",
        resource_type: resourceType,
        public_id: resourceType === "raw" ? `${id}.${ext}` : id,
      },
      (error, result) => (error ? reject(error) : resolve({ result, resourceType, ext }))
    );
    stream.end(file.buffer);
  });

exports.uploadPrivate = uploadPrivate;

const docPopulate = [
  { path: "uploadedBy", select: USER_FIELDS },
  { path: "reviewedBy", select: USER_FIELDS },
  { path: "product", select: "productName" },
];

exports.listDocuments = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id);
  const docs = await SupplierDocument.find({ supplier: supplier._id }).populate(docPopulate).sort({ createdAt: -1 });
  res.json({ success: true, data: docs });
});

exports.uploadDocument = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id, { writable: true });
  if (!req.file) throw new HttpError(400, "Please choose a file to upload");

  const data = blankToNull(pick(req.body, DOC_FIELDS), ["issueDate", "expiryDate"]);
  if (!data.title) data.title = path.parse(req.file.originalname).name;
  // Optional link to one of this supplier's products (product certificates, test reports)
  data.product = null;
  if (req.body.product && mongoose.isValidObjectId(req.body.product)) {
    const owned = await SupplierProduct.exists({ _id: req.body.product, supplier: supplier._id });
    if (owned) data.product = owned._id;
  }

  let uploaded;
  try {
    uploaded = await uploadPrivate(req.file, supplier.supplierCode);
  } catch (error) {
    console.error("Supplier document upload failed:", error.message);
    throw new HttpError(502, "File storage is unavailable. Please try again.");
  }

  let doc;
  try {
    doc = await SupplierDocument.create({
      ...data,
      supplier: supplier._id,
      file: {
        publicId: uploaded.result.public_id,
        resourceType: uploaded.resourceType,
        format: uploaded.result.format || uploaded.ext,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
      },
      uploadedBy: req.user._id,
    });
  } catch (error) {
    // Do not leave orphaned files in storage when the record cannot be saved
    cloudinary.uploader
      .destroy(uploaded.result.public_id, { type: "private", resource_type: uploaded.resourceType })
      .catch(() => {});
    throw error;
  }

  await logAudit(req, {
    supplier: supplier._id,
    action: "document_uploaded",
    entityType: "document",
    entityId: doc._id,
    summary: `Uploaded document: ${doc.title}`,
  });
  await doc.populate(docPopulate);
  res.status(201).json({ success: true, data: doc, message: "Document uploaded" });
});

exports.updateDocument = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id, { writable: true });
  const doc = await loadRecord(SupplierDocument, supplier._id, req.params.recordId, "Document");
  const data = blankToNull(pick(req.body, DOC_FIELDS), ["issueDate", "expiryDate"]);
  const before = toPlain(doc);
  doc.set(data);
  const changes = diffChanges(before, toPlain(doc), Object.keys(data));

  // Approved documents go back to review if their key details change
  let reset = false;
  if (doc.reviewStatus === "approved" && changes.some((c) => REVIEW_RESET_FIELDS.includes(c.field))) {
    doc.reviewStatus = "pending";
    doc.reviewerNotes = "Details changed after approval – needs review again";
    reset = true;
  }
  await doc.save();
  if (changes.length) {
    await logAudit(req, {
      supplier: supplier._id,
      action: "document_updated",
      entityType: "document",
      entityId: doc._id,
      summary: `Updated document: ${doc.title}${reset ? " (review reset to pending)" : ""}`,
      changes,
    });
  }
  await doc.populate(docPopulate);
  res.json({ success: true, data: doc, message: reset ? "Document updated and sent back for review" : "Document updated" });
});

exports.reviewDocument = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id, { writable: true });
  const doc = await loadRecord(SupplierDocument, supplier._id, req.params.recordId, "Document");
  const { reviewStatus, reviewerNotes = "" } = req.body;
  if (!["pending", "approved", "rejected"].includes(reviewStatus)) throw new HttpError(400, "Invalid review status");
  if (reviewStatus === "rejected" && !String(reviewerNotes).trim()) {
    throw new HttpError(400, "Please add a note explaining why the document was rejected");
  }
  const from = doc.reviewStatus;
  doc.reviewStatus = reviewStatus;
  doc.reviewerNotes = String(reviewerNotes).trim();
  doc.reviewedBy = req.user._id;
  doc.reviewedAt = new Date();
  await doc.save();
  await logAudit(req, {
    supplier: supplier._id,
    action: "document_reviewed",
    entityType: "document",
    entityId: doc._id,
    summary: `Document "${doc.title}" marked ${reviewStatus}${doc.reviewerNotes ? ` – ${doc.reviewerNotes}` : ""}`,
    changes: [{ field: "reviewStatus", from, to: reviewStatus }],
  });
  await doc.populate(docPopulate);
  res.json({ success: true, data: doc, message: `Document ${reviewStatus}` });
});

// Returns a signed link that stops working after a few minutes.
exports.getDocumentLink = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id);
  const doc = await loadRecord(SupplierDocument, supplier._id, req.params.recordId, "Document");
  const download = req.query.download === "true";
  const expiresAt = Math.floor(Date.now() / 1000) + 5 * 60;
  const isRaw = doc.file.resourceType === "raw";
  const url = cloudinary.utils.private_download_url(doc.file.publicId, isRaw ? "" : doc.file.format, {
    resource_type: doc.file.resourceType || "image",
    type: "private",
    expires_at: expiresAt,
    attachment: download,
  });
  await logAudit(req, {
    supplier: supplier._id,
    action: "document_accessed",
    entityType: "document",
    entityId: doc._id,
    summary: `${download ? "Downloaded" : "Viewed"} document: ${doc.title}`,
  });
  res.json({ success: true, data: { url, expiresAt: new Date(expiresAt * 1000) } });
});

exports.deleteDocument = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id, { writable: true });
  const doc = await loadRecord(SupplierDocument, supplier._id, req.params.recordId, "Document");
  try {
    await cloudinary.uploader.destroy(doc.file.publicId, { type: "private", resource_type: doc.file.resourceType || "image" });
  } catch (error) {
    console.error("Cloudinary destroy failed:", error.message);
  }
  await doc.deleteOne();
  await logAudit(req, {
    supplier: supplier._id,
    action: "document_deleted",
    entityType: "document",
    entityId: doc._id,
    summary: `Deleted document: ${doc.title}`,
  });
  res.json({ success: true, message: "Document deleted" });
});

/* ------------------------------------------------------------------ */
/* Cross-supplier lists                                                */
/* ------------------------------------------------------------------ */

const paginate = (req, max = 100) => {
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 25, 1), max);
  return { page, limit, skip: (page - 1) * limit };
};

const pageMeta = (page, limit, total) => ({ page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) });

exports.listAllQuotations = handle(async (req, res) => {
  const { search, status, supplier, group, validity } = req.query;
  const filter = {};
  if (status) filter.status = { $in: String(status).split(",") };
  if (supplier && mongoose.isValidObjectId(supplier)) filter.supplier = supplier;
  if (group) {
    filter.$or = [{ rfqReference: group }, { rfqReference: "", productName: { $regex: `^${escapeRegex(group)}$`, $options: "i" } }];
  }
  if (validity === "valid") filter.$and = [{ $or: [{ validUntil: null }, { validUntil: { $gte: new Date() } }] }];
  if (validity === "expired") filter.validUntil = { $lt: new Date() };
  if (search && String(search).trim()) {
    const rx = { $regex: escapeRegex(String(search).trim()), $options: "i" };
    const supplierIds = await Supplier.distinct("_id", { $or: [{ companyName: rx }, { supplierCode: rx }] });
    filter.$and = [
      ...(filter.$and || []),
      { $or: [{ productName: rx }, { rfqReference: rx }, { quotationNumber: rx }, { supplier: { $in: supplierIds } }] },
    ];
  }
  const { page, limit, skip } = paginate(req, 200);
  const [items, total] = await Promise.all([
    SupplierQuotation.find(filter)
      .populate("supplier", SUPPLIER_SUMMARY)
      .sort({ quotationDate: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit),
    SupplierQuotation.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, pagination: pageMeta(page, limit, total) });
});

// Requirements that have quotations from 2+ suppliers are the natural comparison sets.
exports.listQuotationGroups = handle(async (req, res) => {
  const groups = await SupplierQuotation.aggregate([
    { $match: { status: { $ne: "rejected" } } },
    {
      $group: {
        _id: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$rfqReference", ""] } }, 0] }, "$rfqReference", { $toLower: "$productName" }] },
        label: { $first: { $cond: [{ $gt: [{ $strLenCP: { $ifNull: ["$rfqReference", ""] } }, 0] }, "$rfqReference", "$productName"] } },
        isRfq: { $first: { $gt: [{ $strLenCP: { $ifNull: ["$rfqReference", ""] } }, 0] } },
        quotations: { $sum: 1 },
        suppliers: { $addToSet: "$supplier" },
        latest: { $max: "$quotationDate" },
      },
    },
    { $project: { _id: 0, key: "$label", isRfq: 1, quotations: 1, supplierCount: { $size: "$suppliers" }, latest: 1 } },
    { $sort: { latest: -1 } },
    { $limit: 100 },
  ]);
  res.json({ success: true, data: groups });
});

exports.compareQuotations = handle(async (req, res) => {
  const ids = String(req.query.ids || "")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => mongoose.isValidObjectId(s));
  if (ids.length < 2) throw new HttpError(400, "Select at least two quotations to compare");
  if (ids.length > 8) throw new HttpError(400, "Compare up to 8 quotations at a time");

  const quotations = await SupplierQuotation.find({ _id: { $in: ids } })
    .populate("supplier", SUPPLIER_SUMMARY)
    .populate("product", "productName slug");

  const currencies = [...new Set(quotations.map((q) => q.currency))];
  const incoterms = [...new Set(quotations.map((q) => q.incoterm || "Not specified"))];
  const missingRates = quotations.filter((q) => q.currency !== "USD" && !q.usdRate).map((q) => String(q._id));

  const warnings = [];
  if (currencies.length > 1) {
    warnings.push(`Offers are in different currencies (${currencies.join(", ")}). Prices are converted to USD using the exchange rate saved on each quotation.`);
  }
  if (missingRates.length) warnings.push(`${missingRates.length} quotation(s) have no USD exchange rate, so their prices cannot be normalised.`);
  if (incoterms.length > 1) {
    warnings.push(`Trade terms differ (${incoterms.join(", ")}). An EXW price is not directly comparable with an FOB or CIF price – add the missing freight and handling costs before deciding.`);
  }
  if (quotations.some((q) => q.validUntil && q.validUntil < new Date())) warnings.push("One or more quotations have expired.");

  res.json({
    success: true,
    data: { quotations: quotations.sort((a, b) => ids.indexOf(String(a._id)) - ids.indexOf(String(b._id))), warnings },
  });
});

exports.listAllSamples = handle(async (req, res) => {
  const { status, search } = req.query;
  const filter = {};
  if (status) filter.status = { $in: String(status).split(",") };
  if (search && String(search).trim()) {
    const rx = { $regex: escapeRegex(String(search).trim()), $options: "i" };
    const supplierIds = await Supplier.distinct("_id", { $or: [{ companyName: rx }, { supplierCode: rx }] });
    filter.$or = [{ productName: rx }, { trackingNumber: rx }, { supplier: { $in: supplierIds } }];
  }
  const { page, limit, skip } = paginate(req);
  const [items, total, counts] = await Promise.all([
    SupplierSample.find(filter).populate("supplier", SUPPLIER_SUMMARY).sort({ requestDate: -1 }).skip(skip).limit(limit),
    SupplierSample.countDocuments(filter),
    SupplierSample.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  res.json({
    success: true,
    data: items,
    pagination: pageMeta(page, limit, total),
    statusCounts: counts.reduce((m, c) => ({ ...m, [c._id]: c.count }), {}),
  });
});

// Which suppliers can supply a given catalogue product (or product name)?
exports.suppliersForProduct = handle(async (req, res) => {
  const { product, name } = req.query;
  const filter = {};
  if (product && mongoose.isValidObjectId(product)) filter.product = product;
  else if (name && String(name).trim()) filter.productName = { $regex: escapeRegex(String(name).trim()), $options: "i" };
  else throw new HttpError(400, "Provide a product id or name");
  const links = await SupplierProduct.find(filter).populate("supplier", SUPPLIER_SUMMARY).sort({ isPreferred: -1 }).limit(100);
  res.json({ success: true, data: links.filter((l) => l.supplier && !l.supplier.isArchived) });
});

// Lightweight pickers for linking records
exports.lookupCatalogueProducts = handle(async (req, res) => {
  const { search } = req.query;
  const filter = {};
  if (search && String(search).trim()) filter.productName = { $regex: escapeRegex(String(search).trim()), $options: "i" };
  const products = await Product.find(filter).select("productName slug category subCategory").sort({ productName: 1 }).limit(20);
  res.json({ success: true, data: products });
});

exports.lookupCustomerOrders = handle(async (req, res) => {
  const { search, unlinked } = req.query;
  const filter = {};
  if (search && String(search).trim()) filter.orderNumber = { $regex: escapeRegex(String(search).trim()), $options: "i" };
  if (unlinked === "1" || unlinked === "true") filter.supplier = null;
  const orders = await Order.find(filter)
    .select("orderNumber status createdAt totalAmount shipperInfo.name userId supplier")
    .populate("userId", "firstName lastName")
    .sort({ createdAt: -1 })
    .limit(20);
  res.json({ success: true, data: orders });
});
