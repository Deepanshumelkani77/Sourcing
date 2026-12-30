// Razorpay online payments for supplier subscription invoices.
//
// Flow
//   1. createCheckout(): creates (or reuses) a Razorpay order for a pending invoice and
//      returns what the website needs to open Razorpay Checkout.
//   2. The website posts the checkout result to /verify-payment: the signature is checked
//      with the key secret, the payment is fetched from Razorpay and settlePayment()
//      activates the plan through markInvoicePaid().
//   3. The webhook (payment.captured / order.paid / payment.failed) does the same
//      server-to-server, so a plan is activated even if the browser closes mid-payment.
//
// Every step is idempotent: a payment is applied to an invoice at most once.
//
// Environment
//   RAZORPAY_KEY_ID, RAZORPAY_KEY_SECRET   API keys (rzp_test_... for test mode, rzp_live_... for live)
//   RAZORPAY_WEBHOOK_SECRET               secret set on the webhook in the Razorpay dashboard
//   SUPPLIER_PAYMENTS_ENABLED=false       optional kill switch (payments are on when the keys are set)

const crypto = require("crypto");
const Razorpay = require("razorpay");
const Supplier = require("../models/Supplier");
const SupplierAccount = require("../models/SupplierAccount");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");
const { HttpError, logAudit } = require("../utils/supplierHelpers");
const { markInvoicePaid } = require("./supplierSubscriptionService");
const { CURRENCY } = require("../utils/supplierPlans");
const { chargeFor } = require("./paymentCurrency");

const PROVIDER = "razorpay";
const ORDER_REUSE_MS = 30 * 60 * 1000; // an unpaid order is reused for 30 minutes
const ACTOR = "Online payment (Razorpay)";

const config = () => ({
  keyId: String(process.env.RAZORPAY_KEY_ID || "").trim(),
  keySecret: String(process.env.RAZORPAY_KEY_SECRET || "").trim(),
  webhookSecret: String(process.env.RAZORPAY_WEBHOOK_SECRET || "").trim(),
});

const paymentsEnabled = () => {
  const { keyId, keySecret } = config();
  return !!keyId && !!keySecret && String(process.env.SUPPLIER_PAYMENTS_ENABLED || "").toLowerCase() !== "false";
};

const mode = () => (config().keyId.startsWith("rzp_live_") ? "live" : "test");

// What the admin panel shows about the integration (never the secrets)
const status = () => ({
  provider: PROVIDER,
  enabled: paymentsEnabled(),
  mode: paymentsEnabled() ? mode() : null,
  webhookConfigured: !!config().webhookSecret,
});

let client = null;
let clientKey = "";
const razorpay = () => {
  const { keyId, keySecret } = config();
  if (!client || clientKey !== keyId) {
    client = new Razorpay({ key_id: keyId, key_secret: keySecret });
    clientKey = keyId;
  }
  return client;
};
// Tests swap in a fake client
const setClient = (c) => {
  client = c;
  clientKey = config().keyId;
};

const toPaise = (rupees) => Math.round(Number(rupees || 0) * 100);
const gatewayError = (error, fallback) => {
  const msg = error?.error?.description || error?.message;
  console.error("Razorpay error:", msg || error);
  return new HttpError(502, fallback);
};

/* ------------------------------------------------------------------ */
/* Signatures                                                          */
/* ------------------------------------------------------------------ */

const safeEqual = (a, b) => {
  const x = Buffer.from(String(a || ""), "utf8");
  const y = Buffer.from(String(b || ""), "utf8");
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};

const hmac = (secret, body) => crypto.createHmac("sha256", secret).update(body).digest("hex");

// Checkout handler signature: HMAC_SHA256(order_id + "|" + payment_id, key_secret)
const verifyCheckoutSignature = ({ orderId, paymentId, signature }) =>
  safeEqual(hmac(config().keySecret, `${orderId}|${paymentId}`), signature);

// Webhook signature: HMAC_SHA256(raw request body, webhook secret)
const verifyWebhookSignature = (rawBody, signature) => {
  const { webhookSecret } = config();
  if (!webhookSecret || !rawBody) return false;
  return safeEqual(hmac(webhookSecret, rawBody), signature);
};

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const ordersOf = (invoice) => [
  ...new Set([invoice.gateway?.orderId, ...(invoice.paymentAttempts || []).map((a) => a.orderId)].filter(Boolean)),
];

const orderAmount = (invoice, orderId) => {
  if (invoice.gateway?.orderId === orderId && invoice.gateway.orderAmount) return invoice.gateway.orderAmount;
  const created = (invoice.paymentAttempts || []).find((a) => a.orderId === orderId && a.status === "created");
  return created?.amount;
};

// Currency the order was created in (INR when converted; older orders used the invoice currency)
const orderCurrency = (invoice, orderId) => {
  if (invoice.gateway?.orderId === orderId && invoice.gateway.chargeCurrency) return invoice.gateway.chargeCurrency;
  const created = (invoice.paymentAttempts || []).find((a) => a.orderId === orderId && a.status === "created");
  return created?.currency || invoice.currency || CURRENCY;
};

const findInvoiceByOrder = (orderId) =>
  orderId
    ? SupplierSubscriptionInvoice.findOne({ $or: [{ "gateway.orderId": orderId }, { "paymentAttempts.orderId": orderId }] })
    : null;

// Adds or updates the attempt for a payment (webhooks may arrive more than once)
const recordAttempt = (invoice, attempt) => {
  const list = invoice.paymentAttempts || [];
  const existing = attempt.paymentId ? list.find((a) => a.paymentId === attempt.paymentId) : null;
  if (existing) Object.assign(existing, attempt, { at: new Date() });
  else list.push({ provider: PROVIDER, ...attempt });
  invoice.paymentAttempts = list.slice(-50);
};

const sendReceipt = async (invoice) => {
  try {
    const { sendSupplierPaymentReceiptEmail } = require("./emailService");
    const supplier = await Supplier.findById(invoice.supplier).select("companyName supplierCode");
    const accounts = await SupplierAccount.find({ supplier: invoice.supplier }).select("email firstName").limit(3);
    const to = [...new Set([invoice.gateway?.email, ...accounts.map((a) => a.email)].filter(Boolean))];
    if (!to.length || !sendSupplierPaymentReceiptEmail) return;
    await sendSupplierPaymentReceiptEmail(to, {
      name: accounts[0]?.firstName || supplier?.companyName || "there",
      companyName: supplier?.companyName || "",
      invoiceNumber: invoice.invoiceNumber,
      planName: invoice.planName,
      amount: invoice.amount,
      currency: invoice.currency,
      paymentId: invoice.gateway?.paymentId,
      method: invoice.gateway?.method,
      paidAt: invoice.paidAt,
      bonusMonths: invoice.bonusMonths,
      periodStart: invoice.periodStart,
      periodEnd: invoice.periodEnd,
      portalUrl: `${String(process.env.FRONTEND_URL || "https://www.indochinabridge.com").replace(/\/$/, "")}/supplier/portal`,
    });
  } catch (error) {
    console.error("Payment receipt email failed:", error.message);
  }
};

/* ------------------------------------------------------------------ */
/* Settlement                                                          */
/* ------------------------------------------------------------------ */

/**
 * Applies a Razorpay payment entity to an invoice. Captures authorized payments,
 * checks order and amount, activates the plan once, and flags money received for an
 * invoice that can no longer be paid. Returns { state, invoice }.
 * state: "paid" | "already_paid" | "pending" | "failed" | "refund_required"
 */
const settlePayment = async (invoiceDoc, payment, { source = "checkout", req } = {}) => {
  let invoice = invoiceDoc;
  if (!payment?.id || !payment.order_id) throw new HttpError(400, "Invalid payment");
  if (!ordersOf(invoice).includes(payment.order_id)) throw new HttpError(400, "This payment does not belong to this invoice");

  const expected = orderAmount(invoice, payment.order_id);
  if (String(payment.currency || "").toUpperCase() !== String(orderCurrency(invoice, payment.order_id)).toUpperCase() || (expected && payment.amount !== expected)) {
    recordAttempt(invoice, { orderId: payment.order_id, paymentId: payment.id, status: "failed", amount: payment.amount, method: payment.method || "", errorCode: "AMOUNT_MISMATCH", errorDescription: "Paid amount or currency does not match the invoice", source });
    await invoice.save();
    await logAudit(req, { supplier: invoice.supplier, action: "subscription_payment_mismatch", entityId: invoice.supplier, summary: `Razorpay payment ${payment.id} for invoice ${invoice.invoiceNumber} has a different amount or currency (${payment.currency} ${payment.amount / 100}). Check it in the Razorpay dashboard.`, actorName: ACTOR });
    return { state: "failed", invoice };
  }

  // Accounts without auto-capture leave payments "authorized": capture them now
  if (payment.status === "authorized") {
    try {
      payment = await razorpay().payments.capture(payment.id, payment.amount, payment.currency);
    } catch (error) {
      // Already captured by auto-capture in the meantime
      const fresh = await razorpay().payments.fetch(payment.id).catch(() => null);
      if (fresh?.status !== "captured") throw gatewayError(error, "We couldn't confirm your payment with Razorpay. If money was deducted, it will be confirmed automatically within a few minutes.");
      payment = fresh;
    }
  }

  if (payment.status !== "captured") {
    const failed = payment.status === "failed";
    recordAttempt(invoice, {
      orderId: payment.order_id, paymentId: payment.id, status: failed ? "failed" : "authorized", amount: payment.amount, method: payment.method || "",
      errorCode: payment.error_code || "", errorDescription: payment.error_description || "", source,
    });
    await invoice.save();
    return { state: failed ? "failed" : "pending", invoice };
  }

  const gateway = {
    provider: PROVIDER,
    orderId: payment.order_id,
    orderAmount: payment.amount,
    chargeCurrency: String(payment.currency || "").toUpperCase(),
    chargeAmount: payment.amount / 100,
    exchangeRate: invoice.gateway?.orderId === payment.order_id ? invoice.gateway.exchangeRate || 0 : 0,
    orderCreatedAt: invoice.gateway?.orderCreatedAt,
    paymentId: payment.id,
    method: payment.method || "",
    email: payment.email || "",
    contact: payment.contact || "",
    capturedAt: new Date(),
  };

  if (invoice.status === "paid") {
    if (invoice.gateway?.paymentId === payment.id) return { state: "already_paid", invoice };
    return flagForRefund(invoice, payment, "duplicate_payment", source, req);
  }
  if (invoice.status === "cancelled") return flagForRefund(invoice, payment, "paid_after_cancel", source, req);

  // Claim the invoice for this payment so checkout and webhook can't both apply it
  // (a claim left behind by a crashed request expires after 2 minutes)
  const claim = await SupplierSubscriptionInvoice.updateOne(
    {
      _id: invoice._id,
      status: "pending",
      $or: [
        { "gateway.paymentId": "" },
        { "gateway.paymentId": { $exists: false } },
        { "gateway.claimedAt": { $lt: new Date(Date.now() - 2 * 60 * 1000) } },
      ],
    },
    { $set: { "gateway.paymentId": payment.id, "gateway.claimedAt": new Date() } }
  );
  invoice = await SupplierSubscriptionInvoice.findById(invoice._id);
  if (!claim.matchedCount) {
    if (invoice.status === "paid" && invoice.gateway?.paymentId === payment.id) return { state: "already_paid", invoice };
    if (invoice.status === "paid") return flagForRefund(invoice, payment, "duplicate_payment", source, req);
    if (invoice.status === "cancelled") return flagForRefund(invoice, payment, "paid_after_cancel", source, req);
    return { state: "pending", invoice }; // another payment is being applied right now
  }

  recordAttempt(invoice, { orderId: payment.order_id, paymentId: payment.id, status: "captured", amount: payment.amount, currency: payment.currency || "", method: payment.method || "", source });
  try {
    await markInvoicePaid(invoice, { method: "online_gateway", reference: payment.id, gateway, req, actorName: ACTOR });
  } catch (error) {
    await SupplierSubscriptionInvoice.updateOne({ _id: invoice._id, status: "pending" }, { $set: { "gateway.paymentId": "" }, $unset: { "gateway.claimedAt": 1 } });
    throw error;
  }
  await sendReceipt(invoice);
  return { state: "paid", invoice };
};

// Money arrived for an invoice that can't take it: keep a record and alert the team
const flagForRefund = async (invoice, payment, reason, source, req) => {
  if (invoice.attention?.paymentId === payment.id) return { state: "refund_required", invoice };
  recordAttempt(invoice, { orderId: payment.order_id, paymentId: payment.id, status: "refund_required", amount: payment.amount, currency: payment.currency || "", method: payment.method || "", source });
  if (!invoice.attention?.reason || invoice.attention.resolvedAt) {
    invoice.attention = { reason, paymentId: payment.id, amount: payment.amount / 100, currency: payment.currency || "", at: new Date() };
  }
  await invoice.save();
  await logAudit(req, {
    supplier: invoice.supplier,
    action: "subscription_payment_needs_refund",
    entityId: invoice.supplier,
    summary: `Razorpay payment ${payment.id} (${payment.currency || invoice.currency} ${(payment.amount / 100).toLocaleString("en-US")}) received for ${reason === "duplicate_payment" ? "an invoice that was already paid" : "a cancelled invoice"} ${invoice.invoiceNumber}. Refund it or activate the plan manually.`,
    actorName: ACTOR,
  });
  return { state: "refund_required", invoice };
};

/* ------------------------------------------------------------------ */
/* Checkout                                                            */
/* ------------------------------------------------------------------ */

// Looks up captured payments on the invoice's orders and applies them (missed webhook, closed browser...)
const reconcileInvoice = async (invoice, { req } = {}) => {
  if (!paymentsEnabled()) return { state: invoice.status, invoice };
  let result = { state: invoice.status === "paid" ? "already_paid" : "pending", invoice };
  for (const orderId of ordersOf(invoice).reverse()) {
    let payments;
    try {
      payments = await razorpay().orders.fetchPayments(orderId);
    } catch (error) {
      throw gatewayError(error, "Razorpay is not reachable right now. Please try again in a moment.");
    }
    const items = payments?.items || [];
    const done = items.find((p) => p.status === "captured") || items.find((p) => p.status === "authorized");
    if (done) {
      result = await settlePayment(result.invoice, done, { source: "system", req });
      if (["paid", "already_paid"].includes(result.state)) return result;
    }
  }
  return result;
};

/**
 * Creates (or reuses) a Razorpay order for a pending invoice.
 * Returns the options for Razorpay Checkout, or { alreadyPaid: true } when it turns out
 * an earlier attempt was paid.
 */
const createCheckout = async (invoice, supplier, account) => {
  if (!paymentsEnabled()) return null;
  if (invoice.status !== "pending") throw new HttpError(400, "This invoice is not awaiting payment");
  if (toPaise(invoice.amount) < 100) throw new HttpError(400, "This invoice has nothing to pay online. Our team will activate your plan.");
  // CNY invoices are charged in INR (admin exchange rate) so UPI and net banking are offered
  const charge = await chargeFor(invoice);
  const amount = toPaise(charge.amount);

  const g = invoice.gateway || {};
  const sameCurrency = String(g.chargeCurrency || invoice.currency || CURRENCY).toUpperCase() === charge.currency;
  const fresh = g.provider === PROVIDER && g.orderId && g.orderAmount === amount && sameCurrency && g.orderCreatedAt && Date.now() - new Date(g.orderCreatedAt).getTime() < ORDER_REUSE_MS;
  let orderId = fresh ? g.orderId : null;

  if (orderId) {
    const order = await razorpay().orders.fetch(orderId).catch(() => null);
    if (!order || order.status === "paid" || order.amount_paid > 0) {
      const result = await reconcileInvoice(invoice);
      if (["paid", "already_paid"].includes(result.state)) return { alreadyPaid: true };
      orderId = null;
    }
  }

  if (!orderId) {
    let order;
    try {
      order = await razorpay().orders.create({
        amount,
        currency: charge.currency,
        receipt: String(invoice.invoiceNumber).slice(0, 40),
        notes: {
          invoiceId: String(invoice._id),
          invoiceNumber: invoice.invoiceNumber,
          supplierId: String(supplier._id),
          supplierCode: supplier.supplierCode || "",
          plan: invoice.plan || invoice.product || "",
          invoiceAmount: `${invoice.currency || CURRENCY} ${invoice.amount}`,
          exchangeRate: charge.rate ? String(charge.rate) : "",
        },
      });
    } catch (error) {
      throw gatewayError(error, "We couldn't start the payment. Please try again in a moment.");
    }
    orderId = order.id;
    invoice.gateway = { provider: PROVIDER, orderId, orderAmount: amount, chargeCurrency: charge.currency, chargeAmount: charge.amount, exchangeRate: charge.rate, orderCreatedAt: new Date() };
    recordAttempt(invoice, { orderId, status: "created", amount, currency: charge.currency, source: "checkout" });
    await invoice.save();
  }

  const name = account ? `${account.firstName || ""} ${account.lastName || ""}`.trim() : "";
  return {
    provider: PROVIDER,
    mode: mode(),
    key: config().keyId,
    orderId,
    amount,
    currency: charge.currency,
    // What the supplier sees: the CNY price and the converted charge
    invoiceAmount: invoice.amount,
    invoiceCurrency: invoice.currency || CURRENCY,
    chargeAmount: charge.amount,
    exchangeRate: charge.rate,
    name: "IndoChinaBridge",
    description: `${invoice.planName} · ${invoice.invoiceNumber}`,
    invoiceId: String(invoice._id),
    invoiceNumber: invoice.invoiceNumber,
    prefill: { name, email: account?.email || "", contact: account?.phone || "" },
    notes: { invoiceNumber: invoice.invoiceNumber, supplierCode: supplier.supplierCode || "" },
  };
};

/* ------------------------------------------------------------------ */
/* Refunds (admin)                                                     */
/* ------------------------------------------------------------------ */

const refundPayment = async (paymentId, amountRupees, notes = {}) => {
  if (!paymentsEnabled()) throw new HttpError(400, "Online payments are not configured");
  try {
    return await razorpay().payments.refund(paymentId, { amount: toPaise(amountRupees), speed: "normal", notes });
  } catch (error) {
    throw gatewayError(error, error?.error?.description || "Razorpay could not process the refund");
  }
};

const fetchPayment = async (paymentId) => {
  try {
    return await razorpay().payments.fetch(paymentId);
  } catch (error) {
    throw gatewayError(error, "We couldn't look up this payment with Razorpay");
  }
};

module.exports = {
  PROVIDER,
  paymentsEnabled,
  status,
  mode,
  createCheckout,
  verifyCheckoutSignature,
  verifyWebhookSignature,
  settlePayment,
  reconcileInvoice,
  findInvoiceByOrder,
  recordAttempt,
  refundPayment,
  fetchPayment,
  setClient,
};
