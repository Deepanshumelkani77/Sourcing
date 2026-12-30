const mongoose = require("mongoose");
const Counter = require("./Counter");

// Samples a supplier sends to our India warehouse (warehouse add-on).
const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const WAREHOUSE_SHIPMENT_STATUSES = [
  "submitted",  // supplier recorded the shipment
  "in_transit", // supplier added courier / tracking or our team confirmed dispatch
  "received",   // arrived at the warehouse, being checked
  "stored",     // checked and stored; available to show or send to buyers
  "issue",      // problem on arrival (damaged, short, wrong items)
  "returned",   // sent back to the supplier
  "cancelled",  // withdrawn by the supplier before dispatch
];

const itemSchema = new Schema(
  {
    supplierProduct: { type: Schema.Types.ObjectId, ref: "SupplierProduct" },
    productName: { type: String, required: true, trim: true, maxlength: 200 },
    quantity: { type: Number, required: true, min: 1, max: 100000 },
    receivedQuantity: { type: Number, min: 0 },
    notes: { ...str, maxlength: 300 },
  },
  { _id: true }
);

const historySchema = new Schema(
  {
    status: { type: String, enum: WAREHOUSE_SHIPMENT_STATUSES },
    note: str,
    byName: str,
    via: { type: String, enum: ["supplier_portal", "admin", "system"], default: "admin" },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const warehouseShipmentSchema = new Schema(
  {
    shipmentNumber: { type: String, unique: true, index: true },
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    items: { type: [itemSchema], validate: [(v) => v.length > 0 && v.length <= 50, "Add between 1 and 50 products"] },
    cartons: { type: Number, min: 1, max: 1000 },
    grossWeightKg: { type: Number, min: 0, max: 100000 },
    courier: { ...str, maxlength: 100 },
    trackingNumber: { ...str, maxlength: 100 },
    dispatchDate: Date,
    expectedArrival: Date,
    notes: { ...str, maxlength: 1000 },

    status: { type: String, enum: WAREHOUSE_SHIPMENT_STATUSES, default: "submitted", index: true },
    receivedAt: Date,
    storageLocation: { ...str, maxlength: 100 },
    adminNotes: { ...str, maxlength: 2000 }, // internal
    supplierMessage: { ...str, maxlength: 1000 }, // shown to the supplier
    history: { type: [historySchema], default: [] },
  },
  { timestamps: true }
);

warehouseShipmentSchema.pre("save", async function () {
  if (!this.shipmentNumber) {
    const seq = await Counter.next("warehouse-shipment");
    this.shipmentNumber = `WHS-${new Date().getFullYear()}-${String(seq).padStart(5, "0")}`;
  }
});

module.exports = mongoose.models.WarehouseShipment || mongoose.model("WarehouseShipment", warehouseShipmentSchema);
module.exports.WAREHOUSE_SHIPMENT_STATUSES = WAREHOUSE_SHIPMENT_STATUSES;
