const express = require("express");
const multer = require("multer");
const portal = require("../controllers/supplierPortalController");
const plans = require("../controllers/supplierPortalPlanController");
const paymentWebhook = require("../controllers/supplierPaymentWebhookController");
const warehouseCtl = require("../controllers/warehouseController");
const { ALLOWED_DOCUMENT_TYPES } = require("../controllers/supplierRecordsController");
const { protectSupplier, rateLimit } = require("../middleware/supplierAuthMiddleware");
const { cardUpload } = require("../utils/contactCard");

const router = express.Router();

const MINUTE = 60 * 1000;
const loginLimiter = rateLimit({ windowMs: 15 * MINUTE, max: 10, message: "Too many sign-in attempts. Please try again in a few minutes." });
const otpLimiter = rateLimit({ windowMs: 15 * MINUTE, max: 8, message: "Too many verification requests. Please try again later." });
const signupLimiter = rateLimit({ windowMs: 60 * MINUTE, max: 10, message: "Too many registrations from this network. Please try again later." });
const paymentLimiter = rateLimit({ windowMs: 15 * MINUTE, max: 60, message: "Too many payment requests. Please wait a moment and try again.", key: (req) => String(req.supplier?._id || req.ip) });
const resetLimiter = rateLimit({ windowMs: 15 * MINUTE, max: 5, message: "Too many reset requests. Please try again later." });

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 10 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (ALLOWED_DOCUMENT_TYPES[file.mimetype]) return cb(null, true);
    const err = new Error("Only PDF, JPG, PNG, WEBP, Word and Excel files are allowed");
    err.status = 400;
    cb(err);
  },
});

const uploadSingle = (req, res, next) =>
  upload.single("file")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "File is too large (maximum 10 MB)" : err.message;
    return res.status(400).json({ success: false, message });
  });

const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const imageUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 5 * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => {
    if (IMAGE_TYPES.includes(file.mimetype)) return cb(null, true);
    const err = new Error("Only JPG, PNG and WEBP images are allowed");
    err.status = 400;
    cb(err);
  },
});

const uploadImage = (req, res, next) =>
  imageUpload.single("image")(req, res, (err) => {
    if (!err) return next();
    const message = err.code === "LIMIT_FILE_SIZE" ? "Image is too large (maximum 5 MB)" : err.message;
    return res.status(400).json({ success: false, message });
  });

/* ----- Public: plans, registration & sign-in ----- */
router.get("/plans", plans.listPlans);
// Razorpay calls this server-to-server; it is authenticated by its signature (see server.js for the raw body)
router.post("/payments/razorpay/webhook", paymentWebhook.razorpayWebhook);
router.post("/auth/send-otp", otpLimiter, portal.sendOtp);
router.post("/auth/verify-otp", otpLimiter, portal.verifyOtp);
router.post("/auth/signup", signupLimiter, portal.signup);
router.post("/auth/login", loginLimiter, portal.login);
router.post("/auth/logout", portal.logout);
router.post("/auth/forgot-password", resetLimiter, portal.forgotPassword);
router.post("/auth/reset-password/:token", resetLimiter, portal.resetPassword);

/* ----- Signed-in supplier ----- */
router.use(protectSupplier);

router.get("/auth/me", portal.me);
router.put("/account", portal.updateAccount);
router.put("/account/password", portal.changePassword);

router.get("/profile", portal.getProfile);
router.put("/profile", portal.updateProfile);
router.post("/contacts/card", cardUpload, portal.uploadContactCard);
router.post("/profile/submit", portal.submitForReview);

router.get("/products", portal.listProducts);
router.get("/products/catalogue-categories", portal.catalogueCategories);
router.post("/products", portal.createProduct);
router.put("/products/:productId", portal.updateProduct);
router.delete("/products/:productId", portal.deleteProduct);
router.post("/products/bulk", plans.bulkCreateProducts);
router.post("/products/:productId/images", uploadImage, plans.addProductImage);
router.delete("/products/:productId/images/:imageId", plans.deleteProductImage);

router.get("/subscription", plans.getSubscription);
router.get("/subscription/quote", plans.quotePlan);
router.post("/subscription/change", plans.changePlan);
router.post("/subscription/resume", plans.resumePlan);
router.post("/subscription/invoices/:invoiceId/cancel", plans.cancelInvoice);
router.post("/subscription/invoices/:invoiceId/checkout", paymentLimiter, plans.checkoutInvoice);
router.post("/subscription/invoices/:invoiceId/verify-payment", paymentLimiter, plans.verifyPayment);
router.get("/subscription/invoices/:invoiceId/payment-status", paymentLimiter, plans.paymentStatus);

router.put("/branding", plans.updateBranding);
router.post("/branding/:kind", uploadImage, plans.uploadBrandingImage);
router.delete("/branding/:kind", plans.deleteBrandingImage);

router.get("/analytics", plans.getAnalytics);

router.get("/warehouse", warehouseCtl.portalOverview);
router.post("/warehouse/subscribe", paymentLimiter, warehouseCtl.portalSubscribe);
router.post("/warehouse/shipments", warehouseCtl.portalCreateShipment);
router.put("/warehouse/shipments/:shipmentId/tracking", warehouseCtl.portalUpdateTracking);
router.post("/warehouse/shipments/:shipmentId/cancel", warehouseCtl.portalCancelShipment);

router.get("/documents", portal.listDocuments);
router.post("/documents", uploadSingle, portal.uploadDocument);
router.get("/documents/:documentId/link", portal.getDocumentLink);
router.delete("/documents/:documentId", portal.deleteDocument);

module.exports = router;
