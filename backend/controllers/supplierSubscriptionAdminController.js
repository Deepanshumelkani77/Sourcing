// Admin panel: supplier subscription plans and invoices.

const mongoose = require("mongoose");
const Supplier = require("../models/Supplier");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");
const { HttpError, handle, escapeRegex, logAudit } = require("../utils/supplierHelpers");
const { publicPlans, resolveSubscription, getPlan, PLAN_KEYS, CURRENCY } = require("../utils/supplierPlans");
const subscriptions = require("../services/supplierSubscriptionService");
const payments = require("../services/supplierPaymentGateway");
const offers = require("../services/supplierOfferService");
const paymentCurrency = require("../services/paymentCurrency");

const USER_FIELDS = "firstName lastName email";
const adminLabel = (u) => (u ? `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email : "Admin");

const loadSupplier = async (id) => {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, "Supplier not found");
  const supplier = await Supplier.findById(id);
  if (!supplier) throw new HttpError(404, "Supplier not found");
  return supplier;
};

const loadInvoice = async (req) => {
  if (!mongoose.isValidObjectId(req.params.invoiceId)) throw new HttpError(404, "Invoice not found");
  const invoice = await SupplierSubscriptionInvoice.findOne({ _id: req.params.invoiceId, supplier: req.params.id });
  if (!invoice) throw new HttpError(404, "Invoice not found");
  return invoice;
};

const subscriptionDetail = async (supplier) => {
  const sub = resolveSubscription(supplier);
  const invoices = await SupplierSubscriptionInvoice.find({ supplier: supplier._id })
    .populate("recordedBy", USER_FIELDS)
    .sort({ createdAt: -1 })
    .limit(50);
  const pending = invoices.find((i) => i.status === "pending") || null;
  if (pending) pending.bonusMonths = await offers.bonusMonthsForInvoice(pending); // shown only, not saved
  return {
    subscription: {
      ...sub,
      scheduledPlanName: sub.scheduledPlan ? getPlan(sub.scheduledPlan).name : null,
      lastPaidPlanName: sub.lastPaidPlan ? getPlan(sub.lastPaidPlan).name : null,
      pendingInvoice: pending,
    },
    offer: await offers.offerForSupplier(supplier._id),
    invoices,
    plans: publicPlans(),
    paymentMethods: SupplierSubscriptionInvoice.PAYMENT_METHODS,
    paymentsEnabled: payments.paymentsEnabled(),
    gateway: payments.status(),
  };
};

exports.getSubscription = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id);
  res.json({ success: true, data: await subscriptionDetail(supplier) });
});

// Assign a plan directly: payment received offline, a complimentary plan, or back to Free
exports.setPlan = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id);
  const { plan, months, amount, paymentMethod, paymentReference, note, applyOffer } = req.body || {};
  if (!PLAN_KEYS.includes(plan)) throw new HttpError(400, "Please choose a valid plan");
  if (paymentMethod && !SupplierSubscriptionInvoice.PAYMENT_METHODS.includes(paymentMethod)) {
    throw new HttpError(400, "Please choose a valid payment method");
  }
  if (plan === "free" && !String(note || "").trim()) throw new HttpError(400, "Please give a reason for moving this supplier to the Free plan");
  await subscriptions.adminSetPlan(supplier, { plan, months, amount, paymentMethod, paymentReference: String(paymentReference || "").trim(), note: String(note || "").trim(), applyOffer: applyOffer === true }, req);
  const fresh = await Supplier.findById(supplier._id);
  res.json({ success: true, message: plan === "free" ? "Supplier moved to the Free plan" : `${getPlan(plan).name} activated`, data: await subscriptionDetail(fresh) });
});

// Record the one-time platform setup fee as paid (offline payment or waived)
exports.recordSetupFee = handle(async (req, res) => {
  const supplier = await loadSupplier(req.params.id);
  const { amount, paymentMethod, paymentReference, note } = req.body || {};
  if (paymentMethod && !SupplierSubscriptionInvoice.PAYMENT_METHODS.includes(paymentMethod)) {
    throw new HttpError(400, "Please choose a valid payment method");
  }
  const invoice = await subscriptions.adminRecordSetupFee(supplier, { amount, paymentMethod, paymentReference: String(paymentReference || "").trim(), note: String(note || "").trim() }, req);
  const fresh = await Supplier.findById(supplier._id);
  res.json({ success: true, message: `Setup fee recorded · invoice ${invoice.invoiceNumber}`, data: await subscriptionDetail(fresh) });
});

exports.markInvoicePaid = handle(async (req, res) => {
  const invoice = await loadInvoice(req);
  const { paymentMethod, paymentReference, paidAt } = req.body || {};
  if (!SupplierSubscriptionInvoice.PAYMENT_METHODS.includes(paymentMethod)) throw new HttpError(400, "Please choose how the payment was received");
  if (paidAt && (Number.isNaN(new Date(paidAt).getTime()) || new Date(paidAt) > new Date())) throw new HttpError(400, "Payment date can't be in the future");
  await subscriptions.markInvoicePaid(invoice, {
    method: paymentMethod,
    reference: String(paymentReference || "").trim(),
    paidAt,
    recordedBy: req.user._id,
    req,
  });
  const supplier = await Supplier.findById(req.params.id);
  res.json({ success: true, message: `Payment recorded. ${invoice.planName} is now active.`, data: await subscriptionDetail(supplier) });
});

exports.cancelInvoice = handle(async (req, res) => {
  const invoice = await loadInvoice(req);
  const reason = String(req.body?.reason || "").trim();
  if (!reason) throw new HttpError(400, "Please give a reason for cancelling this invoice");
  await subscriptions.cancelInvoice(invoice, { reason, byName: adminLabel(req.user), req });
  const supplier = await Supplier.findById(req.params.id);
  res.json({ success: true, message: "Invoice cancelled", data: await subscriptionDetail(supplier) });
});

// Asks Razorpay for payments on this invoice's orders and applies any that were missed
exports.syncPayment = handle(async (req, res) => {
  const invoice = await loadInvoice(req);
  if (!payments.paymentsEnabled()) throw new HttpError(400, "Online payments are not configured");
  if (!invoice.gateway?.orderId && !(invoice.paymentAttempts || []).length) throw new HttpError(400, "No online payment was started for this invoice");
  const result = await payments.reconcileInvoice(invoice, { req });
  const supplier = await Supplier.findById(req.params.id);
  const message = {
    paid: "Payment found and applied. The plan is now active.",
    already_paid: "This invoice is already paid.",
    refund_required: "A payment was found for an invoice that can't take it. It is flagged for refund.",
    failed: "The latest payment attempt failed.",
  }[result.state] || "No completed payment found on Razorpay yet.";
  res.json({ success: true, message, data: await subscriptionDetail(supplier) });
});

// A payment flagged for refund (paid after cancellation / paid twice): refund it through
// Razorpay, or record that it was handled another way.
exports.resolvePayment = handle(async (req, res) => {
  const invoice = await loadInvoice(req);
  const att = invoice.attention || {};
  if (!att.reason || att.resolvedAt) throw new HttpError(400, "There is nothing to resolve on this invoice");
  const action = String(req.body?.action || "");
  const note = String(req.body?.note || "").trim();
  if (!["refund", "dismiss"].includes(action)) throw new HttpError(400, "Choose how this payment was handled");
  if (action === "dismiss" && !note) throw new HttpError(400, "Please describe how the payment was handled");

  let resolution = note;
  if (action === "refund") {
    const refund = await payments.refundPayment(att.paymentId, att.amount, { invoiceNumber: invoice.invoiceNumber, reason: att.reason });
    resolution = `Refunded through Razorpay (refund ${refund.id})${note ? `: ${note}` : ""}`;
  }
  invoice.attention.resolvedAt = new Date();
  invoice.attention.resolvedByName = adminLabel(req.user);
  invoice.attention.resolution = resolution;
  await invoice.save();
  await logAudit(req, {
    supplier: invoice.supplier,
    action: "subscription_payment_resolved",
    entityId: invoice.supplier,
    summary: `Payment ${att.paymentId} on invoice ${invoice.invoiceNumber}: ${resolution}`,
  });
  const supplier = await Supplier.findById(req.params.id);
  res.json({ success: true, message: action === "refund" ? "Refund started. Razorpay returns the money to the supplier in 5–7 working days." : "Marked as resolved", data: await subscriptionDetail(supplier) });
});

// First-purchase offer: settings and results
exports.getOffer = handle(async (req, res) => {
  res.json({ success: true, data: await offers.adminView() });
});

exports.updateOffer = handle(async (req, res) => {
  const { enabled, endsOn } = req.body || {};
  const data = await offers.updateSettings({ enabled, endsOn }, req);
  res.json({ success: true, message: enabled ? "The offer is now on" : "The offer is now off", data });
});

// Exchange rate used to charge CNY invoices in INR through Razorpay
exports.getPaymentSettings = handle(async (req, res) => {
  res.json({ success: true, data: await paymentCurrency.adminView() });
});

exports.updatePaymentSettings = handle(async (req, res) => {
  const before = await paymentCurrency.adminView();
  const data = await paymentCurrency.updateSettings({ cnyToInr: req.body?.cnyToInr }, adminLabel(req.user));
  await logAudit(req, {
    action: "payment_rate_updated",
    entityType: "settings",
    summary: `Online payment rate changed from ${before.rate || "off"} to ${data.rate || "off"} (1 CNY = INR)`,
  });
  res.json({ success: true, message: data.rate ? `Online payments are now charged in INR at 1 CNY = ₹${data.rate}` : "Online payments are now charged in CNY (cards only)", data });
});

// All subscription invoices across suppliers, for the billing list
exports.listInvoices = handle(async (req, res) => {
  const { status, plan, search } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 25, 100);
  const filter = {};
  if (["pending", "paid", "cancelled"].includes(status)) filter.status = status;
  if (plan === "warehouse" || plan === "setup") filter.product = plan;
  else if (PLAN_KEYS.includes(plan)) filter.plan = plan;
  if (search && String(search).trim()) {
    const rx = { $regex: escapeRegex(String(search).trim()), $options: "i" };
    const ids = await Supplier.distinct("_id", { $or: [{ companyName: rx }, { supplierCode: rx }] });
    filter.$or = [{ invoiceNumber: rx }, { supplier: { $in: ids } }];
  }
  const [items, total] = await Promise.all([
    SupplierSubscriptionInvoice.find(filter)
      .populate("supplier", "supplierCode companyName")
      .populate("recordedBy", USER_FIELDS)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    SupplierSubscriptionInvoice.countDocuments(filter),
  ]);
  res.json({ success: true, data: items, pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) } });
});

// Figures for the supplier dashboard
exports.subscriptionStats = async () => {
  const now = new Date();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1);
  const activePaid = { isArchived: false, "subscription.plan": { $in: ["basic", "professional", "enterprise"] }, "subscription.currentPeriodEnd": { $gt: now } };
  const [planAgg, pendingAgg, revenueAgg, expiringSoon, pendingList, needsAttention] = await Promise.all([
    Supplier.aggregate([{ $match: activePaid }, { $group: { _id: "$subscription.plan", count: { $sum: 1 } } }]),
    SupplierSubscriptionInvoice.aggregate([{ $match: { status: "pending" } }, { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } }]),
    SupplierSubscriptionInvoice.aggregate([{ $match: { status: "paid", paidAt: { $gte: startOfMonth } } }, { $group: { _id: null, amount: { $sum: "$amount" }, count: { $sum: 1 } } }]),
    Supplier.countDocuments({ ...activePaid, "subscription.currentPeriodEnd": { $gt: now, $lte: new Date(now.getTime() + 7 * 864e5) } }),
    SupplierSubscriptionInvoice.find({ status: "pending" }).populate("supplier", "supplierCode companyName").sort({ createdAt: -1 }).limit(6),
    SupplierSubscriptionInvoice.find({ "attention.reason": { $ne: "" }, "attention.resolvedAt": { $exists: false } })
      .populate("supplier", "supplierCode companyName")
      .select("invoiceNumber supplier attention currency")
      .limit(10),
  ]);
  const byPlan = planAgg.reduce((m, r) => ({ ...m, [r._id]: r.count }), {});
  const totalSuppliers = await Supplier.countDocuments({ isArchived: false });
  const paidCount = Object.values(byPlan).reduce((a, b) => a + b, 0);
  byPlan.free = Math.max(totalSuppliers - paidCount, 0);
  const mrr = ["basic", "professional", "enterprise"].reduce((s, k) => s + (byPlan[k] || 0) * getPlan(k).price, 0);
  return {
    byPlan,
    paid: paidCount,
    mrr,
    currency: CURRENCY,
    pendingInvoices: pendingAgg[0]?.count || 0,
    pendingAmount: pendingAgg[0]?.amount || 0,
    revenueThisMonth: revenueAgg[0]?.amount || 0,
    paymentsThisMonth: revenueAgg[0]?.count || 0,
    expiringSoon,
    pending: pendingList,
    needsAttention,
    gateway: payments.status(),
  };
};
