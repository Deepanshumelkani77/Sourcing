const mongoose = require("mongoose");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

// Many-to-many link between suppliers and products, with capability details.
// `product` links to the website catalogue when the item exists there; otherwise
// `productName` alone describes what the supplier can make.
const supplierProductSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    product: { type: Schema.Types.ObjectId, ref: "Product", index: true },
    productName: { type: String, required: [true, "Product name is required"], trim: true },
    category: str,
    specifications: str,
    moq: { type: Number, min: 0 },
    moqUnit: { type: String, trim: true, default: "pcs" },
    monthlyCapacity: str,
    leadTimeDays: { type: Number, min: 0 },
    indicativePrice: { type: Number, min: 0 },
    currency: { type: String, trim: true, default: "USD" },
    customization: { type: Boolean, default: false },
    isPreferred: { type: Boolean, default: false },
    // Set by the supplier on plans with featured placement (see utils/supplierPlans.js)
    isFeatured: { type: Boolean, default: false },
    images: {
      type: [
        new Schema(
          { url: { type: String, required: true }, publicId: { type: String, required: true } },
          { _id: true, timestamps: false }
        ),
      ],
      default: [],
    },
    notes: str,
    // Review of products suppliers add on the website. Once verified, the product is
    // published to (or linked with) the website catalogue through `product`.
    verification: {
      status: { type: String, enum: ["pending", "verified", "rejected"], default: "pending", index: true },
      notes: str, // reason shown to the supplier when rejected
      reviewedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
      reviewedAt: Date,
      submittedAt: { type: Date, default: Date.now },
      // "created" = this review created the catalogue product; "linked" = matched to an existing one
      publishMode: { type: String, enum: ["created", "linked", ""], default: "" },
    },
    // Who added the record: the sourcing team (admin panel) or the supplier (website portal)
    source: { type: String, enum: ["admin", "supplier_portal"], default: "admin" },
    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true }
);

supplierProductSchema.index({ productName: 1 });
supplierProductSchema.index(
  { supplier: 1, product: 1 },
  { unique: true, partialFilterExpression: { product: { $type: "objectId" } } }
);

module.exports =
  mongoose.models.SupplierProduct || mongoose.model("SupplierProduct", supplierProductSchema);
