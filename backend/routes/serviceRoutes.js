const express = require('express');
const router = express.Router();
const {
  getAllServices,
  getServiceById,
  createService,
  updateService,
  deleteService,
  updateServiceStatus,
  getServicesByPhase
} = require('../controllers/serviceController');
const { protect } = require('../middleware/adminAuthMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');

// Public routes (for frontend)
router.get('/phase/:phaseId', getServicesByPhase);
router.get('/:id', getServiceById);
router.get('/', getAllServices);

// Admin routes (protected)
router.post('/', protect, requirePermission('services','create'), createService);
router.put('/:id', protect, requirePermission('services','edit'), updateService);
router.patch('/:id/status', protect, requirePermission('services','edit'), updateServiceStatus);
router.delete('/:id', protect, requirePermission('services','delete'), deleteService);

module.exports = router;
