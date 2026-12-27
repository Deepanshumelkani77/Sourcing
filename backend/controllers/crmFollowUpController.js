const FollowUp = require("../models/FollowUp");
const Lead = require("../models/Lead");
const User = require("../models/User");
const LeadActivity = require("../models/LeadActivity");

// Keep lead.followUpDate pointing at the lead's next open follow-up
async function syncLeadFollowUpDate(leadId) {
  if (!leadId) return;
  const next = await FollowUp.findOne({ leadId, status: "Scheduled" }).sort({ scheduledDate: 1 }).select("scheduledDate");
  await Lead.findByIdAndUpdate(leadId, { followUpDate: next ? next.scheduledDate : null });
}

const CONTACT_METHOD = { Call: "Call", Email: "Email", WhatsApp: "WhatsApp", Meeting: "Meeting", Visit: "Site Visit" };
const LOG_TYPE = { Call: "Call Log", Email: "Email Log", WhatsApp: "WhatsApp Log", Meeting: "Meeting Log", Visit: "Site-Visit Log" };

// @desc    Create a new follow-up
// @route   POST /api/crm/followups
// @access  Private/Admin
exports.createFollowUp = async (req, res) => {
  try {
    const followUpData = {
      ...req.body,
      createdBy: req.user._id,
      assignedTo: req.body.assignedTo || req.user._id, // Default to current user if not provided
    };

    const followUp = await FollowUp.create(followUpData);

    // Update lead or customer with follow-up info
    if (followUp.leadId) await syncLeadFollowUpDate(followUp.leadId);

    if (followUp.customerId) {
      await User.findByIdAndUpdate(followUp.customerId, {
        lastContactDate: followUp.scheduledDate,
      });
    }

    res.status(201).json({
      success: true,
      data: followUp,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get all follow-ups
// @route   GET /api/crm/followups
// @access  Private/Admin
exports.getFollowUps = async (req, res) => {
  try {
    const { status, type, assignedTo, leadId, customerId, dateFrom, dateTo } = req.query;

    let query = {};

    if (status) query.status = status;
    if (type) query.type = type;
    if (assignedTo) query.assignedTo = assignedTo;
    if (leadId) query.leadId = leadId;
    if (customerId) query.customerId = customerId;
    
    if (dateFrom || dateTo) {
      query.scheduledDate = {};
      if (dateFrom) query.scheduledDate.$gte = new Date(dateFrom);
      if (dateTo) query.scheduledDate.$lte = new Date(dateTo);
    }

    const followUps = await FollowUp.find(query)
      .populate("leadId", "customerName firstName lastName companyName leadNumber mobileNumber phone whatsapp status assignedTo")
      .populate("customerId", "customerName companyName")
      .populate("assignedTo", "firstName lastName email")
      .sort({ scheduledDate: 1 });

    res.status(200).json({
      success: true,
      count: followUps.length,
      data: followUps,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get today's follow-ups
// @route   GET /api/crm/followups/today
// @access  Private/Admin
exports.getTodayFollowUps = async (req, res) => {
  try {
    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    const followUps = await FollowUp.find({
      scheduledDate: { $gte: startOfDay, $lte: endOfDay },
      status: "Scheduled",
    })
      .populate("leadId", "customerName firstName lastName companyName leadNumber mobileNumber phone whatsapp status assignedTo")
      .populate("customerId", "customerName companyName")
      .populate("assignedTo", "name email")
      .sort({ scheduledDate: 1 });

    res.status(200).json({
      success: true,
      count: followUps.length,
      data: followUps,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get overdue follow-ups
// @route   GET /api/crm/followups/overdue
// @access  Private/Admin
exports.getOverdueFollowUps = async (req, res) => {
  try {
    const today = new Date();
    today.setHours(0, 0, 0, 0);

    const followUps = await FollowUp.find({
      scheduledDate: { $lt: today },
      status: "Scheduled",
    })
      .populate("leadId", "customerName firstName lastName companyName leadNumber mobileNumber phone whatsapp status assignedTo")
      .populate("customerId", "customerName companyName")
      .populate("assignedTo", "name email")
      .sort({ scheduledDate: 1 });

    res.status(200).json({
      success: true,
      count: followUps.length,
      data: followUps,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Get single follow-up
// @route   GET /api/crm/followups/:id
// @access  Private/Admin
exports.getFollowUp = async (req, res) => {
  try {
    const followUp = await FollowUp.findById(req.params.id)
      .populate("leadId", "customerName firstName lastName companyName leadNumber mobileNumber phone whatsapp status assignedTo")
      .populate("customerId", "customerName companyName")
      .populate("assignedTo", "name email");

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: "Follow-up not found",
      });
    }

    res.status(200).json({
      success: true,
      data: followUp,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Update follow-up
// @route   PUT /api/crm/followups/:id
// @access  Private/Admin
exports.updateFollowUp = async (req, res) => {
  try {
    let followUp = await FollowUp.findById(req.params.id);

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: "Follow-up not found",
      });
    }

    const { createdBy, leadId, customerId, ...changes } = req.body;
    followUp = await FollowUp.findByIdAndUpdate(req.params.id, changes, {
      new: true,
      runValidators: true,
    });
    await syncLeadFollowUpDate(followUp.leadId);

    res.status(200).json({
      success: true,
      data: followUp,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Complete follow-up
// @route   PUT /api/crm/followups/:id/complete
// @access  Private/Admin
exports.completeFollowUp = async (req, res) => {
  try {
    let followUp = await FollowUp.findById(req.params.id);

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: "Follow-up not found",
      });
    }

    if (followUp.status === "Completed") {
      return res.status(400).json({ success: false, message: "This follow-up is already completed" });
    }

    const completedAt = new Date();
    followUp.status = "Completed";
    followUp.completedDate = completedAt;
    if (req.body.outcome) followUp.outcome = req.body.outcome;
    followUp.notes = req.body.notes || followUp.notes;

    // Schedule next follow-up if provided
    let nextFollowUp = null;
    if (req.body.nextFollowUpDate) {
      const nextDate = new Date(req.body.nextFollowUpDate);
      if (Number.isNaN(nextDate.getTime())) {
        return res.status(400).json({ success: false, message: "Invalid next follow-up date" });
      }
      nextFollowUp = await FollowUp.create({
        leadId: followUp.leadId,
        customerId: followUp.customerId,
        type: req.body.nextType || followUp.type,
        scheduledDate: nextDate,
        notes: req.body.nextNotes || "",
        assignedTo: followUp.assignedTo,
        createdBy: req.user._id,
      });
      followUp.nextFollowUpDate = nextDate;
    }

    await followUp.save();

    // Record the contact on the lead
    if (followUp.leadId) {
      const lead = await Lead.findById(followUp.leadId);
      if (lead) {
        lead.numberOfFollowUps = (lead.numberOfFollowUps || 0) + 1;
        lead.lastContactDate = completedAt;
        if (CONTACT_METHOD[followUp.type]) lead.lastContactMethod = CONTACT_METHOD[followUp.type];
        await lead.save();
        await LeadActivity.create({
          leadId: lead._id,
          type: LOG_TYPE[followUp.type] || "Activity Outcome",
          subject: `${followUp.type} follow-up completed`,
          description: followUp.notes || "",
          outcome: followUp.outcome || "",
          activityDate: completedAt,
          createdBy: req.user._id,
        });
      }
      await syncLeadFollowUpDate(followUp.leadId);
    }

    res.status(200).json({
      success: true,
      data: followUp,
      next: nextFollowUp,
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};

// @desc    Delete follow-up
// @route   DELETE /api/crm/followups/:id
// @access  Private/Admin
exports.deleteFollowUp = async (req, res) => {
  try {
    const followUp = await FollowUp.findById(req.params.id);

    if (!followUp) {
      return res.status(404).json({
        success: false,
        message: "Follow-up not found",
      });
    }

    await followUp.deleteOne();
    await syncLeadFollowUpDate(followUp.leadId);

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

// @desc    Get follow-up statistics
// @route   GET /api/crm/followups/stats
// @access  Private/Admin
exports.getFollowUpStats = async (req, res) => {
  try {
    const totalFollowUps = await FollowUp.countDocuments();
    const scheduled = await FollowUp.countDocuments({ status: "Scheduled" });
    const completed = await FollowUp.countDocuments({ status: "Completed" });
    const missed = await FollowUp.countDocuments({ status: "Missed" });
    const cancelled = await FollowUp.countDocuments({ status: "Cancelled" });

    const today = new Date();
    const startOfDay = new Date(today.setHours(0, 0, 0, 0));
    const endOfDay = new Date(today.setHours(23, 59, 59, 999));

    const todayFollowUps = await FollowUp.countDocuments({
      scheduledDate: { $gte: startOfDay, $lte: endOfDay },
    });

    const overdue = await FollowUp.countDocuments({
      scheduledDate: { $lt: startOfDay },
      status: "Scheduled",
    });

    // Follow-ups by type
    const byType = await FollowUp.aggregate([
      { $group: { _id: "$type", count: { $sum: 1 } } },
    ]);

    res.status(200).json({
      success: true,
      data: {
        totalFollowUps,
        scheduled,
        completed,
        missed,
        cancelled,
        todayFollowUps,
        overdue,
        byType,
      },
    });
  } catch (error) {
    res.status(400).json({
      success: false,
      message: error.message,
    });
  }
};
