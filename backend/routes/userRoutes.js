const express = require('express');
const router = express.Router();
const {
  getAllUsers,
  getUserById,
  getUserOverview,
  deleteUser,
  updateUser
} = require('../controllers/userController');
const { protectAdmin, authorize } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');

// Admin routes
router.route('/')
  .get(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('customers','view'), getAllUsers);

router.get('/:id/overview', protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('customers','view'), getUserOverview);

router.route('/:id')
  .get(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('customers','view'), getUserById)
  .put(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('customers','edit'), updateUser)
  .delete(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('customers','delete'), deleteUser);

module.exports = router;
