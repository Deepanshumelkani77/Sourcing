const express = require("express");
const { submitContact, getContacts, updateContactStatus, updateContact, deleteContact, convertContactToLead } = require("../controllers/contactController");
const { protectAdmin } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

const router = express.Router();

// Public route - submit contact form
router.post("/submit", submitContact);

// Admin routes - get all contacts and update status
router.get("/", protectAdmin, requirePermission("contact_submissions","view"), getContacts);
router.patch("/:id/status", protectAdmin, requirePermission("contact_submissions","edit"), updateContactStatus);
router.patch("/:id", protectAdmin, requirePermission("contact_submissions","edit"), updateContact);
router.delete("/:id", protectAdmin, requirePermission("contact_submissions","delete"), deleteContact);
router.post("/:id/convert-to-lead", protectAdmin, requirePermission("contact_submissions","edit"), requirePermission("leads","create"), convertContactToLead);

module.exports = router;
