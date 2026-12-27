const express = require('express');
const router = express.Router();
const { createIssue, getIssues, getIssueById, updateIssueStatus, deleteIssue } = require('../controllers/issueController');
const { protectUser, protectAdmin } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');
const multer = require('multer');

// Configure multer for file uploads
const storage = multer.memoryStorage();
const upload = multer({
  storage,
  limits: {
    fileSize: 5 * 1024 * 1024, // 5MB limit
    files: 3 // Max 3 files
  },
  fileFilter: (req, file, cb) => {
    if (file.mimetype.startsWith('image/')) {
      cb(null, true);
    } else {
      cb(new Error('Only image files are allowed'), false);
    }
  }
});

// User routes
router.post('/', protectUser, upload.array('files', 3), createIssue);

// Admin routes (to be protected with admin middleware)
router.get('/', protectAdmin, requirePermission('complaints','view'), getIssues);
router.get('/:id', protectAdmin, requirePermission('complaints','view'), getIssueById);
router.put('/:id/status', protectAdmin, requirePermission('complaints','edit'), updateIssueStatus);
router.delete('/:id', protectAdmin, requirePermission('complaints','delete'), deleteIssue);

module.exports = router;
