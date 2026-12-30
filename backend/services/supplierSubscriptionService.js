// Supplier subscription lifecycle: plan requests, invoices, activation,
// renewals, downgrades and expiry. Controllers (portal and admin) and the
// future payment gateway webhook all go through these functions, so the rules
// live in one place.
//
// Rules
// - Free → paid, or paid → higher plan: an invoice is raised. The plan starts
//   when the invoice is paid, with a new billing period. On upgrades the unused
//   value of the current plan is credited against the invoice.
// - First purchase: while the offer runs, the plan continues for a free month
//   after the paid one (see supplierOfferService.js). Free time has no credit
//   value, and any of it left over ends when the supplier upgrades.
// - Same paid plan: renewal, allowed within RENEWAL_WINDOW_DAYS of the end (or
//   after it lapsed). Paying extends the period from the current end date.
// - Paid → lower paid plan or Free: takes effect when the current period ends.
//   A lower paid plan is invoiced at that point.
// - One pending invoice at a time; a new request replaces the previous one.

const Supplier = require("../models/Supplier");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");
const { HttpError, logAudit } = require("../utils/supplierHelpers");
const offers = require("./supplierOfferService");
const {
  CURRENCY,
  BILLING_PERIOD_MONTHS,
  INVOICE_DUE_DAYS,
  RENEWAL_WINDOW_DAYS,
  PLANS,
  DAY,
  getPlan,
  isPaidPlan,
  addMonths,
  resolveSubscription,
} = require("../utils/supplierPlans");

const fmtDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

// Unused value of the current paid period, rounded down to whole rupees.
// Only time that was paid for counts; free months from an offer are left out.
const unusedCredit = (sub, now = new Date()) => {
  if (!isPaidPlan(sub.plan) || !sub.currentPeriodStart || !sub.currentPeriodEnd) return 0;
  const start = new Date(sub.currentPeriodStart).getTime();
  const end = new Date(sub.currentPeriodEnd).getTime();
  if (end <= now.getTime() || end <= start) return 0;
  // Length of [from, end] without the free months
  const paidTime = (from) => {
    const bonusStart = sub.bonusEnd ? new Date(sub.bonusStart).getTime() : 0;
    const bonusEnd = sub.bonusEnd ? new Date(sub.bonusEnd).getTime() : 0;
    const free = Math.max(Math.min(bonusEnd, end) - Math.max(bonusStart, from), 0);
    return end - from - free;
  };
  const total = paidTime(start);
  if (total <= 0) return 0;
  const months = Math.max(Math.round(total / (30 * DAY)), 1);
  const value = getPlan(sub.plan).price * months;
  return Math.floor((value * paidTime(Math.max(now.getTime(), start))) / total);
};

/**
 * Works out what choosing `planKey` would do, without changing anything.
 * `offer` is the running offer if this supplier can use it (offerForSupplier).
 * Returns { action, plan, amount, credit, listPrice, bonusMonths, startsAt, message }.
 */
const quotePlanChange = (supplier, planKey, { offer = null, now = new Date() } = {}) => {
  const target = PLANS[planKey];
  if (!target) throw new HttpError(400, "Please choose a valid plan");
  const sub = resolveSubscription(supplier, now);
  const base = { plan: target.key, planName: target.name, currency: CURRENCY, listPrice: target.price, credit: 0, amount: 0, bonusMonths: 0 };
  const bonusFor = (amount) => (amount > 0 && offer ? offer.freeMonths : 0);
  const bonusText = (months) => (months ? ` The ${months === 1 ? "month" : `${months} months`} after that ${months === 1 ? "is" : "are"} free.` : "");

  // Already on this plan
  if (target.key === sub.plan) {
    if (target.key === "free") throw new HttpError(400, "You are already on the Free plan");
    if (sub.cancelAtPeriodEnd || sub.scheduledPlan) {
      return { ...base, action: "resume", message: `Keep your ${target.name}. It will continue after ${fmtDate(sub.currentPeriodEnd)} once renewed.` };
    }
    if (!sub.canRenew) {
      const opens = new Date(new Date(sub.currentPeriodEnd).getTime() - RENEWAL_WINDOW_DAYS * DAY);
      throw new HttpError(400, `Your ${target.name} is active until ${fmtDate(sub.currentPeriodEnd)}. You can renew it from ${fmtDate(opens)}.`);
    }
    const startsAt = new Date(sub.currentPeriodEnd);
    const amount = target.price * BILLING_PERIOD_MONTHS;
    const bonusMonths = bonusFor(amount);
    return {
      ...base,
      action: "renewal",
      amount,
      bonusMonths,
      startsAt,
      message: `Renew your ${target.name} for another month, from ${fmtDate(startsAt)} to ${fmtDate(addMonths(startsAt, BILLING_PERIOD_MONTHS))}.${bonusText(bonusMonths)}`,
    };
  }

  // Moving down: never cut short a period that has been paid for
  if (target.rank < sub.rank) {
    if (target.key === "free") {
      return { ...base, action: "downgrade_free", startsAt: sub.currentPeriodEnd, message: `Your ${sub.planName} stays active until ${fmtDate(sub.currentPeriodEnd)}, then your account moves to the Free plan.` };
    }
    return {
      ...base,
      action: "downgrade",
      amount: target.price * BILLING_PERIOD_MONTHS,
      startsAt: sub.currentPeriodEnd,
      message: `Your ${sub.planName} stays active until ${fmtDate(sub.currentPeriodEnd)}. You'll then be invoiced for the ${target.name}, which starts once it is paid.`,
    };
  }

  // Moving up: starts as soon as the invoice is paid
  const listPrice = target.price * BILLING_PERIOD_MONTHS;
  const credit = Math.min(unusedCredit(sub, now), listPrice);
  const bonusMonths = bonusFor(listPrice - credit);
  return {
    ...base,
    action: sub.plan === "free" ? "subscribe" : "upgrade",
    listPrice,
    credit,
    amount: listPrice - credit,
    bonusMonths,
    startsAt: null,
    message:
      (sub.plan === "free"
        ? `Your ${target.name} starts as soon as your payment is confirmed and runs for one month.`
        : `Your ${target.name} starts as soon as your payment is confirmed, with a new one-month billing period. The unused paid time on your ${sub.planName} is credited.${sub.bonusEnd ? ` Your free month on the ${sub.planName} ends when you upgrade.` : ""}`) +
      bonusText(bonusMonths),
  };
};

const cancelInvoiceDoc = async (invoice, { reason, byName }) => {
  invoice.status = "cancelled";
  invoice.cancelledAt = new Date();
  invoice.cancelReason = reason || "";
  invoice.cancelledByName = byName || "";
  await invoice.save();
};

const cancelPendingInvoices = async (supplierId, { reason, byName }) => {
  // Plan invoices only: an unpaid warehouse add-on invoice stays open
  const pending = await SupplierSubscriptionInvoice.find({ supplier: supplierId, status: "pending", product: { $ne: "warehouse" } });
  for (const inv of pending) await cancelInvoiceDoc(inv, { reason, byName });
  return pending.length;
};

const createInvoice = async (supplier, { plan, kind, listPrice, credit = 0, amount, bonusMonths = 0, via, byName, months = BILLING_PERIOD_MONTHS, notes = "" }) => {
  const invoice = await SupplierSubscriptionInvoice.create({
    supplier: supplier._id,
    plan: plan.key,
    planName: plan.name,
    kind,
    months,
    bonusMonths,
    currency: CURRENCY,
    listPrice,
    credit,
    amount,
    status: "pending",
    dueDate: new Date(Date.now() + INVOICE_DUE_DAYS * DAY),
    requestedVia: via,
    requestedByName: byName,
    notes,
  });
  await Supplier.updateOne({ _id: supplier._id }, { $set: { "subscription.pendingInvoice": invoice._id } });
  supplier.subscription.pendingInvoice = invoice._id;
  return invoice;
};

/**
 * Applies a supplier's plan choice. `actor` = { req, name, via } for the audit trail.
 * Returns { action, invoice?, message }.
 */
const requestPlanChange = async (supplier, planKey, actor) => {
  const quote = quotePlanChange(supplier, planKey, { offer: await offers.offerForSupplier(supplier._id) });
  const target = getPlan(planKey);
  const sub = resolveSubscription(supplier);
  const audit = (action, summary, changes = []) =>
    logAudit(actor.req, { supplier: supplier._id, action, entityId: supplier._id, summary, changes, actorName: actor.via === "admin" ? undefined : actor.name });

  if (quote.action === "resume") {
    await resumeSubscription(supplier, actor);
    return { action: "resume", message: `Your ${target.name} will continue. Renew it before ${fmtDate(sub.currentPeriodEnd)} to keep your features.` };
  }

  if (quote.action === "downgrade_free" || quote.action === "downgrade") {
    await cancelPendingInvoices(supplier._id, { reason: "Replaced by a plan change", byName: actor.name });
    supplier.subscription.cancelAtPeriodEnd = true;
    supplier.subscription.scheduledPlan = quote.action === "downgrade" ? target.key : null;
    supplier.subscription.pendingInvoice = undefined;
    await supplier.save();
    await audit(
      "subscription_downgrade_scheduled",
      `Plan change scheduled: ${sub.planName} → ${target.name} on ${fmtDate(sub.currentPeriodEnd)}`,
      [{ field: "subscription.plan", from: sub.plan, to: target.key }]
    );
    return { action: quote.action, message: quote.message };
  }

  // subscribe / upgrade / renewal → invoice
  await cancelPendingInvoices(supplier._id, { reason: "Replaced by a new plan request", byName: actor.name });
  const invoice = await createInvoice(supplier, {
    plan: target,
    kind: quote.action,
    listPrice: quote.listPrice || quote.amount,
    credit: quote.credit,
    amount: quote.amount,
    bonusMonths: quote.bonusMonths,
    via: actor.via,
    byName: actor.name,
  });
  await audit(
    "subscription_requested",
    `${quote.action === "renewal" ? "Renewal" : "Plan"} requested: ${target.name} · invoice ${invoice.invoiceNumber} (${CURRENCY} ${invoice.amount.toLocaleString("en-US")}${invoice.bonusMonths ? `, ${invoice.bonusMonths} month free` : ""})`
  );
  return {
    action: quote.action,
    invoice,
    message:
      invoice.amount === 0
        ? "Request received. Our team will activate your plan shortly."
        : `Invoice ${invoice.invoiceNumber} has been raised. Your ${target.name} starts once payment is confirmed.`,
  };
};

const resumeSubscription = async (supplier, actor) => {
  const sub = resolveSubscription(supplier);
  if (!isPaidPlan(sub.plan) || (!sub.cancelAtPeriodEnd && !sub.scheduledPlan)) {
    throw new HttpError(400, "There is no scheduled plan change to undo");
  }
  supplier.subscription.cancelAtPeriodEnd = false;
  supplier.subscription.scheduledPlan = null;
  await supplier.save();
  await logAudit(actor.req, {
    supplier: supplier._id,
    action: "subscription_resumed",
    entityId: supplier._id,
    summary: `Scheduled plan change cancelled; staying on ${sub.planName}`,
    actorName: actor.via === "admin" ? undefined : actor.name,
  });
};

// Starts or extends a plan from a paid invoice
const applyPaidPlan = (supplier, invoice, now = new Date()) => {
  const sub = resolveSubscription(supplier, now);
  const plan = getPlan(invoice.plan);
  const s = supplier.subscription;

  let start = now;
  // Renewing the same plan continues from the current end date
  if (invoice.plan === sub.plan && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > now) {
    start = new Date(sub.currentPeriodEnd);
  }
  const months = invoice.months || BILLING_PERIOD_MONTHS;
  const bonusMonths = invoice.bonusMonths || 0;
  const end = addMonths(start, months + bonusMonths);

  if (invoice.plan !== sub.plan || !isPaidPlan(sub.plan)) {
    s.startedAt = now;
    s.currentPeriodStart = start;
    s.bonusStart = undefined;
    s.bonusEnd = undefined;
  } else if (!s.currentPeriodStart) {
    s.currentPeriodStart = start;
  }
  if (bonusMonths > 0) {
    s.bonusStart = addMonths(start, months);
    s.bonusEnd = end;
  }
  s.plan = plan.key;
  s.status = "active";
  s.placementPriority = plan.features.placementPriority;
  s.currentPeriodEnd = end;
  s.cancelAtPeriodEnd = false;
  s.scheduledPlan = null;
  s.pendingInvoice = undefined;
  s.lastPaidPlan = plan.key;
  s.lastPaymentAt = now;
  s.endedAt = undefined;
  return { start, end };
};

/**
 * Marks an invoice paid and activates the plan. Used by the admin panel for
 * offline payments and by the payment gateway webhook for online payments.
 */
const markInvoicePaid = async (invoice, { method, reference = "", paidAt, recordedBy, gateway, applyOffer = true, req, actorName } = {}) => {
  if (invoice.status === "paid") return invoice;
  if (invoice.status === "cancelled") throw new HttpError(400, "This invoice was cancelled and can't be paid");

  const supplier = await Supplier.findById(invoice.supplier);
  if (!supplier) throw new HttpError(404, "Supplier not found");

  const when = paidAt ? new Date(paidAt) : new Date();

  // Warehouse add-on: extends the add-on, never touches the plan or the offer
  if (invoice.product === "warehouse") {
    const warehouse = require("./warehouseService");
    const { start, end } = warehouse.applyPaidWarehouse(supplier, invoice, when > new Date() ? new Date() : when);
    invoice.bonusMonths = 0;
    invoice.status = "paid";
    invoice.paidAt = when;
    invoice.paymentMethod = method || (gateway ? "online_gateway" : "other");
    invoice.paymentReference = reference;
    if (gateway) invoice.gateway = gateway;
    if (recordedBy) invoice.recordedBy = recordedBy;
    invoice.periodStart = start;
    invoice.periodEnd = end;
    await invoice.save();
    await supplier.save();
    await logAudit(req, {
      supplier: supplier._id,
      action: "warehouse_activated",
      entityId: supplier._id,
      summary: `Warehouse service active until ${fmtDate(end)} · invoice ${invoice.invoiceNumber} paid`,
      actorName,
    });
    return invoice;
  }

  const before = resolveSubscription(supplier);
  invoice.bonusMonths = applyOffer ? await offers.bonusMonthsForInvoice(invoice) : 0;
  const { start, end } = applyPaidPlan(supplier, invoice, when > new Date() ? new Date() : when);

  invoice.status = "paid";
  invoice.paidAt = when;
  invoice.paymentMethod = method || (gateway ? "online_gateway" : "other");
  invoice.paymentReference = reference;
  if (gateway) invoice.gateway = gateway;
  if (recordedBy) invoice.recordedBy = recordedBy;
  invoice.periodStart = start;
  invoice.periodEnd = end;

  await invoice.save();
  await supplier.save();

  await logAudit(req, {
    supplier: supplier._id,
    action: "subscription_activated",
    entityId: supplier._id,
    summary: `${invoice.planName} ${before.plan === invoice.plan && isPaidPlan(before.plan) ? "renewed" : "activated"} until ${fmtDate(end)}${invoice.bonusMonths ? ` (includes ${invoice.bonusMonths} month free, first-purchase offer)` : ""} · invoice ${invoice.invoiceNumber} paid`,
    changes: [{ field: "subscription.plan", from: before.plan, to: invoice.plan }],
    actorName,
  });
  return invoice;
};

const cancelInvoice = async (invoice, { reason, byName, req, actorName }) => {
  if (invoice.status !== "pending") throw new HttpError(400, "Only pending invoices can be cancelled");
  await cancelInvoiceDoc(invoice, { reason, byName });
  await Supplier.updateOne(
    { _id: invoice.supplier, "subscription.pendingInvoice": invoice._id },
    { $unset: { "subscription.pendingInvoice": 1 } }
  );
  await Supplier.updateOne(
    { _id: invoice.supplier, "warehouse.pendingInvoice": invoice._id },
    { $unset: { "warehouse.pendingInvoice": 1 } }
  );
  await logAudit(req, {
    supplier: invoice.supplier,
    action: "subscription_invoice_cancelled",
    entityId: invoice.supplier,
    summary: `Invoice ${invoice.invoiceNumber} (${invoice.planName}) cancelled${reason ? `: ${reason}` : ""}`,
    actorName,
  });
};

/**
 * Admin-assigned plan, e.g. a payment received offline without a portal request,
 * a complimentary plan, or moving a supplier back to Free straight away.
 */
const adminSetPlan = async (supplier, { plan: planKey, months, amount, paymentMethod, paymentReference, note, applyOffer }, req) => {
  const plan = PLANS[planKey];
  if (!plan) throw new HttpError(400, "Please choose a valid plan");
  const byName = req.user ? `${req.user.firstName || ""} ${req.user.lastName || ""}`.trim() || req.user.email : "Admin";
  const before = resolveSubscription(supplier);

  await cancelPendingInvoices(supplier._id, { reason: "Superseded by a plan set by the team", byName });

  if (plan.key === "free") {
    const s = supplier.subscription;
    s.plan = "free";
    s.status = isPaidPlan(before.plan) ? "cancelled" : s.status || "active";
    s.placementPriority = 0;
    if (isPaidPlan(before.plan)) {
      s.endedAt = new Date();
      s.lastPaidPlan = before.plan;
    }
    s.currentPeriodEnd = undefined;
    s.currentPeriodStart = undefined;
    s.bonusStart = undefined;
    s.bonusEnd = undefined;
    s.cancelAtPeriodEnd = false;
    s.scheduledPlan = null;
    s.pendingInvoice = undefined;
    await supplier.save();
    await logAudit(req, {
      supplier: supplier._id,
      action: "subscription_changed",
      entityId: supplier._id,
      summary: `Moved to the Free plan by the team${note ? `: ${note}` : ""}`,
      changes: [{ field: "subscription.plan", from: before.plan, to: "free" }],
    });
    return null;
  }

  const m = Math.min(Math.max(parseInt(months, 10) || 1, 1), 36);
  const listPrice = plan.price * m;
  const charged = amount === undefined || amount === null || amount === "" ? listPrice : Math.max(Number(amount) || 0, 0);
  const invoice = await SupplierSubscriptionInvoice.create({
    supplier: supplier._id,
    plan: plan.key,
    planName: plan.name,
    kind: "admin",
    months: m,
    currency: CURRENCY,
    listPrice,
    credit: Math.max(listPrice - charged, 0),
    amount: charged,
    status: "pending",
    requestedVia: "admin",
    requestedByName: byName,
    notes: note || "",
  });
  await markInvoicePaid(invoice, {
    method: paymentMethod || (charged === 0 ? "waived" : "bank_transfer"),
    reference: paymentReference,
    recordedBy: req.user?._id,
    applyOffer: applyOffer === true,
    req,
  });
  return invoice;
};

/**
 * Ends paid plans whose period is over. Runs hourly (see server.js); reads use
 * resolveSubscription, so suppliers never keep features past their end date
 * even if this job is late.
 */
const expireDueSubscriptions = async (now = new Date()) => {
  const due = await Supplier.find({
    "subscription.plan": { $in: ["basic", "professional", "enterprise"] },
    "subscription.currentPeriodEnd": { $lte: now },
  });
  for (const supplier of due) {
    const s = supplier.subscription;
    const ended = s.plan;
    const scheduled = s.scheduledPlan;
    s.lastPaidPlan = ended;
    s.endedAt = s.currentPeriodEnd;
    s.status = s.cancelAtPeriodEnd ? "cancelled" : "expired";
    s.plan = "free";
    s.placementPriority = 0;
    s.bonusStart = undefined;
    s.bonusEnd = undefined;
    s.cancelAtPeriodEnd = false;
    s.scheduledPlan = null;
    await supplier.save();

    await logAudit(null, {
      supplier: supplier._id,
      action: "subscription_expired",
      entityId: supplier._id,
      summary: `${getPlan(ended).name} ended on ${fmtDate(s.endedAt)}; supplier moved to the Free plan`,
      changes: [{ field: "subscription.plan", from: ended, to: "free" }],
      actorName: "System",
    });

    // A downgrade the supplier chose is invoiced now that the old plan has ended
    if (scheduled && isPaidPlan(scheduled)) {
      const plan = getPlan(scheduled);
      await cancelPendingInvoices(supplier._id, { reason: "Replaced by scheduled plan change", byName: "System" });
      const invoice = await createInvoice(supplier, {
        plan,
        kind: "subscribe",
        listPrice: plan.price * BILLING_PERIOD_MONTHS,
        amount: plan.price * BILLING_PERIOD_MONTHS,
        via: "system",
        byName: "System",
        notes: `Scheduled change from the ${getPlan(ended).name}`,
      });
      await logAudit(null, {
        supplier: supplier._id,
        action: "subscription_requested",
        entityId: supplier._id,
        summary: `Scheduled plan change: invoice ${invoice.invoiceNumber} raised for the ${plan.name}`,
        actorName: "System",
      });
    }
  }
  return due.length;
};

let timer = null;
const startSubscriptionScheduler = (intervalMs = 60 * 60 * 1000) => {
  if (timer) return;
  const run = () =>
    expireDueSubscriptions().catch((err) => console.error("Subscription expiry job failed:", err.message));
  setTimeout(run, 30 * 1000).unref?.();
  timer = setInterval(run, intervalMs);
  timer.unref?.();
};

module.exports = {
  quotePlanChange,
  requestPlanChange,
  resumeSubscription,
  markInvoicePaid,
  cancelInvoice,
  adminSetPlan,
  expireDueSubscriptions,
  startSubscriptionScheduler,
  unusedCredit,
};
