const express = require('express');
const router = express.Router();
const {
  createJob,
  getAllJobs,
  getActiveJobs,
  getJobById,
  updateJob,
  deleteJob
} = require('../controllers/jobController');
const { protectAdmin } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');

// Public routes
router.get('/active', getActiveJobs);
router.get('/:id', getJobById);

// Admin routes (to be protected with admin middleware)
router.post('/', protectAdmin, requirePermission('careers','create'), createJob);
router.get('/', getAllJobs);
router.put('/:id', protectAdmin, requirePermission('careers','edit'), updateJob);
router.delete('/:id', protectAdmin, requirePermission('careers','delete'), deleteJob);

module.exports = router;
