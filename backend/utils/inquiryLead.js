// Shared "convert a website inquiry into a CRM lead" handler, used by
// contact submissions, product requests and service requests.
const mongoose = require("mongoose");
const Lead = require("../models/Lead");
const LeadActivity = require("../models/LeadActivity");

const adminName = (u) => (u ? [u.firstName, u.lastName].filter(Boolean).join(" ") || u.email || "Admin" : "Admin");
const escapeRe = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

async function findDuplicateLead({ email, phone }) {
  const or = [];
  if (email) or.push({ email: new RegExp(`^${escapeRe(String(email).trim())}$`, "i") });
  const d = String(phone || "").replace(/\D/g, "").slice(-10);
  if (d.length >= 7) or.push({ phone: new RegExp(`${d}$`) }, { mobileNumber: new RegExp(`${d}$`) });
  if (!or.length) return null;
  return Lead.findOne({ $or: or }).select("leadNumber customerName status").lean();
}

/**
 * makeConvertHandler({ Model, label, leadField, build })
 *  - build(doc) -> lead fields (customerName, email, phone, productRequirement, …)
 * Body: { phone?, force?, linkLeadId? }
 */
const makeConvertHandler = ({ Model, label, leadField = "lead", build, afterLink }) => async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: `${label} not found` });
    const doc = await Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ success: false, message: `${label} not found` });

    if (doc[leadField]) {
      const existing = await Lead.findById(doc[leadField]).select("leadNumber customerName").lean();
      if (existing) return res.status(409).json({ success: false, message: `Already linked to lead ${existing.leadNumber}`, lead: existing });
    }

    const info = build(doc);
    const phone = String(req.body.phone || info.phone || "").trim();
    let lead;
    let linked = false;

    if (req.body.linkLeadId) {
      if (!mongoose.isValidObjectId(req.body.linkLeadId)) return res.status(400).json({ success: false, message: "Invalid lead" });
      lead = await Lead.findById(req.body.linkLeadId).select("leadNumber customerName");
      if (!lead) return res.status(404).json({ success: false, message: "Lead not found" });
      linked = true;
    } else {
      if (!phone || phone.replace(/\D/g, "").length < 6) {
        return res.status(400).json({ success: false, needPhone: true, message: "Add the customer's phone number to create a lead" });
      }
      if (!req.body.force) {
        const dup = await findDuplicateLead({ email: info.email, phone });
        if (dup) return res.status(409).json({ success: false, duplicate: dup, message: `A lead for this customer already exists (${dup.leadNumber})` });
      }
      lead = await Lead.create({
        source: "Website",
        dataSource: "Website",
        leadCapturedBy: "Website",
        country: "India",
        ...info,
        phone,
        mobileNumber: info.mobileNumber || phone,
        createdBy: req.user?._id,
      });
    }

    await LeadActivity.create({
      leadId: lead._id,
      type: "System",
      subject: linked ? `${label} linked` : `Created from ${label.toLowerCase()}`,
      description: `${linked ? "Linked to" : "Lead created from"} ${label.toLowerCase()} by ${adminName(req.user)}.${info.productRequirement ? `\n${info.productRequirement}` : ""}`,
      createdBy: req.user?._id,
    }).catch(() => {});

    doc[leadField] = lead._id;
    if (afterLink) afterLink(doc, { phone, linked });
    await doc.save({ validateModifiedOnly: true });

    res.status(linked ? 200 : 201).json({ success: true, linked, lead: { _id: lead._id, leadNumber: lead.leadNumber, customerName: lead.customerName } });
  } catch (error) {
    res.status(400).json({ success: false, message: error.message });
  }
};

module.exports = { makeConvertHandler, findDuplicateLead, adminName };
