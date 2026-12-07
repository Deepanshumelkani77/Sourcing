const express = require('express');
const router = express.Router();
const {
  createContainer,
  getAllContainers,
  getContainerById,
  updateContainerStatus,
  updateContainer,
  deleteContainer,
  getUserContainers,
  getAvailableOrders
} = require('../controllers/containerController');
const { protectAdmin, protectUser, authorize } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');

// Admin routes
router.route('/')
  .get(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','view'), getAllContainers)
  .post(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','create'), createContainer);

router.route('/available-orders')
  .get(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','view'), getAvailableOrders);

// Customer routes (must be before /:id to avoid route conflicts)
router.route('/my-containers')
  .get(protectUser, getUserContainers);

router.route('/:id')
  .get(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','view'), getContainerById)
  .put(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','edit'), updateContainer)
  .delete(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','delete'), deleteContainer);

router.route('/:id/status')
  .put(protectAdmin, authorize('admin', 'main_admin', 'employee'), requirePermission('containers','edit'), updateContainerStatus);

module.exports = router;
