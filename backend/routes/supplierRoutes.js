const express = require("express");
const multer = require("multer");
const { protectAdmin } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");
const core = require("../controllers/supplierController");
const records = require("../controllers/supplierRecordsController");
const billing = require("../controllers/supplierSubscriptionAdminController");
const warehouseCtl = require("../controllers/warehouseController");
const reviews = require("../controllers/supplierProductReviewController");

const router = express.Router();

// Permission levels for the "suppliers" module:
//   view    – read supplier records, quotations, documents
//   create  – add new suppliers
//   edit    – update suppliers and add contacts, products, quotations, samples, orders, notes, documents
//   delete  – archive / restore suppliers and delete sub-records
//   approve – verification checks, verify / reject suppliers, review documents, evaluations
//   export  – download supplier data as CSV
const can = (action) => requirePermission("suppliers", action);
const { hasPermission } = require("../middleware/permissionMiddleware");
const { cardUpload } = require("../utils/contactCard");
// Adding or editing a supplier both need to attach visiting cards
const canCreateOrEdit = (req, res, next) =>
  hasPermission(req.user || req.admin, "suppliers:create") || hasPermission(req.user || req.admin, "suppliers:edit")
    ? next()
    : res.status(403).json({ success: false, message: "You don't have permission to edit suppliers" });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 15 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (records.ALLOWED_DOCUMENT_TYPES[file.mimetype]) return cb(null, true);
    const err = new Error("Only PDF, JPG, PNG, WEBP, Word and Excel files are allowed");
    err.status = 400;
    cb(err);
  },
});

// Turn multer errors into clean 400 responses
const uploadSingle = (req, res, next) =>
  upload.single("file")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "File is too large (maximum 15 MB)" : err.message;
    return res.status(400).json({ success: false, message });
  });

router.use(protectAdmin);

/* ----- Module-level endpoints (must come before /:id) ----- */
// Follow-ups handled by the signed-in employee (no supplier permission needed: own items only)
router.get("/my-followups", records.myFollowUps);
router.patch("/my-followups/:recordId/complete", records.completeMyFollowUp);

router.get("/dashboard", can("view"), core.getDashboard);
router.get("/filters", can("view"), core.getFilterOptions);
router.get("/assignees", can("view"), core.getAssignees);
router.get("/check-duplicate", can("view"), core.checkDuplicate);
router.get("/export", can("export"), core.exportSuppliers);
router.get("/by-product", can("view"), records.suppliersForProduct);
router.get("/lookup/products", can("view"), records.lookupCatalogueProducts);
router.get("/lookup/orders", can("view"), records.lookupCustomerOrders);

router.get("/quotations", can("view"), records.listAllQuotations);
router.get("/quotations/groups", can("view"), records.listQuotationGroups);
router.get("/quotations/compare", can("view"), records.compareQuotations);
router.get("/samples", can("view"), records.listAllSamples);
router.get("/subscription-invoices", can("view"), billing.listInvoices);
router.get("/subscription-offer", can("view"), billing.getOffer);
router.put("/subscription-offer", can("approve"), billing.updateOffer);
router.get("/payment-settings", can("view"), billing.getPaymentSettings);
router.put("/payment-settings", can("approve"), billing.updatePaymentSettings);
router.get("/warehouse-settings", can("view"), warehouseCtl.adminGetSettings);
router.put("/warehouse-settings", can("approve"), warehouseCtl.adminUpdateSettings);
router.get("/warehouse-shipments", can("view"), warehouseCtl.adminListShipments);
router.put("/warehouse-shipments/:shipmentId", can("edit"), warehouseCtl.adminUpdateShipment);
router.get("/product-reviews", can("view"), reviews.listReviewQueue);
router.get("/lookup/catalogue-categories", can("view"), reviews.catalogueCategories);

/* ----- Supplier records ----- */
router.post("/contact-card", canCreateOrEdit, cardUpload, core.uploadContactCard);
router.get("/", can("view"), core.listSuppliers);
router.post("/", can("create"), core.createSupplier);
router.get("/:id", can("view"), core.getSupplier);
router.put("/:id", can("edit"), core.updateSupplier);
router.patch("/:id/status", can("edit"), core.changeStatus); // verify/reject additionally need "approve" (checked in controller)
router.put("/:id/verification", can("approve"), core.updateVerification);
router.patch("/:id/archive", can("delete"), core.archiveSupplier);
router.patch("/:id/restore", can("delete"), core.restoreSupplier);
router.delete("/:id", can("delete"), core.deleteSupplier); // main admin only (checked in controller)
router.get("/:id/history", can("view"), core.getHistory);
router.patch("/:id/portal-access", can("approve"), core.setPortalAccess);

/* ----- Subscription plan & invoices (changes need "approve") ----- */
router.get("/:id/subscription", can("view"), billing.getSubscription);
router.post("/:id/subscription", can("approve"), billing.setPlan);
router.post("/:id/subscription/setup-fee", can("approve"), billing.recordSetupFee);
router.post("/:id/subscription/invoices/:invoiceId/pay", can("approve"), billing.markInvoicePaid);
router.post("/:id/subscription/invoices/:invoiceId/cancel", can("approve"), billing.cancelInvoice);
router.post("/:id/subscription/invoices/:invoiceId/sync-payment", can("view"), billing.syncPayment);
router.post("/:id/subscription/invoices/:invoiceId/resolve-payment", can("approve"), billing.resolvePayment);

/* ----- Sub-records ----- */
const mountRecords = (segment, handlers, perms = {}) => {
  router.get(`/:id/${segment}`, can("view"), handlers.list);
  router.post(`/:id/${segment}`, can(perms.create || "edit"), handlers.create);
  router.put(`/:id/${segment}/:recordId`, can(perms.update || "edit"), handlers.update);
  router.delete(`/:id/${segment}/:recordId`, can(perms.remove || "delete"), handlers.remove);
};

router.post("/:id/products/bulk", can("edit"), records.bulkCreateProducts);
mountRecords("products", records.products);
// Verification of products suppliers add on the website (publishes them to the catalogue)
router.post("/:id/products/:recordId/verify", can("approve"), reviews.verifyProduct);
router.post("/:id/products/:recordId/reject", can("approve"), reviews.rejectProduct);
mountRecords("quotations", records.quotations);
mountRecords("samples", records.samples);
// Orders: read-only here; linked and edited from the Orders page
router.get("/:id/orders", can("view"), records.listSupplierOrders);
mountRecords("activities", records.activities);
mountRecords("evaluations", records.evaluations, { create: "approve", update: "approve", remove: "approve" });
router.patch("/:id/activities/:recordId/complete", can("edit"), records.completeFollowUp);

/* ----- Documents ----- */
router.get("/:id/documents", can("view"), records.listDocuments);
router.post("/:id/documents", can("edit"), uploadSingle, records.uploadDocument);
router.put("/:id/documents/:recordId", can("edit"), records.updateDocument);
router.patch("/:id/documents/:recordId/review", can("approve"), records.reviewDocument);
router.get("/:id/documents/:recordId/link", can("view"), records.getDocumentLink);
router.delete("/:id/documents/:recordId", can("delete"), records.deleteDocument);

module.exports = router;
