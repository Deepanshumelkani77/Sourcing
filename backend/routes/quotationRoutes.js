const express = require("express");
const { submitQuotation, getQuotations, getQuotationById, updateQuotationStatus } = require("../controllers/quotationController");
const { protectUser, protectAdmin, requireApproved } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

const router = express.Router();

// Submit quotation - requires an approved customer account
router.post("/submit", protectUser, requireApproved, submitQuotation);

// Admin routes
router.get("/", protectAdmin, requirePermission("product_requests","view"), getQuotations);
router.get("/:id", protectAdmin, requirePermission("product_requests","view"), getQuotationById);
router.patch("/:id/status", protectAdmin, requirePermission("product_requests","edit"), updateQuotationStatus);

module.exports = router;
