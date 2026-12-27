const express = require("express");
const router = express.Router();
const {
  createLead,
  getLeads,
  getLead,
  updateLead,
  deleteLead,
  convertLeadToCustomer,
  bulkCreateLeads,
  getLeadStats,
  updateLeadStatus,
  getEmployeesForAssignment,
  getLeadActivities,
  createLeadActivity,
  deleteLeadActivity,
  transferLeads,
  bulkUpdateLeadStatus,
  bulkDeleteLeads,
} = require("../controllers/crmLeadController");

const {
  createCustomer,
  getCustomers,
  getCustomer,
  updateCustomer,
  deleteCustomer,
  getCustomerStats,
} = require("../controllers/crmCustomerController");

const {
  createFollowUp,
  getFollowUps,
  getTodayFollowUps,
  getOverdueFollowUps,
  getFollowUp,
  updateFollowUp,
  completeFollowUp,
  deleteFollowUp,
  getFollowUpStats,
} = require("../controllers/crmFollowUpController");

const {
  getDashboardStats,
  getSourceReport,
} = require("../controllers/crmDashboardController");

const {
  listSampleRequests,
  getSampleRequest,
  updateSampleRequest,
  convertSampleRequestToLead,
  deleteSampleRequest,
} = require("../controllers/sampleRequestController");

const { protectAdmin } = require("../middleware/authMiddleware");
const { requirePermission } = require("../middleware/permissionMiddleware");

// Dashboard Routes
router.route("/dashboard").get(protectAdmin, getDashboardStats);

// Get employees for lead assignment
router.route("/employees").get(protectAdmin, getEmployeesForAssignment);

// Lead Routes
router
  .route("/leads")
  .post(protectAdmin, requirePermission("leads","create"), createLead)
  .get(protectAdmin, requirePermission("leads","view"), getLeads);

router.route("/leads/bulk").post(protectAdmin, requirePermission("leads","create"), bulkCreateLeads);
router.route("/leads/transfer").post(protectAdmin, requirePermission("leads","edit"), transferLeads);
router.route("/leads/bulk-status").post(protectAdmin, requirePermission("leads","edit"), bulkUpdateLeadStatus);
router.route("/leads/bulk-delete").post(protectAdmin, requirePermission("leads","delete"), bulkDeleteLeads);
router.route("/leads/stats").get(protectAdmin, requirePermission("leads","view"), getLeadStats);
router.route("/leads/:id").get(protectAdmin, requirePermission("leads","view"), getLead);
router.route("/leads/:id").put(protectAdmin, requirePermission("leads","edit"), updateLead);
router.route("/leads/:id").delete(protectAdmin, requirePermission("leads","delete"), deleteLead);
router.route("/leads/:id/convert").post(protectAdmin, requirePermission("leads","edit"), convertLeadToCustomer);
router.route("/leads/:id/status").put(protectAdmin, requirePermission("leads","edit"), updateLeadStatus);
router.route("/leads/:id/activities").get(protectAdmin, requirePermission("leads","view"), getLeadActivities).post(protectAdmin, requirePermission("leads","edit"), createLeadActivity);
router.route("/leads/:id/activities/:activityId").delete(protectAdmin, requirePermission("leads","delete"), deleteLeadActivity);

// Customer Routes
router
  .route("/customers")
  .post(protectAdmin, requirePermission("customers","create"), createCustomer)
  .get(protectAdmin, requirePermission("customers","view"), getCustomers);

router.route("/customers/stats").get(protectAdmin, requirePermission("customers","view"), getCustomerStats);
router.route("/customers/:id").get(protectAdmin, requirePermission("customers","view"), getCustomer);
router.route("/customers/:id").put(protectAdmin, requirePermission("customers","edit"), updateCustomer);
router.route("/customers/:id").delete(protectAdmin, requirePermission("customers","delete"), deleteCustomer);

// Follow-up Routes
router
  .route("/followups")
  .post(protectAdmin, requirePermission("followups","create"), createFollowUp)
  .get(protectAdmin, requirePermission("followups","view"), getFollowUps);

router.route("/followups/stats").get(protectAdmin, requirePermission("followups","view"), getFollowUpStats);
router.route("/followups/today").get(protectAdmin, requirePermission("followups","view"), getTodayFollowUps);
router.route("/followups/overdue").get(protectAdmin, requirePermission("followups","view"), getOverdueFollowUps);
router.route("/followups/:id").get(protectAdmin, requirePermission("followups","view"), getFollowUp);
router.route("/followups/:id").put(protectAdmin, requirePermission("followups","edit"), updateFollowUp);
router.route("/followups/:id/complete").put(protectAdmin, requirePermission("followups","edit"), completeFollowUp);
router.route("/followups/:id").delete(protectAdmin, requirePermission("followups","delete"), deleteFollowUp);

// Reports Routes
router.route("/reports/sources").get(protectAdmin, getSourceReport);

// Sample Request Routes (CRM -> Leads -> Sample Requests)
router.route("/sample-requests").get(protectAdmin, requirePermission("sample_requests","view"), listSampleRequests);
router.route("/sample-requests/:id")
  .get(protectAdmin, requirePermission("sample_requests","view"), getSampleRequest)
  .patch(protectAdmin, requirePermission("sample_requests","edit"), updateSampleRequest)
  .delete(protectAdmin, requirePermission("sample_requests","delete"), deleteSampleRequest);
router.route("/sample-requests/:id/convert-to-lead").post(protectAdmin, requirePermission("sample_requests","edit"), requirePermission("leads","create"), convertSampleRequestToLead);

module.exports = router;
