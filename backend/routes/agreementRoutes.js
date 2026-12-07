const express = require('express');
const router = express.Router();
const {
  getAllAgreements,
  getAgreementStats,
  getAgreementById,
  createAgreement,
  updateAgreement,
  updateAgreementStatus,
  downloadAgreementPdf,
  sendAgreement,
  signAgreement,
  deleteAgreement
} = require('../controllers/agreementController');
const { protectAdmin, authorize } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/permissionMiddleware');

router.use(protectAdmin, authorize('admin', 'main_admin', 'employee'));

router.get('/', requirePermission('agreements','view'), getAllAgreements);
router.get('/stats', requirePermission('agreements','view'), getAgreementStats);
router.get('/:id/pdf', requirePermission('agreements','view'), downloadAgreementPdf);
router.get('/:id', requirePermission('agreements','view'), getAgreementById);
router.post('/', requirePermission('agreements','create'), createAgreement);
router.put('/:id', requirePermission('agreements','edit'), updateAgreement);
router.patch('/:id/status', requirePermission('agreements','edit'), updateAgreementStatus);
router.post('/:id/send', requirePermission('agreements','edit'), sendAgreement);
router.post('/:id/sign', requirePermission('agreements','edit'), signAgreement);
router.delete('/:id', requirePermission('agreements','delete'), deleteAgreement);

module.exports = router;
