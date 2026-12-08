const mongoose = require("mongoose");
const { ORDER_STATUSES } = require("../utils/supplierConstants");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const itemSchema = new Schema(
  {
    productName: { type: String, required: true, trim: true },
    quantity: { type: Number, min: 0, default: 0 },
    unit: { type: String, trim: true, default: "pcs" },
    unitPrice: { type: Number, min: 0, default: 0 },
  },
  { _id: false }
);

const milestoneSchema = new Schema(
  {
    label: { type: String, required: true, trim: true },
    dueDate: Date,
    completedDate: Date,
    notes: str,
  },
  { _id: true }
);

const issueSchema = new Schema(
  {
    title: { type: String, required: true, trim: true },
    description: str,
    severity: { type: String, enum: ["low", "medium", "high"], default: "medium" },
    status: { type: String, enum: ["open", "resolved"], default: "open" },
    reportedAt: { type: Date, default: Date.now },
    resolvedAt: Date,
    resolution: str,
  },
  { _id: true }
);

// A purchase order placed with a supplier. Optionally linked to the customer
// order (Order model) it fulfils.
const supplierOrderSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    poNumber: { type: String, required: [true, "PO number is required"], trim: true, uppercase: true },
    customerOrder: { type: Schema.Types.ObjectId, ref: "Order" },
    quotation: { type: Schema.Types.ObjectId, ref: "SupplierQuotation" },

    items: { type: [itemSchema], default: [] },
    currency: { type: String, trim: true, default: "USD" },
    totalAmount: { type: Number, min: 0, default: 0 },

    orderDate: { type: Date, default: Date.now },
    expectedDeliveryDate: Date, // agreed delivery / ready date
    actualDeliveryDate: Date,

    status: { type: String, enum: ORDER_STATUSES, default: "confirmed", index: true },
    milestones: { type: [milestoneSchema], default: [] },
    issues: { type: [issueSchema], default: [] },
    notes: str,

    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

supplierOrderSchema.index({ poNumber: 1 });

// true / false once delivered against an agreed date; null otherwise
supplierOrderSchema.virtual("deliveredOnTime").get(function () {
  if (!this.actualDeliveryDate || !this.expectedDeliveryDate) return null;
  return this.actualDeliveryDate <= this.expectedDeliveryDate;
});

supplierOrderSchema.pre("validate", function () {
  // Derive the total from line items when they carry prices; otherwise keep the entered total
  const itemsTotal = (this.items || []).reduce((s, i) => s + (i.quantity || 0) * (i.unitPrice || 0), 0);
  if (itemsTotal > 0) this.totalAmount = Math.round(itemsTotal * 100) / 100;
});

module.exports =
  mongoose.models.SupplierOrder || mongoose.model("SupplierOrder", supplierOrderSchema);
