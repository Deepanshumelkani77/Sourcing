const express = require("express");
const router = express.Router();
const {
  createOrder,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  deleteOrder,
  getUserOrders,
  updateOrderSupplier,
} = require("../controllers/orderController");
const { protectAdmin, protectUser, authorize } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

// User routes (must be before /:id to avoid route conflicts)
router.get("/my-orders", protectUser, getUserOrders);

// Admin routes
router.post("/", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","create"), createOrder);
router.get("/", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","view"), getAllOrders);
router.get("/:id", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","view"), getOrderById);
router.patch("/:id", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","edit"), updateOrderStatus);
router.patch("/:id/supplier", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","edit"), updateOrderSupplier);
router.put("/:id/status", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","edit"), updateOrderStatus);
router.delete("/:id", protectAdmin, authorize("admin", "main_admin", "employee"), requirePermission("orders","delete"), deleteOrder);

module.exports = router;
