const mongoose = require("mongoose");

// Settings for supplier subscription offers, one document per offer.
// The offer rules live in services/supplierOfferService.js.
const supplierOfferSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    enabled: { type: Boolean, default: true },
    endsAt: { type: Date, default: null }, // null = no end date
    updatedByName: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.SupplierOffer || mongoose.model("SupplierOffer", supplierOfferSchema);
