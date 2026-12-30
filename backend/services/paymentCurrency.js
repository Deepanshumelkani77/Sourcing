// Converts CNY invoices into the INR amount charged through Razorpay.
// Razorpay shows UPI, net banking and wallets only for INR payments, so invoices
// priced in CNY are charged in INR at an exchange rate the admin sets.

const PaymentSettings = require("../models/PaymentSettings");
const { HttpError } = require("../utils/supplierHelpers");

const ID = "payments";
const CHARGE_CURRENCY = "INR";
const MAX_RATE = 1000;

const envRate = () => {
  const n = Number(process.env.CNY_TO_INR);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

const getSettings = async () => (await PaymentSettings.findById(ID).lean()) || { _id: ID, cnyToInr: 0 };

// The CNY → INR rate in use (admin setting, else the CNY_TO_INR env value, else 0 = off)
const getRate = async () => {
  const s = await getSettings();
  return Number(s.cnyToInr) > 0 ? Number(s.cnyToInr) : envRate();
};

const round2 = (n) => Math.round(Number(n || 0) * 100) / 100;

/**
 * What Razorpay should charge for an invoice: { currency, amount (major units), rate }.
 * CNY invoices are charged in INR when a rate is set; anything else is charged as is.
 */
const chargeFor = async (invoice) => {
  const currency = String(invoice.currency || "CNY").toUpperCase();
  if (currency === "CNY") {
    const rate = await getRate();
    if (rate > 0) return { currency: CHARGE_CURRENCY, amount: round2(invoice.amount * rate), rate };
  }
  return { currency, amount: round2(invoice.amount), rate: 0 };
};

// What the portal shows before a payment
const publicInfo = async () => {
  const rate = await getRate();
  return rate > 0 ? { currency: CHARGE_CURRENCY, rate, methods: ["upi", "netbanking", "card", "wallet"] } : { currency: "CNY", rate: 0, methods: ["card"] };
};

const adminView = async () => {
  const s = await getSettings();
  return {
    cnyToInr: Number(s.cnyToInr) || 0,
    envRate: envRate(),
    rate: await getRate(),
    chargeCurrency: (await getRate()) > 0 ? CHARGE_CURRENCY : "CNY",
    updatedAt: s.updatedAt || null,
    updatedByName: s.updatedByName || "",
  };
};

const updateSettings = async ({ cnyToInr }, byName = "") => {
  const rate = cnyToInr === "" || cnyToInr === null || cnyToInr === undefined ? 0 : Number(cnyToInr);
  if (!Number.isFinite(rate) || rate < 0 || rate > MAX_RATE) throw new HttpError(400, "Enter a valid exchange rate, e.g. 11.8");
  await PaymentSettings.findByIdAndUpdate(ID, { $set: { cnyToInr: Math.round(rate * 10000) / 10000, updatedByName: byName } }, { upsert: true, returnDocument: "after", setDefaultsOnInsert: true });
  return adminView();
};

module.exports = { CHARGE_CURRENCY, getRate, chargeFor, publicInfo, adminView, updateSettings };
