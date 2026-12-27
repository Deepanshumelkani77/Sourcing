const express = require("express");
const router = express.Router();
const {
  createSourcingRequest,
  getSourcingRequests,
  getSourcingRequest,
  updateSourcingRequest,
  deleteSourcingRequest,
  convertSourcingRequestToLead,
  getSourcingRequestStats,
} = require("../controllers/sourcingRequestController");

const { protect, protectUser, requireApproved } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

// Requires an approved customer account
router.post("/", protectUser, requireApproved, createSourcingRequest);

// Admin routes
router.get("/", protect, requirePermission("service_requests","view"), getSourcingRequests);
router.get("/stats", protect, requirePermission("service_requests","view"), getSourcingRequestStats);
router.get("/:id", protect, requirePermission("service_requests","view"), getSourcingRequest);
router.put("/:id", protect, requirePermission("service_requests","edit"), updateSourcingRequest);
router.delete("/:id", protect, requirePermission("service_requests","delete"), deleteSourcingRequest);
router.post("/:id/convert-to-lead", protect, requirePermission("service_requests","edit"), requirePermission("leads","create"), convertSourcingRequestToLead);

module.exports = router;
