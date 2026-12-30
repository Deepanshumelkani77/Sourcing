const mongoose = require("mongoose");

// Warehouse add-on settings (one document). Price and limits are set by the team in
// the admin panel; the add-on stays hidden from suppliers until it is switched on.
const warehouseSettingsSchema = new mongoose.Schema(
  {
    _id: { type: String, required: true },
    enabled: { type: Boolean, default: false },
    monthlyPrice: { type: Number, min: 0, default: 0 },
    // 0 = no limit
    maxStoredSamples: { type: Number, min: 0, default: 0 },
    shipmentsPerMonth: { type: Number, min: 0, default: 0 },
    // Short lines shown to suppliers under "What's included"
    inclusions: { type: [String], default: [] },
    // Where suppliers send samples; shown only to suppliers with an active add-on
    address: {
      name: { type: String, trim: true, default: "" },
      contactPerson: { type: String, trim: true, default: "" },
      phone: { type: String, trim: true, default: "" },
      line1: { type: String, trim: true, default: "" },
      city: { type: String, trim: true, default: "" },
      state: { type: String, trim: true, default: "" },
      postalCode: { type: String, trim: true, default: "" },
      country: { type: String, trim: true, default: "India" },
      instructions: { type: String, trim: true, default: "" },
    },
    updatedByName: { type: String, trim: true, default: "" },
  },
  { timestamps: true }
);

module.exports = mongoose.models.WarehouseSettings || mongoose.model("WarehouseSettings", warehouseSettingsSchema);
