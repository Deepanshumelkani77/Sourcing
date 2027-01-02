// First-purchase offer: the first time a supplier pays for a plan, the same
// plan continues for an extra month at no charge.
//
// Rules
// - "First purchase" means the supplier has no earlier paid invoice with an amount
//   above zero. Complimentary plans don't count as a purchase.
// - An invoice raised while the offer runs keeps it, even if the offer is switched
//   off before the invoice is paid.
// - The team switches the offer on/off and sets its last day in the admin panel.

const SupplierOffer = require("../models/SupplierOffer");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");
const { HttpError, adminName, logAudit } = require("../utils/supplierHelpers");
const { CURRENCY } = require("../utils/supplierPlans");

const OFFER_ID = "first-purchase";
const FREE_MONTHS = 1;

const fmtDate = (d) =>
  new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric", timeZone: "Asia/Kolkata" });

// The offer is on until the team changes it
const getSettings = async () => {
  const doc = await SupplierOffer.findById(OFFER_ID).lean();
  return doc || { _id: OFFER_ID, enabled: true, endsAt: null, updatedByName: "", updatedAt: null };
};

const isActive = (settings, now = new Date()) =>
  !!settings.enabled && (!settings.endsAt || new Date(settings.endsAt) > now);

// What the website shows, or null when the offer isn't running
const activeOffer = async (now = new Date()) => {
  const settings = await getSettings();
  return isActive(settings, now) ? { id: OFFER_ID, freeMonths: FREE_MONTHS, endsAt: settings.endsAt || null } : null;
};

const hasPurchased = async (supplierId, exceptInvoiceId) => {
  // Only plan purchases count; the warehouse add-on and setup fee don't use up the offer
  const filter = { supplier: supplierId, status: "paid", amount: { $gt: 0 }, product: { $nin: ["warehouse", "setup"] } };
  if (exceptInvoiceId) filter._id = { $ne: exceptInvoiceId };
  return !!(await SupplierSubscriptionInvoice.exists(filter));
};

// The running offer if this supplier can still use it, otherwise null
const offerForSupplier = async (supplierId) => {
  const offer = await activeOffer();
  return offer && !(await hasPurchased(supplierId)) ? offer : null;
};

// Free months a pending invoice brings once it is paid
const bonusMonthsForInvoice = async (invoice) => {
  if (!(invoice.amount > 0) || ["warehouse", "setup"].includes(invoice.product)) return 0;
  if (await hasPurchased(invoice.supplier, invoice._id)) return 0;
  if (invoice.bonusMonths > 0) return invoice.bonusMonths;
  return (await activeOffer())?.freeMonths || 0;
};

// Settings and results for the admin panel
const adminView = async () => {
  const settings = await getSettings();
  const [used, pending] = await Promise.all([
    SupplierSubscriptionInvoice.aggregate([
      { $match: { status: "paid", bonusMonths: { $gt: 0 } } },
      { $group: { _id: null, count: { $sum: 1 }, amount: { $sum: "$amount" } } },
    ]),
    SupplierSubscriptionInvoice.countDocuments({ status: "pending", bonusMonths: { $gt: 0 } }),
  ]);
  return {
    enabled: !!settings.enabled,
    active: isActive(settings),
    endsAt: settings.endsAt || null,
    freeMonths: FREE_MONTHS,
    updatedByName: settings.updatedByName || "",
    updatedAt: settings.updatedAt || null,
    stats: { used: used[0]?.count || 0, revenue: used[0]?.amount || 0, pending, currency: CURRENCY },
  };
};

// `endsOn` is the last day of the offer (YYYY-MM-DD, India time) or empty for no end date
const updateSettings = async ({ enabled, endsOn }, req) => {
  if (typeof enabled !== "boolean") throw new HttpError(400, "Please choose whether the offer is on or off");
  let endsAt = null;
  if (endsOn) {
    endsAt = /^\d{4}-\d{2}-\d{2}$/.test(String(endsOn)) ? new Date(`${endsOn}T23:59:59.999+05:30`) : new Date(NaN);
    if (Number.isNaN(endsAt.getTime())) throw new HttpError(400, "Please enter a valid last day");
    if (enabled && endsAt <= new Date()) throw new HttpError(400, "The last day of the offer can't be in the past");
  }

  const before = await getSettings();
  await SupplierOffer.updateOne({ _id: OFFER_ID }, { $set: { enabled, endsAt, updatedByName: adminName(req?.user) } }, { upsert: true });
  const label = (s) => (s.enabled ? `On${s.endsAt ? ` until ${fmtDate(s.endsAt)}` : ""}` : "Off");
  await logAudit(req, {
    action: "subscription_offer_updated",
    entityType: "offer",
    summary: `First-purchase offer: ${label({ enabled, endsAt })}`,
    changes: [{ field: "offer", from: label(before), to: label({ enabled, endsAt }) }],
  });
  return adminView();
};

module.exports = { activeOffer, offerForSupplier, bonusMonthsForInvoice, adminView, updateSettings };
