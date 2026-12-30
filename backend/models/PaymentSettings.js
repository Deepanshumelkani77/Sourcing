const mongoose = require("mongoose");

// How online (Razorpay) payments are charged. One document, _id "payments".
// Prices and invoices stay in CNY; Razorpay is charged the INR equivalent at
// cnyToInr so suppliers can pay by UPI, net banking, wallets and cards
// (Razorpay offers those only for INR). cnyToInr = 0 means "charge in CNY" (cards only).
const paymentSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    cnyToInr: { type: Number, min: 0, default: 0 },
    updatedByName: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.PaymentSettings || mongoose.model("PaymentSettings", paymentSettingsSchema);
