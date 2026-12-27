const mongoose = require("mongoose");

const { parseSpecifications, specsToText } = require("../utils/productSpecs");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const specSchema = new Schema(
  { label: { type: String, trim: true, required: true }, value: { type: String, trim: true, required: true } },
  { _id: false }
);

// Many-to-many link between suppliers and products, with capability details.
// `product` links to the website catalogue when the item exists there; otherwise
// `productName` alone describes what the supplier can make.
//
// The listing fields mirror the catalogue Product schema (models/Product.js), so a verified
// supplier product can be published to the website without re-typing anything.
const supplierProductSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    product: { type: Schema.Types.ObjectId, ref: "Product", index: true },

    // ---- Listing (same fields as the catalogue Product) ----
    productName: { type: String, required: [true, "Product name is required"], trim: true },
    category: str,
    subCategory: str,
    shortDescription: str,
    description: str,
    features: { type: [String], default: [] },
    applications: { type: [String], default: [] },
    packageContents: { type: [String], default: [] },
    // Structured specifications (Product.specifications). `specifications` keeps the same
    // data as "Label: value" text for search, older records and CSV upload; the two are kept in step.
    specs: { type: [specSchema], default: [] },
    specifications: str,
    customization: { type: Boolean, default: false },
    customizationDetails: str,
    countryOfOrigin: str,
    bis: {
      status: { type: String, enum: ["", "applicable", "not_applicable"], default: "" },
      standard: { type: String, trim: true, default: "", maxlength: 120 },
      licenseNumber: { type: String, trim: true, default: "", maxlength: 80 },
      note: { type: String, trim: true, default: "", maxlength: 500 },
    },
    // Supplier asked for our BIS registration service for this product (internal, never shown on the website)
    bisServiceRequested: { type: Boolean, default: false },
    // Optional Chinese version of the listing (becomes the catalogue ProductTranslation "zh")
    translationZh: {
      productName: str,
      category: str,
      subCategory: str,
      shortDescription: str,
      description: str,
      features: { type: [String], default: [] },
      applications: { type: [String], default: [] },
      packageContents: { type: [String], default: [] },
      specs: { type: [specSchema], default: [] },
      customizationDetails: str,
    },

    // ---- Supply & commercial terms (sourcing team only, never shown on the website) ----
    modelNumber: str,
    brandName: str,
    hsCode: str,
    moq: { type: Number, min: 0 },
    moqUnit: { type: String, trim: true, default: "pcs" },
    monthlyCapacity: str,
    leadTimeDays: { type: Number, min: 0 },
    indicativePrice: { type: Number, min: 0 },
    currency: { type: String, trim: true, default: "USD" },
    incoterm: str,
    portOfLoading: str,
    sampleAvailable: { type: Boolean, default: false },
    sampleCost: { type: Number, min: 0 },
    packagingDetails: str,
    warranty: str,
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

// Keep the structured and plain-text specifications in step
supplierProductSchema.pre("validate", function syncSpecifications() {
  if (this.isModified("specs")) {
    this.specifications = specsToText(this.specs);
  } else if (this.isModified("specifications") && !(this.specs || []).length && this.specifications) {
    this.specs = parseSpecifications(this.specifications);
  }
});

supplierProductSchema.index({ productName: 1 });
supplierProductSchema.index(
  { supplier: 1, product: 1 },
  { unique: true, partialFilterExpression: { product: { $type: "objectId" } } }
);

module.exports =
  mongoose.models.SupplierProduct || mongoose.model("SupplierProduct", supplierProductSchema);
