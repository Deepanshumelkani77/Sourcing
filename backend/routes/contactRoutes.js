const express = require("express");
const { submitContact, getContacts, updateContactStatus } = require("../controllers/contactController");
const { protectAdmin } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

const router = express.Router();

// Public route - submit contact form
router.post("/submit", submitContact);

// Admin routes - get all contacts and update status
router.get("/", protectAdmin, requirePermission("contact_submissions","view"), getContacts);
router.patch("/:id/status", protectAdmin, requirePermission("contact_submissions","edit"), updateContactStatus);

module.exports = router;
