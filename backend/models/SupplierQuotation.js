const mongoose = require("mongoose");
const { CURRENCIES, INCOTERMS, QUOTATION_STATUSES } = require("../utils/supplierConstants");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

// Fields that are snapshotted into `revisions` whenever an offer changes.
const REVISION_FIELDS = [
  "unitPrice",
  "currency",
  "usdRate",
  "moq",
  "priceBreaks",
  "leadTimeDays",
  "paymentTerms",
  "incoterm",
  "validUntil",
  "toolingCost",
];

const priceBreakSchema = new Schema(
  {
    minQty: { type: Number, required: true, min: 0 },
    unitPrice: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const revisionSchema = new Schema(
  {
    revisionNumber: Number,
    snapshot: Schema.Types.Mixed,
    note: str,
    changedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    changedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const supplierQuotationSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    quotationNumber: str, // supplier's own reference
    // Groups offers for the same requirement so they can be compared side by side
    rfqReference: { type: String, trim: true, default: "", index: true },
    product: { type: Schema.Types.ObjectId, ref: "Product" },
    productName: { type: String, required: [true, "Product name is required"], trim: true },
    specifications: str,
    sourcingRequest: { type: Schema.Types.ObjectId, ref: "SourcingRequest" },

    currency: { type: String, enum: CURRENCIES, default: "USD" },
    unitPrice: { type: Number, required: [true, "Unit price is required"], min: 0 },
    // Value of 1 unit of `currency` in USD, used to normalise offers for comparison
    usdRate: { type: Number, min: 0, default: 1 },
    unit: { type: String, trim: true, default: "pcs" },
    moq: { type: Number, min: 0 },
    priceBreaks: { type: [priceBreakSchema], default: [] },

    leadTimeDays: { type: Number, min: 0 },
    paymentTerms: str,
    incoterm: { type: String, enum: [...INCOTERMS, ""], default: "" },
    portOfLoading: str,
    packaging: str,
    toolingCost: { type: Number, min: 0 },
    sampleAvailable: { type: Boolean, default: false },
    sampleCost: { type: Number, min: 0 },
    sampleLeadTimeDays: { type: Number, min: 0 },
    shippingAssumptions: str,
    exclusions: str,
    notes: str,

    quotationDate: { type: Date, default: Date.now },
    validUntil: Date,

    status: { type: String, enum: QUOTATION_STATUSES, default: "received", index: true },
    statusReason: str,

    revisionNumber: { type: Number, default: 1 },
    revisions: { type: [revisionSchema], default: [] },

    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

supplierQuotationSchema.index({ productName: 1 });
supplierQuotationSchema.index({ validUntil: 1 });

supplierQuotationSchema.virtual("unitPriceUSD").get(function () {
  if (this.unitPrice == null) return null;
  const rate = this.currency === "USD" ? 1 : this.usdRate;
  return rate ? Math.round(this.unitPrice * rate * 10000) / 10000 : null;
});

supplierQuotationSchema.virtual("isExpired").get(function () {
  return !!(this.validUntil && this.validUntil < new Date());
});

supplierQuotationSchema.statics.REVISION_FIELDS = REVISION_FIELDS;

module.exports =
  mongoose.models.SupplierQuotation || mongoose.model("SupplierQuotation", supplierQuotationSchema);
