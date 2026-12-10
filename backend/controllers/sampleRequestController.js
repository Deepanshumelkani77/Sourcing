const mongoose = require("mongoose");
const SampleRequest = require("../models/SampleRequest");
const {
  SAMPLE_STATUSES,
  SAMPLE_PURPOSES,
  ORDER_TIMELINES,
  PRIORITIES,
  PAYMENT_STATUSES,
} = require("../models/SampleRequest");
const Product = require("../models/Product");
const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");
const { sendSampleRequestReceivedEmail } = require("../services/emailService");

const OPEN_STATUSES = ["new", "in_review", "approved", "dispatched"];
const EMAIL_RE = /^\S+@\S+\.\S+$/;

const STATUS_LABELS = {
  new: "New",
  in_review: "In review",
  approved: "Approved",
  dispatched: "Dispatched",
  delivered: "Delivered",
  completed: "Completed",
  rejected: "Rejected",
  cancelled: "Cancelled",
};

const PURPOSE_LABELS = {
  quality_evaluation: "Quality evaluation",
  client_approval: "Client approval",
  testing_certification: "Testing / certification",
  market_research: "Market research",
  other: "Other",
};

const str = (v, max = 2000) => (typeof v === "string" ? v.trim().slice(0, max) : "");
const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const adminName = (u) => [u?.firstName, u?.lastName].filter(Boolean).join(" ") || u?.email || "Admin";
const isId = (v) => mongoose.Types.ObjectId.isValid(v);

/* ------------------------------------------------------------------ */
/* Customer: submit a sample request                                   */
/* ------------------------------------------------------------------ */

const submitSampleRequest = async (req, res) => {
  try {
    const b = req.body || {};
    const addr = b.shippingAddress || {};

    const data = {
      firstName: str(b.firstName, 50),
      lastName: str(b.lastName, 50),
      email: str(b.email, 120).toLowerCase(),
      phone: str(b.phone, 30),
      companyName: str(b.companyName, 150),
      designation: str(b.designation, 80),
      gstNumber: str(b.gstNumber, 20),
      sampleQuantity: parseInt(b.sampleQuantity, 10),
      specifications: str(b.specifications, 1000),
      purpose: SAMPLE_PURPOSES.includes(b.purpose) ? b.purpose : "quality_evaluation",
      expectedOrderQuantity: str(b.expectedOrderQuantity, 100),
      orderTimeline: ORDER_TIMELINES.includes(b.orderTimeline) ? b.orderTimeline : "exploring",
      message: str(b.message, 2000),
      chargesAccepted: b.chargesAccepted === true || b.chargesAccepted === "true",
      shippingAddress: {
        line1: str(addr.line1, 200),
        line2: str(addr.line2, 200),
        city: str(addr.city, 80),
        state: str(addr.state, 80),
        postalCode: str(addr.postalCode, 20),
        country: str(addr.country, 80) || "India",
      },
    };

    const missing = [];
    if (!data.firstName) missing.push("first name");
    if (!data.lastName) missing.push("last name");
    if (!data.email) missing.push("email");
    if (!data.phone) missing.push("phone");
    if (!data.shippingAddress.line1) missing.push("address");
    if (!data.shippingAddress.city) missing.push("city");
    if (!data.shippingAddress.postalCode) missing.push("postal code");
    if (missing.length) {
      return res.status(400).json({ success: false, message: `Please provide your ${missing.join(", ")}.` });
    }
    if (!EMAIL_RE.test(data.email)) {
      return res.status(400).json({ success: false, message: "Please enter a valid email address." });
    }
    if (!Number.isInteger(data.sampleQuantity) || data.sampleQuantity < 1 || data.sampleQuantity > 1000) {
      return res.status(400).json({ success: false, message: "Sample quantity must be between 1 and 1000." });
    }
    if (!data.chargesAccepted) {
      return res.status(400).json({
        success: false,
        message: "Please accept that sample and courier charges may apply.",
      });
    }

    if (!isId(b.productId)) {
      return res.status(400).json({ success: false, message: "Invalid product." });
    }
    const product = await Product.findById(b.productId).select("productName slug images status").lean();
    if (!product || product.status === "inactive") {
      return res.status(404).json({ success: false, message: "Product not found." });
    }

    // One open request per customer per product keeps the queue clean
    const open = await SampleRequest.findOne({
      userId: req.user._id,
      productId: product._id,
      status: { $in: OPEN_STATUSES },
    })
      .select("requestNumber status")
      .lean();
    if (open) {
      return res.status(409).json({
        success: false,
        message: `You already have an open sample request (${open.requestNumber}) for this product. Our team will contact you shortly.`,
        requestNumber: open.requestNumber,
      });
    }

    const request = await SampleRequest.create({
      ...data,
      userId: req.user._id,
      productId: product._id,
      productName: product.productName,
      productSlug: product.slug || "",
      productImage: (product.images || [])[0] || "",
      statusHistory: [{ status: "new", note: "Submitted from the website", byName: "Customer" }],
    });

    // Confirmation email is best-effort: never fail the request because of it
    sendSampleRequestReceivedEmail(request.email, {
      name: request.firstName,
      requestNumber: request.requestNumber,
      productName: request.productName,
      sampleQuantity: request.sampleQuantity,
    }).catch((err) => console.error("sample request email:", err.message));

    return res.status(201).json({
      success: true,
      message: "Sample request submitted successfully",
      request: {
        _id: request._id,
        requestNumber: request.requestNumber,
        status: request.status,
        productName: request.productName,
        createdAt: request.createdAt,
      },
    });
  } catch (error) {
    console.error("submitSampleRequest:", error);
    return res.status(500).json({ success: false, message: "Unable to submit sample request" });
  }
};

// Customer: their own sample requests
const getMySampleRequests = async (req, res) => {
  try {
    const requests = await SampleRequest.find({ userId: req.user._id })
      .select("requestNumber productName productSlug productImage sampleQuantity status shipment.courier shipment.trackingNumber shipment.trackingUrl createdAt")
      .sort({ createdAt: -1 })
      .lean();
    return res.json({ success: true, requests });
  } catch (error) {
    console.error("getMySampleRequests:", error);
    return res.status(500).json({ success: false, message: "Unable to load sample requests" });
  }
};

/* ------------------------------------------------------------------ */
/* Admin (CRM)                                                         */
/* ------------------------------------------------------------------ */

const listSampleRequests = async (req, res) => {
  try {
    const { search, status, priority, purpose, assignedTo, from, to } = req.query;
    const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
    const limit = Math.min(Math.max(parseInt(req.query.limit, 10) || 20, 1), 100);

    const query = {};
    if (status === "open") query.status = { $in: OPEN_STATUSES };
    else if (SAMPLE_STATUSES.includes(status)) query.status = status;
    if (PRIORITIES.includes(priority)) query.priority = priority;
    if (SAMPLE_PURPOSES.includes(purpose)) query.purpose = purpose;
    if (assignedTo === "unassigned") query.assignedTo = null;
    else if (isId(assignedTo)) query.assignedTo = assignedTo;
    if (from || to) {
      query.createdAt = {};
      if (from && !isNaN(Date.parse(from))) query.createdAt.$gte = new Date(from);
      if (to && !isNaN(Date.parse(to))) {
        const end = new Date(to);
        end.setHours(23, 59, 59, 999);
        query.createdAt.$lte = end;
      }
      if (!Object.keys(query.createdAt).length) delete query.createdAt;
    }
    if (search && String(search).trim()) {
      const rx = new RegExp(escapeRegex(String(search).trim().slice(0, 100)), "i");
      query.$or = [
        { requestNumber: rx },
        { firstName: rx },
        { lastName: rx },
        { email: rx },
        { phone: rx },
        { companyName: rx },
        { productName: rx },
        { "shippingAddress.city": rx },
      ];
    }

    const [items, total, statusAgg, thisMonth] = await Promise.all([
      SampleRequest.find(query)
        .select("-statusHistory -adminNotes")
        .populate("assignedTo", "firstName lastName email")
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SampleRequest.countDocuments(query),
      SampleRequest.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
      SampleRequest.countDocuments({
        createdAt: { $gte: new Date(new Date().getFullYear(), new Date().getMonth(), 1) },
      }),
    ]);

    const byStatus = Object.fromEntries(SAMPLE_STATUSES.map((s) => [s, 0]));
    statusAgg.forEach((s) => {
      if (s._id in byStatus) byStatus[s._id] = s.count;
    });
    const all = Object.values(byStatus).reduce((a, b) => a + b, 0);

    return res.json({
      success: true,
      requests: items,
      pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) },
      stats: {
        total: all,
        open: OPEN_STATUSES.reduce((a, s) => a + byStatus[s], 0),
        thisMonth,
        byStatus,
      },
    });
  } catch (error) {
    console.error("listSampleRequests:", error);
    return res.status(500).json({ success: false, message: "Unable to fetch sample requests" });
  }
};

const getSampleRequest = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: "Sample request not found" });
    const request = await SampleRequest.findById(req.params.id)
      .populate("userId", "firstName lastName email phone")
      .populate("productId", "productName slug images status")
      .populate("assignedTo", "firstName lastName email")
      .populate("lead", "leadNumber status customerName")
      .lean();
    if (!request) return res.status(404).json({ success: false, message: "Sample request not found" });
    return res.json({ success: true, request });
  } catch (error) {
    console.error("getSampleRequest:", error);
    return res.status(500).json({ success: false, message: "Unable to fetch sample request" });
  }
};

const updateSampleRequest = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: "Sample request not found" });
    const request = await SampleRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Sample request not found" });

    const b = req.body || {};
    const note = str(b.note, 1000);

    if (b.priority !== undefined) {
      if (!PRIORITIES.includes(b.priority)) return res.status(400).json({ success: false, message: "Invalid priority" });
      request.priority = b.priority;
    }
    if (b.assignedTo !== undefined) {
      if (b.assignedTo && !isId(b.assignedTo)) return res.status(400).json({ success: false, message: "Invalid assignee" });
      request.assignedTo = b.assignedTo || null;
    }
    if (b.adminNotes !== undefined) request.adminNotes = str(b.adminNotes, 4000);
    if (b.rejectionReason !== undefined) request.rejectionReason = str(b.rejectionReason, 1000);

    if (b.sampleCost && typeof b.sampleCost === "object") {
      const { amount, paymentStatus } = b.sampleCost;
      if (amount !== undefined) {
        const n = Number(amount);
        if (!Number.isFinite(n) || n < 0) return res.status(400).json({ success: false, message: "Invalid sample cost" });
        request.sampleCost.amount = n;
      }
      if (paymentStatus !== undefined) {
        if (!PAYMENT_STATUSES.includes(paymentStatus)) return res.status(400).json({ success: false, message: "Invalid payment status" });
        request.sampleCost.paymentStatus = paymentStatus;
      }
    }

    if (b.shipment && typeof b.shipment === "object") {
      ["courier", "trackingNumber", "trackingUrl"].forEach((k) => {
        if (b.shipment[k] !== undefined) request.shipment[k] = str(b.shipment[k], k === "trackingUrl" ? 300 : 80);
      });
      if (request.shipment.trackingUrl && !/^https?:\/\//i.test(request.shipment.trackingUrl)) {
        return res.status(400).json({ success: false, message: "Tracking link must start with http:// or https://" });
      }
    }

    let statusChanged = false;
    if (b.status !== undefined && b.status !== request.status) {
      if (!SAMPLE_STATUSES.includes(b.status)) return res.status(400).json({ success: false, message: "Invalid status" });
      if (b.status === "rejected" && !request.rejectionReason) {
        return res.status(400).json({ success: false, message: "Please give a reason for rejecting this request" });
      }
      if (b.status === "dispatched" && !request.shipment.courier) {
        return res.status(400).json({ success: false, message: "Add the courier name before marking as dispatched" });
      }
      request.status = b.status;
      statusChanged = true;
      if (b.status === "dispatched" && !request.shipment.dispatchedAt) request.shipment.dispatchedAt = new Date();
      if (b.status === "delivered") {
        if (!request.shipment.dispatchedAt) request.shipment.dispatchedAt = new Date();
        if (!request.shipment.deliveredAt) request.shipment.deliveredAt = new Date();
      }
    }

    if (statusChanged || note) {
      request.statusHistory.push({
        status: request.status,
        note: note || (b.status === "rejected" ? request.rejectionReason : ""),
        by: req.user?._id || null,
        byName: adminName(req.user),
      });
    }

    await request.save();
    await request.populate([
      { path: "assignedTo", select: "firstName lastName email" },
      { path: "lead", select: "leadNumber status customerName" },
      { path: "productId", select: "productName slug images status" },
      { path: "userId", select: "firstName lastName email phone" },
    ]);
    return res.json({ success: true, message: "Sample request updated", request });
  } catch (error) {
    console.error("updateSampleRequest:", error);
    return res.status(500).json({ success: false, message: "Unable to update sample request" });
  }
};

// Turn a sample request into a CRM lead so the sales pipeline can follow it up
const convertSampleRequestToLead = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: "Sample request not found" });
    const request = await SampleRequest.findById(req.params.id);
    if (!request) return res.status(404).json({ success: false, message: "Sample request not found" });

    if (request.lead) {
      const existing = await Lead.findById(request.lead).select("leadNumber").lean();
      if (existing) {
        return res.status(409).json({
          success: false,
          message: `Already linked to lead ${existing.leadNumber}`,
          lead: existing,
        });
      }
    }

    const a = request.shippingAddress || {};
    const requirement = [
      `Sample request ${request.requestNumber}: ${request.sampleQuantity} sample(s) of ${request.productName}.`,
      request.specifications && `Specifications: ${request.specifications}`,
      `Purpose: ${PURPOSE_LABELS[request.purpose] || request.purpose}.`,
      request.expectedOrderQuantity && `Expected order quantity: ${request.expectedOrderQuantity}.`,
      request.message && `Customer note: ${request.message}`,
    ]
      .filter(Boolean)
      .join("\n");

    const lead = await Lead.create({
      firstName: request.firstName,
      lastName: request.lastName,
      customerName: `${request.firstName} ${request.lastName}`.trim(),
      phone: request.phone,
      email: request.email,
      companyName: request.companyName,
      city: a.city || "",
      state: a.state || "",
      country: a.country || "India",
      productInterest: request.productName,
      productId: request.productId,
      productRequirement: requirement,
      productSpecifications: request.specifications,
      quantity: request.expectedOrderQuantity,
      source: "Website",
      subSource: "Sample Request",
      dataSource: "Website",
      leadCapturedBy: "Website",
      priority: request.priority === "urgent" || request.priority === "high" ? "High" : "Medium",
      assignedTo: request.assignedTo || undefined,
      notes: request.adminNotes,
      createdBy: req.user?._id,
    });

    await LeadActivity.create({
      leadId: lead._id,
      type: "System",
      subject: "Created from sample request",
      description: `Lead created from sample request ${request.requestNumber} by ${adminName(req.user)}.`,
      createdBy: req.user?._id,
    }).catch((err) => console.error("sample lead activity:", err.message));

    request.lead = lead._id;
    request.statusHistory.push({
      status: request.status,
      note: `Converted to lead ${lead.leadNumber}`,
      by: req.user?._id || null,
      byName: adminName(req.user),
    });
    await request.save();

    return res.status(201).json({
      success: true,
      message: `Lead ${lead.leadNumber} created`,
      lead: { _id: lead._id, leadNumber: lead.leadNumber, status: lead.status, customerName: lead.customerName },
    });
  } catch (error) {
    console.error("convertSampleRequestToLead:", error);
    return res.status(500).json({ success: false, message: error.message || "Unable to create lead" });
  }
};

const deleteSampleRequest = async (req, res) => {
  try {
    if (!isId(req.params.id)) return res.status(404).json({ success: false, message: "Sample request not found" });
    const deleted = await SampleRequest.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: "Sample request not found" });
    return res.json({ success: true, message: "Sample request deleted" });
  } catch (error) {
    console.error("deleteSampleRequest:", error);
    return res.status(500).json({ success: false, message: "Unable to delete sample request" });
  }
};

module.exports = {
  submitSampleRequest,
  getMySampleRequests,
  listSampleRequests,
  getSampleRequest,
  updateSampleRequest,
  convertSampleRequestToLead,
  deleteSampleRequest,
  STATUS_LABELS,
};
