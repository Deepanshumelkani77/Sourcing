const express = require("express");
const { submitSampleRequest, getMySampleRequests } = require("../controllers/sampleRequestController");
const { protectUser, requireApproved } = require("../middleware/authMiddleware");

// Customer-facing sample request routes (admin routes live under /api/crm/sample-requests)
const router = express.Router();

router.post("/", protectUser, requireApproved, submitSampleRequest);
router.get("/mine", protectUser, getMySampleRequests);

module.exports = router;
