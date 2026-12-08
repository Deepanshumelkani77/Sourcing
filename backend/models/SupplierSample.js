const mongoose = require("mongoose");
const { SAMPLE_STATUSES, INSPECTION_RESULTS } = require("../utils/supplierConstants");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const supplierSampleSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    quotation: { type: Schema.Types.ObjectId, ref: "SupplierQuotation" },
    productName: { type: String, required: [true, "Product name is required"], trim: true },
    description: str,
    quantity: { type: Number, min: 0, default: 1 },

    requestDate: { type: Date, default: Date.now },
    cost: { type: Number, min: 0 },
    currency: { type: String, trim: true, default: "USD" },
    paidBy: { type: String, enum: ["company", "supplier", "customer", ""], default: "" },

    courier: str,
    trackingNumber: str,
    dispatchedDate: Date,
    receivedDate: Date,

    status: { type: String, enum: SAMPLE_STATUSES, default: "requested", index: true },

    inspection: {
      result: { type: String, enum: INSPECTION_RESULTS, default: "pending" },
      inspectedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
      inspectedAt: Date,
      defects: str,
      notes: str,
    },
    feedback: str,

    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.SupplierSample || mongoose.model("SupplierSample", supplierSampleSchema);
