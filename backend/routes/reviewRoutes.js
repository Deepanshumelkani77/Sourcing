const express = require("express");
const { submitReview, getReviews, getApprovedReviews, getReviewById, updateReviewStatus, deleteReview } = require("../controllers/reviewController");
const { protectUser, protectAdmin } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

const router = express.Router();

// Public route - get approved reviews
router.get("/approved", getApprovedReviews);

// User route - submit review
router.post("/submit", protectUser, submitReview);

// Admin routes
router.get("/", protectAdmin, requirePermission("reviews","view"), getReviews);
router.get("/:id", protectAdmin, requirePermission("reviews","view"), getReviewById);
router.patch("/:id/status", protectAdmin, requirePermission("reviews","edit"), updateReviewStatus);
router.delete("/:id", protectAdmin, requirePermission("reviews","delete"), deleteReview);

module.exports = router;
