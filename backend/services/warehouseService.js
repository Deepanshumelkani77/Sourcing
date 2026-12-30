// Warehouse add-on: a supplier pays a monthly fee to send samples to our India
// warehouse, where the team stores them, shows them to buyers and sends them on.
//
// Rules
// - Price and limits come from the admin panel (WarehouseSettings). The add-on is
//   hidden from suppliers until the team switches it on with a price above zero.
// - Any supplier can buy it, on any plan. It is billed with the same invoices and
//   Razorpay checkout as plans (invoice.product = "warehouse").
// - A warehouse invoice never changes the supplier's plan, and doesn't count as a
//   plan purchase for the first-purchase offer.
// - Paying again before the end date extends from the end date.

const Supplier = require("../models/Supplier");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");
const WarehouseSettings = require("../models/WarehouseSettings");
const WarehouseShipment = require("../models/WarehouseShipment");
const { HttpError, adminName, logAudit } = require("../utils/supplierHelpers");
const { CURRENCY, INVOICE_DUE_DAYS, addMonths, DAY } = require("../utils/supplierPlans");

const SETTINGS_ID = "warehouse";
const PRODUCT_NAME = "Warehouse service";
const MONTH_CHOICES = [1, 3, 6, 12];
// Shipments that count towards the monthly limit and the stored-samples limit
const COUNTED = ["submitted", "in_transit", "received", "stored", "issue"];
const STORED = ["received", "stored", "issue"];

const fmtDate = (d) => new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });

const DEFAULTS = {
  _id: SETTINGS_ID,
  enabled: false,
  monthlyPrice: 0,
  maxStoredSamples: 0,
  shipmentsPerMonth: 0,
  inclusions: [],
  address: { name: "", contactPerson: "", phone: "", line1: "", city: "", state: "", postalCode: "", country: "India", instructions: "" },
  updatedByName: "",
  updatedAt: null,
};

const getSettings = async () => {
  const doc = await WarehouseSettings.findById(SETTINGS_ID).lean();
  return doc ? { ...DEFAULTS, ...doc, address: { ...DEFAULTS.address, ...(doc.address || {}) } } : DEFAULTS;
};

const isAvailable = (s) => !!s.enabled && s.monthlyPrice > 0;

// The supplier's add-on state, worked out from the end date so it is right even
// before any scheduled job runs
const warehouseState = (supplier, now = new Date()) => {
  const w = supplier?.warehouse || {};
  const end = w.currentPeriodEnd ? new Date(w.currentPeriodEnd) : null;
  const active = !!end && end > now && w.status !== "cancelled";
  const status = active ? "active" : end ? (w.status === "cancelled" ? "cancelled" : "expired") : "none";
  return {
    status,
    active,
    startedAt: w.startedAt || null,
    currentPeriodEnd: end,
    daysLeft: active ? Math.max(Math.ceil((end - now) / DAY), 0) : null,
    pendingInvoice: w.pendingInvoice || null,
  };
};

// Limits used this month / right now
const usageFor = async (supplierId, now = new Date()) => {
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
  const [shipmentsThisMonth, stored] = await Promise.all([
    WarehouseShipment.countDocuments({ supplier: supplierId, status: { $in: COUNTED }, createdAt: { $gte: monthStart } }),
    WarehouseShipment.aggregate([
      { $match: { supplier: supplierId, status: { $in: STORED } } },
      { $unwind: "$items" },
      { $group: { _id: null, qty: { $sum: { $ifNull: ["$items.receivedQuantity", "$items.quantity"] } } } },
    ]),
  ]);
  return { shipmentsThisMonth, storedSamples: stored[0]?.qty || 0 };
};

// What a supplier sees
const supplierView = async (supplier, { withAddress = true } = {}) => {
  const settings = await getSettings();
  const state = warehouseState(supplier);
  let pendingInvoice = null;
  if (state.pendingInvoice) {
    const inv = await SupplierSubscriptionInvoice.findOne({ _id: state.pendingInvoice, status: "pending" }).lean();
    if (inv) pendingInvoice = { _id: inv._id, invoiceNumber: inv.invoiceNumber, amount: inv.amount, currency: inv.currency, months: inv.months, planName: inv.planName, dueDate: inv.dueDate };
  }
  return {
    available: isAvailable(settings),
    currency: CURRENCY,
    monthlyPrice: settings.monthlyPrice,
    maxStoredSamples: settings.maxStoredSamples,
    shipmentsPerMonth: settings.shipmentsPerMonth,
    inclusions: settings.inclusions,
    monthChoices: MONTH_CHOICES,
    // The address is only useful (and only shared) once the add-on is active
    address: withAddress && state.active ? settings.address : null,
    ...state,
    pendingInvoice,
    usage: await usageFor(supplier._id),
  };
};

// Supplier asks to start or renew the add-on: raises an invoice for the chosen months
const requestSubscription = async (supplier, months, { req, byName, via = "supplier_portal" } = {}) => {
  const settings = await getSettings();
  if (!isAvailable(settings)) throw new HttpError(400, "The warehouse service isn't available right now");
  const m = Number(months);
  if (!MONTH_CHOICES.includes(m)) throw new HttpError(400, "Please choose 1, 3, 6 or 12 months");

  // One open warehouse invoice at a time: replace an unpaid one
  const open = await SupplierSubscriptionInvoice.find({ supplier: supplier._id, product: "warehouse", status: "pending" });
  for (const inv of open) {
    if (inv.gateway?.paymentId) throw new HttpError(409, "A payment for your earlier warehouse invoice is being confirmed. Please wait a moment and refresh.");
    inv.status = "cancelled";
    inv.cancelledAt = new Date();
    inv.cancelReason = "Replaced by a new warehouse request";
    inv.cancelledByName = byName || "";
    await inv.save();
  }

  const amount = Math.round(settings.monthlyPrice * m * 100) / 100;
  const invoice = await SupplierSubscriptionInvoice.create({
    supplier: supplier._id,
    product: "warehouse",
    planName: PRODUCT_NAME,
    kind: warehouseState(supplier).active ? "renewal" : "subscribe",
    months: m,
    bonusMonths: 0,
    currency: CURRENCY,
    listPrice: amount,
    credit: 0,
    amount,
    status: "pending",
    dueDate: new Date(Date.now() + INVOICE_DUE_DAYS * DAY),
    requestedVia: via,
    requestedByName: byName || "",
    notes: `${PRODUCT_NAME}, ${m} month${m > 1 ? "s" : ""}`,
  });
  await Supplier.updateOne({ _id: supplier._id }, { $set: { "warehouse.pendingInvoice": invoice._id } });
  await logAudit(req, {
    supplier: supplier._id,
    action: "warehouse_requested",
    entityId: supplier._id,
    summary: `Warehouse service requested for ${m} month${m > 1 ? "s" : ""}: invoice ${invoice.invoiceNumber} (${CURRENCY} ${amount})`,
    actorName: byName,
  });
  return invoice;
};

// Starts or extends the add-on from a paid invoice (called by markInvoicePaid)
const applyPaidWarehouse = (supplier, invoice, now = new Date()) => {
  if (!supplier.warehouse) supplier.warehouse = {};
  const w = supplier.warehouse;
  const state = warehouseState(supplier, now);
  const start = state.active ? new Date(state.currentPeriodEnd) : now;
  const end = addMonths(start, invoice.months || 1);
  if (!state.active) {
    w.startedAt = now;
    w.currentPeriodStart = start;
  }
  w.status = "active";
  w.currentPeriodEnd = end;
  w.lastPaymentAt = now;
  if (w.pendingInvoice && String(w.pendingInvoice) === String(invoice._id)) w.pendingInvoice = undefined;
  return { start, end };
};

// Admin: settings and figures
const adminView = async () => {
  const settings = await getSettings();
  const now = new Date();
  const [activeSuppliers, revenue, pendingInvoices, openShipments] = await Promise.all([
    Supplier.countDocuments({ "warehouse.currentPeriodEnd": { $gt: now }, "warehouse.status": { $ne: "cancelled" } }),
    SupplierSubscriptionInvoice.aggregate([{ $match: { product: "warehouse", status: "paid" } }, { $group: { _id: null, amount: { $sum: "$amount" } } }]),
    SupplierSubscriptionInvoice.countDocuments({ product: "warehouse", status: "pending" }),
    WarehouseShipment.countDocuments({ status: { $in: ["submitted", "in_transit", "received", "issue"] } }),
  ]);
  return {
    ...settings,
    available: isAvailable(settings),
    currency: CURRENCY,
    stats: { activeSuppliers, revenue: revenue[0]?.amount || 0, pendingInvoices, openShipments },
  };
};

const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const num = (v, label, { max = 1e9 } = {}) => {
  if (v === "" || v === null || v === undefined) return 0;
  const n = Number(v);
  if (!Number.isFinite(n) || n < 0 || n > max) throw new HttpError(400, `Please enter a valid ${label}`);
  return n;
};

const updateSettings = async (body = {}, req) => {
  const monthlyPrice = Math.round(num(body.monthlyPrice, "monthly price", { max: 1000000 }) * 100) / 100;
  const enabled = !!body.enabled;
  if (enabled && !(monthlyPrice > 0)) throw new HttpError(400, "Set a monthly price above zero before switching the warehouse service on");
  const a = body.address || {};
  const address = {
    name: clip(a.name, 120), contactPerson: clip(a.contactPerson, 120), phone: clip(a.phone, 40), line1: clip(a.line1, 300),
    city: clip(a.city, 80), state: clip(a.state, 80), postalCode: clip(a.postalCode, 20), country: clip(a.country, 60) || "India", instructions: clip(a.instructions, 1000),
  };
  if (enabled && (!address.line1 || !address.city)) throw new HttpError(400, "Add the warehouse address (street and city) before switching the service on");
  const inclusions = (Array.isArray(body.inclusions) ? body.inclusions : []).map((x) => clip(x, 160)).filter(Boolean).slice(0, 10);

  const before = await getSettings();
  const next = {
    enabled,
    monthlyPrice,
    maxStoredSamples: Math.floor(num(body.maxStoredSamples, "number of stored samples", { max: 100000 })),
    shipmentsPerMonth: Math.floor(num(body.shipmentsPerMonth, "number of shipments per month", { max: 1000 })),
    inclusions,
    address,
    updatedByName: adminName(req?.user),
  };
  await WarehouseSettings.updateOne({ _id: SETTINGS_ID }, { $set: next }, { upsert: true });
  const label = (s) => `${s.enabled ? "On" : "Off"} · ${CURRENCY} ${s.monthlyPrice}/month`;
  await logAudit(req, {
    action: "warehouse_settings_updated",
    entityType: "settings",
    summary: `Warehouse service: ${label(next)}`,
    changes: [{ field: "warehouse", from: label(before), to: label(next) }],
  });
  return adminView();
};

module.exports = {
  PRODUCT_NAME,
  MONTH_CHOICES,
  getSettings,
  isAvailable,
  warehouseState,
  usageFor,
  supplierView,
  requestSubscription,
  applyPaidWarehouse,
  adminView,
  updateSettings,
  fmtDate,
};
