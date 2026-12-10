const mongoose = require("mongoose");
const Counter = require("./Counter");

// A customer's request for a product sample, raised from the product landing
// page and worked by the sales team under CRM -> Leads -> Sample Requests.

const SAMPLE_STATUSES = [
  "new",          // just submitted
  "in_review",    // sales team is checking availability / cost
  "approved",     // sample confirmed, awaiting dispatch
  "dispatched",   // handed to courier
  "delivered",    // customer received it
  "completed",    // feedback taken / converted to an order discussion
  "rejected",     // cannot be provided
  "cancelled",    // withdrawn by customer
];

const SAMPLE_PURPOSES = [
  "quality_evaluation",
  "client_approval",
  "testing_certification",
  "market_research",
  "other",
];

const ORDER_TIMELINES = ["immediate", "1_3_months", "3_6_months", "exploring"];
const PRIORITIES = ["low", "normal", "high", "urgent"];
const PAYMENT_STATUSES = ["not_required", "pending", "paid", "waived"];

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: SAMPLE_STATUSES },
    note: { type: String, trim: true, default: "" },
    by: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    byName: { type: String, trim: true, default: "" },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const sampleRequestSchema = new mongoose.Schema(
  {
    requestNumber: { type: String, unique: true, index: true },

    userId: { type: mongoose.Schema.Types.ObjectId, ref: "User", default: null },

    /* Contact */
    firstName: { type: String, required: true, trim: true, maxlength: 50 },
    lastName: { type: String, required: true, trim: true, maxlength: 50 },
    email: { type: String, required: true, trim: true, lowercase: true, maxlength: 120 },
    phone: { type: String, required: true, trim: true, maxlength: 30 },
    companyName: { type: String, trim: true, default: "", maxlength: 150 },
    designation: { type: String, trim: true, default: "", maxlength: 80 },
    gstNumber: { type: String, trim: true, uppercase: true, default: "", maxlength: 20 },

    /* Product */
    productId: { type: mongoose.Schema.Types.ObjectId, ref: "Product", required: true },
    productName: { type: String, required: true, trim: true },
    productSlug: { type: String, trim: true, default: "" },
    productImage: { type: String, trim: true, default: "" },

    /* Sample requirement */
    sampleQuantity: { type: Number, required: true, min: 1, max: 1000 },
    specifications: { type: String, trim: true, default: "", maxlength: 1000 },
    purpose: { type: String, enum: SAMPLE_PURPOSES, default: "quality_evaluation" },
    expectedOrderQuantity: { type: String, trim: true, default: "", maxlength: 100 },
    orderTimeline: { type: String, enum: ORDER_TIMELINES, default: "exploring" },
    message: { type: String, trim: true, default: "", maxlength: 2000 },
    chargesAccepted: { type: Boolean, default: false },

    /* Delivery */
    shippingAddress: {
      line1: { type: String, required: true, trim: true, maxlength: 200 },
      line2: { type: String, trim: true, default: "", maxlength: 200 },
      city: { type: String, required: true, trim: true, maxlength: 80 },
      state: { type: String, trim: true, default: "", maxlength: 80 },
      postalCode: { type: String, required: true, trim: true, maxlength: 20 },
      country: { type: String, required: true, trim: true, default: "India", maxlength: 80 },
    },

    /* Workflow (admin) */
    status: { type: String, enum: SAMPLE_STATUSES, default: "new", index: true },
    priority: { type: String, enum: PRIORITIES, default: "normal" },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    adminNotes: { type: String, trim: true, default: "", maxlength: 4000 },
    rejectionReason: { type: String, trim: true, default: "", maxlength: 1000 },

    sampleCost: {
      amount: { type: Number, default: 0, min: 0 },
      currency: { type: String, default: "INR" },
      paymentStatus: { type: String, enum: PAYMENT_STATUSES, default: "not_required" },
    },

    shipment: {
      courier: { type: String, trim: true, default: "", maxlength: 80 },
      trackingNumber: { type: String, trim: true, default: "", maxlength: 80 },
      trackingUrl: { type: String, trim: true, default: "", maxlength: 300 },
      dispatchedAt: { type: Date, default: null },
      deliveredAt: { type: Date, default: null },
    },

    lead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null },

    statusHistory: [historySchema],
  },
  { timestamps: true }
);

sampleRequestSchema.index({ createdAt: -1 });
sampleRequestSchema.index({ email: 1 });

sampleRequestSchema.pre("validate", async function () {
  if (!this.requestNumber) {
    const seq = await Counter.next("sample-request");
    this.requestNumber = `SMP-${new Date().getFullYear()}-${String(seq).padStart(5, "0")}`;
  }
});

const SampleRequest =
  mongoose.models.SampleRequest || mongoose.model("SampleRequest", sampleRequestSchema);

module.exports = SampleRequest;
module.exports.SAMPLE_STATUSES = SAMPLE_STATUSES;
module.exports.SAMPLE_PURPOSES = SAMPLE_PURPOSES;
module.exports.ORDER_TIMELINES = ORDER_TIMELINES;
module.exports.PRIORITIES = PRIORITIES;
module.exports.PAYMENT_STATUSES = PAYMENT_STATUSES;
