const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");
const { upsertUserFromLead } = require("./crmCustomerController");
const Admin = require("../models/Admin");
const FollowUp = require("../models/FollowUp");
const { calculateLeadScore } = require("../utils/leadScore");

const VALID_STATUSES = [
  "New", "Contacted", "Follow-Up", "Interested", "Site Visit", "Quotation Sent",
  "Negotiation", "Qualified", "Won", "Lost", "Junk", "Duplicate",
];

const personName = (p) =>
  p ? [p.firstName, p.lastName].filter(Boolean).join(" ") || p.email || "Unassigned" : "Unassigned";

// Turn a lead marked Won into a customer (once)
async function autoConvertIfWon(lead, userId) {
  const becameWon = lead.qualificationStatus === "Won" || lead.status === "Won";
  if (!becameWon || lead.convertedToCustomer) return;
  try {
    const user = await upsertUserFromLead(lead, userId);
    lead.convertedToCustomer = true;
    lead.customerId = user._id;
    lead.conversionStatus = lead.conversionStatus === "Lost" ? lead.conversionStatus : "Converted to Customer";
    lead.conversionDate = lead.conversionDate || new Date();
    lead.convertedBy = userId;
    lead.leadStage = "Converted";
    await lead.save();
  } catch (convErr) {
    console.error("Auto-convert lead to customer failed:", convErr);
  }
}

const cleanIds = (ids) =>
  [...new Set((Array.isArray(ids) ? ids : []).map(String))].filter((id) => /^[a-f0-9]{24}$/i.test(id));

// @desc    Transfer one or more leads to another team member
// @route   POST /api/crm/leads/transfer
// @access  Private/Admin (leads:edit)
exports.transferLeads = async (req, res) => {
  try {
    const leadIds = cleanIds(req.body.leadIds);
    const { toId, reason = "", moveFollowUps = true } = req.body;
    if (!leadIds.length) return res.status(400).json({ success: false, message: "Select at least one lead to transfer" });
    if (leadIds.length > 500) return res.status(400).json({ success: false, message: "You can transfer up to 500 leads at a time" });
    if (!String(reason).trim()) return res.status(400).json({ success: false, message: "Please give a reason for the transfer" });

    const target = await Admin.findOne({
      _id: toId,
      role: { $in: ["employee", "admin", "main_admin"] },
      isActive: true,
    }).select("firstName lastName email");
    if (!target) return res.status(400).json({ success: false, message: "Choose an active team member to transfer to" });

    const leads = await Lead.find({ _id: { $in: leadIds } }).populate("assignedTo", "firstName lastName email");
    const results = { transferred: 0, skipped: 0, movedFollowUps: 0 };
    const now = new Date();

    for (const lead of leads) {
      const fromPerson = lead.assignedTo;
      const fromId = fromPerson?._id || null;
      if (fromId && String(fromId) === String(target._id)) { results.skipped += 1; continue; }

      let moved = 0;
      if (moveFollowUps) {
        const r = await FollowUp.updateMany(
          { leadId: lead._id, status: "Scheduled" },
          { $set: { assignedTo: target._id } }
        );
        moved = r.modifiedCount || 0;
      }

      lead.leadTransfer = true;
      lead.transferFrom = fromId;
      lead.transferTo = target._id;
      lead.transferDate = now;
      lead.transferReason = String(reason).trim();
      lead.assignedTo = target._id;
      if (!lead.nextActionOwner || (fromId && String(lead.nextActionOwner) === String(fromId))) {
        lead.nextActionOwner = target._id;
      }
      lead.transferHistory = lead.transferHistory || [];
      lead.transferHistory.push({ from: fromId, to: target._id, by: req.user._id, reason: lead.transferReason, movedFollowUps: moved, date: now });
      await lead.save();

      await LeadActivity.create({
        leadId: lead._id,
        type: "System",
        subject: `Lead transferred to ${personName(target)}`,
        description: `From ${personName(fromPerson)} to ${personName(target)}. Reason: ${lead.transferReason}${moved ? `. ${moved} open follow-up${moved > 1 ? "s" : ""} moved too.` : ""}`,
        activityDate: now,
        createdBy: req.user._id,
      });

      results.transferred += 1;
      results.movedFollowUps += moved;
    }

    res.status(200).json({ success: true, data: { ...results, notFound: leadIds.length - leads.length, to: target } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Change the status of several leads
// @route   POST /api/crm/leads/bulk-status
// @access  Private/Admin (leads:edit)
exports.bulkUpdateLeadStatus = async (req, res) => {
  try {
    const leadIds = cleanIds(req.body.leadIds);
    const { status } = req.body;
    if (!leadIds.length) return res.status(400).json({ success: false, message: "Select at least one lead" });
    if (!VALID_STATUSES.includes(status)) return res.status(400).json({ success: false, message: "Invalid status" });

    const leads = await Lead.find({ _id: { $in: leadIds } });
    let updated = 0;
    for (const lead of leads) {
      if (lead.status === status) continue;
      const prev = lead.status;
      lead.status = status;
      Object.assign(lead, calculateLeadScore(lead.toObject()));
      await lead.save();
      await autoConvertIfWon(lead, req.user._id);
      await LeadActivity.create({
        leadId: lead._id,
        type: "System",
        subject: `Status changed to ${status}`,
        description: `From ${prev || "—"} to ${status} (bulk update)`,
        createdBy: req.user._id,
      });
      updated += 1;
    }
    res.status(200).json({ success: true, data: { updated, unchanged: leads.length - updated } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Delete several leads (with their follow-ups and timeline)
// @route   POST /api/crm/leads/bulk-delete
// @access  Private/Admin (leads:delete)
exports.bulkDeleteLeads = async (req, res) => {
  try {
    const leadIds = cleanIds(req.body.leadIds);
    if (!leadIds.length) return res.status(400).json({ success: false, message: "Select at least one lead" });
    const r = await Lead.deleteMany({ _id: { $in: leadIds } });
    await Promise.all([
      FollowUp.deleteMany({ leadId: { $in: leadIds } }),
      LeadActivity.deleteMany({ leadId: { $in: leadIds } }),
    ]);
    res.status(200).json({ success: true, data: { deleted: r.deletedCount || 0 } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

// @desc    Get employees for lead assignment
// @route   GET /api/crm/employees
// @access  Private/Admin
exports.getEmployeesForAssignment = async (req, res) => {
  try {
    const employees = await Admin.find({
      role: { $in: ['employee', 'admin', 'main_admin'] },
      isActive: true
    })
      .select('firstName lastName email department role')
      .sort({ firstName: 1, lastName: 1 });

    res.status(200).json({
      success: true,
      count: employees.length,
      data: employees
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message
    });
  }
};

// @desc    Create a new lead
// @route   POST /api/crm/leads
// @access  Private/Admin
exports.createLead = async (req, res) => {
  try {
    const leadData = {
      ...req.body,
      createdBy: req.user._id,
    };

    // Auto-generate display name from first/last name when not provided
    if (!leadData.customerName && (leadData.firstName || leadData.lastName)) {
      leadData.customerName = `${leadData.firstName || ""} ${leadData.lastName || ""}`.trim();
    }

    // Auto-calculate score, grade and rating
    Object.assign(leadData, calculateLeadScore(leadData));

    const lead = await Lead.create(leadData);

    // Activity timeline: record lead creation
    await LeadActivity.create({
      leadId: lead._id,
      type: "System",
      subject: "Lead Created",
      description: `Lead ${lead.leadNumber || ""} received from ${lead.source || "manual entry"}.`,
      activityDate: lead.createdAt,
      createdBy: req.user._id,
    });

    res.status(201).json({
      success: true,
      data: lead,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get all leads
// @route   GET /api/crm/leads
// @access  Private/Admin
exports.getLeads = async (req, res) => {
  try {
    const { status, priority, source, assignedTo, leadRating, qualificationStatus, search } = req.query;

    let query = {};

    if (status) query.status = status;
    if (priority) query.priority = priority;
    if (source) query.source = source;
    if (assignedTo) query.assignedTo = assignedTo;
    if (leadRating) query.leadRating = leadRating;
    if (qualificationStatus) query.qualificationStatus = qualificationStatus;

    if (search) {
      query.$or = [
        { leadNumber: { $regex: search, $options: "i" } },
        { customerName: { $regex: search, $options: "i" } },
        { firstName: { $regex: search, $options: "i" } },
        { lastName: { $regex: search, $options: "i" } },
        { companyName: { $regex: search, $options: "i" } },
        { email: { $regex: search, $options: "i" } },
        { phone: { $regex: search, $options: "i" } },
        { mobileNumber: { $regex: search, $options: "i" } },
        { productRequirement: { $regex: search, $options: "i" } },
      ];
    }

    const leads = await Lead.find(query)
      .populate("assignedTo", "firstName lastName email department")
      .populate("nextActionOwner", "firstName lastName email")
      .populate("customerId", "customerName companyName")
      .sort({ createdAt: -1 });

    res.status(200).json({
      success: true,
      count: leads.length,
      data: leads,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single lead
// @route   GET /api/crm/leads/:id
// @access  Private/Admin
exports.getLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id)
      .populate("assignedTo", "firstName lastName email department")
      .populate("nextActionOwner", "firstName lastName email")
      .populate("customerId", "customerName companyName")
      .populate("transferHistory.from", "firstName lastName email")
      .populate("transferHistory.to", "firstName lastName email")
      .populate("transferHistory.by", "firstName lastName email");

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    res.status(200).json({
      success: true,
      data: lead,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update lead
// @route   PUT /api/crm/leads/:id
// @access  Private/Admin
exports.updateLead = async (req, res) => {
  try {
    let lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    // Merge updates and recalculate score/grade/rating
    Object.assign(lead, req.body);
    Object.assign(lead, calculateLeadScore(lead.toObject()));
    lead = await lead.save();

    // Auto-create/update customer user when lead is marked Won
    await autoConvertIfWon(lead, req.user?._id);

    res.status(200).json({
      success: true,
      data: lead,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete lead
// @route   DELETE /api/crm/leads/:id
// @access  Private/Admin
exports.deleteLead = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    await lead.deleteOne();
    // Remove the lead's follow-ups and timeline so nothing is left orphaned
    await Promise.all([
      FollowUp.deleteMany({ leadId: lead._id }),
      LeadActivity.deleteMany({ leadId: lead._id }),
    ]);

    res.status(200).json({
      success: true,
      data: {},
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Convert lead to customer
// @route   POST /api/crm/leads/:id/convert
// @access  Private/Admin
exports.convertLeadToCustomer = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    // Create/update customer user from lead
    const user = await upsertUserFromLead(lead, req.user._id);

    // Update lead - mark as converted
    lead.convertedToCustomer = true;
    lead.customerId = user._id;
    lead.status = "Qualified";
    lead.conversionStatus = "Converted to Customer";
    lead.conversionDate = new Date();
    lead.convertedBy = req.user._id;
    lead.revenueBooked = lead.dealValue || 0;
    lead.leadStage = "Converted";
    await lead.save();

    res.status(200).json({
      success: true,
      data: { lead, customer: user },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get lead statistics
// @route   GET /api/crm/leads/stats
// @access  Private/Admin
exports.getLeadStats = async (req, res) => {
  try {
    const totalLeads = await Lead.countDocuments();
    const newLeads = await Lead.countDocuments({ status: "New" });
    const contacted = await Lead.countDocuments({ status: "Contacted" });
    const qualified = await Lead.countDocuments({ status: "Qualified" });
    const lost = await Lead.countDocuments({ status: "Lost" });

    const highPriority = await Lead.countDocuments({ priority: "High" });
    const urgent = await Lead.countDocuments({ priority: "Urgent" });

    const totalDealValue = await Lead.aggregate([
      { $match: { status: { $ne: "Lost" } } },
      { $group: { _id: null, total: { $sum: "$dealValue" } } },
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalLeads,
        newLeads,
        contacted,
        qualified,
        lost,
        highPriority,
        urgent,
        totalDealValue: totalDealValue[0]?.total || 0,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update lead status (qualification workflow)
// @route   PUT /api/crm/leads/:id/status
// @access  Private/Admin
exports.updateLeadStatus = async (req, res) => {
  try {
    const { status } = req.body;

    const validStatuses = [
      "New",
      "Contacted",
      "Follow-Up",
      "Interested",
      "Site Visit",
      "Quotation Sent",
      "Negotiation",
      "Qualified",
      "Won",
      "Lost",
      "Junk",
      "Duplicate",
    ];
    if (!validStatuses.includes(status)) {
      return res.status(400).json({
        success: false,
        message: `Invalid status. Valid statuses are: ${validStatuses.join(", ")}`,
      });
    }

    const lead = await Lead.findById(req.params.id);

    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    lead.status = status;
    await lead.save();

    res.status(200).json({
      success: true,
      data: lead,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get activity timeline for a lead
// @route   GET /api/crm/leads/:id/activities
// @access  Private/Admin
exports.getLeadActivities = async (req, res) => {
  try {
    const activities = await LeadActivity.find({ leadId: req.params.id })
      .populate("createdBy", "firstName lastName email")
      .sort({ activityDate: -1, createdAt: -1 });

    res.status(200).json({
      success: true,
      count: activities.length,
      data: activities,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Add an activity to a lead timeline
// @route   POST /api/crm/leads/:id/activities
// @access  Private/Admin
exports.createLeadActivity = async (req, res) => {
  try {
    const lead = await Lead.findById(req.params.id);
    if (!lead) {
      return res.status(404).json({
        success: false,
        message: "Lead not found",
      });
    }

    const activity = await LeadActivity.create({
      ...req.body,
      leadId: lead._id,
      createdBy: req.user._id,
    });

    // Keep follow-up counters in sync when contact-type activities are logged
    if (["Call Log", "WhatsApp Log", "Email Log", "Meeting Log", "Site-Visit Log"].includes(activity.type)) {
      lead.numberOfFollowUps = (lead.numberOfFollowUps || 0) + 1;
      lead.lastContactDate = activity.activityDate || new Date();
      lead.lastContactMethod = {
        "Call Log": "Call",
        "WhatsApp Log": "WhatsApp",
        "Email Log": "Email",
        "Meeting Log": "Meeting",
        "Site-Visit Log": "Site Visit",
      }[activity.type] || "";
      Object.assign(lead, calculateLeadScore(lead.toObject()));
      await lead.save();
    }

    res.status(201).json({
      success: true,
      data: activity,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete an activity from a lead timeline
// @route   DELETE /api/crm/leads/:id/activities/:activityId
// @access  Private/Admin
exports.deleteLeadActivity = async (req, res) => {
  try {
    const activity = await LeadActivity.findOneAndDelete({
      _id: req.params.activityId,
      leadId: req.params.id,
    });

    if (!activity) {
      return res.status(404).json({
        success: false,
        message: "Activity not found",
      });
    }

    res.status(200).json({
      success: true,
      data: {},
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Bulk create leads (CSV/Excel import)
// @route   POST /api/crm/leads/bulk
// @access  Private/Admin
exports.bulkCreateLeads = async (req, res) => {
  try {
    const { leads } = req.body;
    if (!Array.isArray(leads) || leads.length === 0) {
      return res.status(400).json({ success: false, message: "No leads provided" });
    }
    if (leads.length > 500) {
      return res.status(400).json({ success: false, message: "Maximum 500 leads per upload" });
    }

    const results = { created: 0, failed: 0, errors: [] };
    const createdIds = [];

    for (let i = 0; i < leads.length; i++) {
      try {
        const leadData = { ...leads[i], createdBy: req.user._id };
        if (!leadData.customerName && (leadData.firstName || leadData.lastName)) {
          leadData.customerName = `${leadData.firstName || ""} ${leadData.lastName || ""}`.trim();
        }
        if (!leadData.customerName && leadData.companyName) {
          leadData.customerName = leadData.companyName;
        }
        if (!leadData.phone && leadData.mobileNumber) leadData.phone = leadData.mobileNumber;
        if (!leadData.productRequirement) leadData.productRequirement = leadData.productInterest || "Bulk upload";
        Object.assign(leadData, calculateLeadScore(leadData));
        if (!leadData.source) leadData.source = "Bulk Upload";
        if (!leadData.dataSource) leadData.dataSource = "Import";

        const lead = await Lead.create(leadData);
        createdIds.push(lead._id);
        results.created++;
      } catch (err) {
        results.failed++;
        results.errors.push({ row: i + 1, name: leads[i]?.customerName || leads[i]?.firstName || `Row ${i + 1}`, message: err.message });
      }
    }

    res.status(201).json({ success: true, data: results });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};
