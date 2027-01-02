const mongoose = require("mongoose");
const Counter = require("./Counter");
const { PLAN_KEYS, CURRENCY } = require("../utils/supplierPlans");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const PAYMENT_METHODS = ["bank_transfer", "upi", "card", "cheque", "cash", "online_gateway", "waived", "other"];
const INVOICE_KINDS = ["subscribe", "upgrade", "renewal", "admin", "setup"];

// One invoice per plan purchase or renewal. A paid invoice is what activates
// or extends a supplier's plan, whether it is settled offline and recorded by
// the team or (later) confirmed by an online payment gateway.
const invoiceSchema = new Schema(
  {
    invoiceNumber: { type: String, unique: true, index: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    // What is being paid for: a subscription plan or the warehouse add-on
    // setup = the one-time platform setup fee on its own (plan invoices can also carry it in setupFee)
    product: { type: String, enum: ["plan", "warehouse", "setup"], default: "plan", index: true },
    plan: { type: String, enum: PLAN_KEYS, required: function () { return this.product !== "warehouse"; } },
    planName: str,
    kind: { type: String, enum: INVOICE_KINDS, default: "subscribe" },
    months: { type: Number, min: 0, max: 36, default: 3 },
    // Free months added after the paid ones (first-purchase offer)
    bonusMonths: { type: Number, min: 0, max: 12, default: 0 },

    currency: { type: String, default: CURRENCY },
    listPrice: { type: Number, min: 0, default: 0 },
    // Unused value of the current plan, credited on upgrades
    credit: { type: Number, min: 0, default: 0 },
    // One-time platform setup fee included in amount (0 when already paid)
    setupFee: { type: Number, min: 0, default: 0 },
    amount: { type: Number, min: 0, required: true },

    status: { type: String, enum: ["pending", "paid", "cancelled"], default: "pending", index: true },
    dueDate: Date,
    requestedVia: { type: String, enum: ["supplier_portal", "admin", "system"], default: "supplier_portal" },
    requestedByName: str,

    // Settlement
    paidAt: Date,
    paymentMethod: { type: String, enum: [...PAYMENT_METHODS, ""], default: "" },
    paymentReference: str,
    // Online payment (Razorpay). orderId is the open checkout order; paymentId the captured payment.
    gateway: {
      provider: str,
      orderId: str,
      orderAmount: { type: Number, min: 0 }, // in the smallest unit (paise / fen)
      // What Razorpay charged: CNY invoices are charged in INR at the admin exchange rate
      chargeCurrency: str,
      chargeAmount: { type: Number, min: 0 }, // major units (rupees)
      exchangeRate: { type: Number, min: 0 }, // 1 CNY = exchangeRate INR (0 = no conversion)
      orderCreatedAt: Date,
      paymentId: str,
      method: str, // card, upi, netbanking, wallet, emi...
      email: str,
      contact: str,
      capturedAt: Date,
      claimedAt: Date, // a payment is being applied (guards against double activation)
    },
    // Every online payment attempt, successful or not (from checkout and webhooks)
    paymentAttempts: {
      type: [
        new Schema(
          {
            provider: { type: String, default: "razorpay" },
            orderId: str,
            paymentId: str,
            status: { type: String, enum: ["created", "authorized", "captured", "failed", "refund_required"], default: "created" },
            amount: Number, // paise
            currency: str, // charged currency (INR, or the invoice currency)
            method: str,
            errorCode: str,
            errorDescription: str,
            source: { type: String, enum: ["checkout", "webhook", "system"], default: "checkout" },
            at: { type: Date, default: Date.now },
          },
          { _id: false }
        ),
      ],
      default: [],
    },
    // Set when money arrived for an invoice that can no longer be paid (e.g. it was cancelled)
    attention: {
      reason: { type: String, enum: ["", "paid_after_cancel", "duplicate_payment"], default: "" },
      paymentId: str,
      amount: Number, // rupees
      currency: str,
      at: Date,
      resolvedAt: Date,
      resolvedByName: str,
      resolution: str,
    },
    recordedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    periodStart: Date,
    periodEnd: Date,

    cancelledAt: Date,
    cancelReason: str,
    cancelledByName: str,
    notes: str,
  },
  { timestamps: true }
);

invoiceSchema.index({ supplier: 1, createdAt: -1 });
invoiceSchema.index({ status: 1, paidAt: -1 });
invoiceSchema.index({ "gateway.orderId": 1 });
invoiceSchema.index({ "paymentAttempts.orderId": 1 });
invoiceSchema.index({ "attention.reason": 1 });

invoiceSchema.pre("validate", async function () {
  if (!this.invoiceNumber) {
    const seq = await Counter.next("supplier-subscription-invoice");
    this.invoiceNumber = `SUB-${new Date().getFullYear()}-${String(seq).padStart(5, "0")}`;
  }
});

invoiceSchema.statics.PAYMENT_METHODS = PAYMENT_METHODS;

module.exports =
  mongoose.models.SupplierSubscriptionInvoice || mongoose.model("SupplierSubscriptionInvoice", invoiceSchema);
