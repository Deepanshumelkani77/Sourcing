const express = require("express");
const router = express.Router();
const {
  getAnnouncements,
  createAnnouncement,
  updateAnnouncement,
  deleteAnnouncement,
} = require("../controllers/announcementController");
const { protectAdmin } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

router.route("/").get(protectAdmin, getAnnouncements).post(protectAdmin, requirePermission("announcements","create"), createAnnouncement);
router.route("/:id").put(protectAdmin, requirePermission("announcements","edit"), updateAnnouncement).delete(protectAdmin, requirePermission("announcements","delete"), deleteAnnouncement);

module.exports = router;
