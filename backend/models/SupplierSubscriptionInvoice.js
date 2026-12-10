const mongoose = require("mongoose");
const Counter = require("./Counter");
const { PLAN_KEYS } = require("../utils/supplierPlans");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const PAYMENT_METHODS = ["bank_transfer", "upi", "card", "cheque", "cash", "online_gateway", "waived", "other"];
const INVOICE_KINDS = ["subscribe", "upgrade", "renewal", "admin"];

// One invoice per plan purchase or renewal. A paid invoice is what activates
// or extends a supplier's plan, whether it is settled offline and recorded by
// the team or (later) confirmed by an online payment gateway.
const invoiceSchema = new Schema(
  {
    invoiceNumber: { type: String, unique: true, index: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    plan: { type: String, enum: PLAN_KEYS, required: true },
    planName: str,
    kind: { type: String, enum: INVOICE_KINDS, default: "subscribe" },
    months: { type: Number, min: 1, max: 36, default: 1 },

    currency: { type: String, default: "INR" },
    listPrice: { type: Number, min: 0, default: 0 },
    // Unused value of the current plan, credited on upgrades
    credit: { type: Number, min: 0, default: 0 },
    amount: { type: Number, min: 0, required: true },

    status: { type: String, enum: ["pending", "paid", "cancelled"], default: "pending", index: true },
    dueDate: Date,
    requestedVia: { type: String, enum: ["supplier_portal", "admin", "system"], default: "supplier_portal" },
    requestedByName: str,

    // Settlement
    paidAt: Date,
    paymentMethod: { type: String, enum: [...PAYMENT_METHODS, ""], default: "" },
    paymentReference: str,
    gateway: {
      provider: str,
      orderId: str,
      paymentId: str,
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

invoiceSchema.pre("validate", async function () {
  if (!this.invoiceNumber) {
    const seq = await Counter.next("supplier-subscription-invoice");
    this.invoiceNumber = `SUB-${new Date().getFullYear()}-${String(seq).padStart(5, "0")}`;
  }
});

invoiceSchema.statics.PAYMENT_METHODS = PAYMENT_METHODS;

module.exports =
  mongoose.models.SupplierSubscriptionInvoice || mongoose.model("SupplierSubscriptionInvoice", invoiceSchema);
