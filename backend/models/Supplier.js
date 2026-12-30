const mongoose = require("mongoose");
const Counter = require("./Counter");
const {
  SUPPLIER_TYPES,
  SUPPLIER_STATUSES,
  LEAD_SOURCES,
  FACILITY_TYPES,
  ADDRESS_TYPES,
  CHECK_STATUSES,
  DEFAULT_VERIFICATION_CHECKS,
} = require("../utils/supplierConstants");
const { PLAN_KEYS } = require("../utils/supplierPlans");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

const contactSchema = new Schema(
  {
    name: { type: String, trim: true, required: [true, "Contact name is required"] },
    nameChinese: str,
    designation: str,
    phone: str,
    whatsapp: str,
    email: { type: String, trim: true, lowercase: true, default: "" },
    wechatId: str,
    isPrimary: { type: Boolean, default: false },
    notes: str,
    // Photo or PDF of the contact's business card
    visitingCard: {
      type: new Schema({ url: str, publicId: str, format: str, name: str }, { _id: false }),
      default: null,
    },
    // Letter from the company authorizing this person to act on its behalf
    authorizationLetter: {
      type: new Schema({ url: str, publicId: str, format: str, name: str }, { _id: false }),
      default: null,
    },
    // Best time to reach this contact, in their own time zone ("HH:MM", IANA zone)
    preferredContactTime: {
      from: { type: String, trim: true, match: [/^$|^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM for the contact time"], default: "" },
      to: { type: String, trim: true, match: [/^$|^([01]\d|2[0-3]):[0-5]\d$/, "Use HH:MM for the contact time"], default: "" },
      timeZone: { type: String, trim: true, default: "Asia/Shanghai" },
    },
  },
  { _id: true }
);

const addressSchema = new Schema(
  {
    type: { type: String, enum: ADDRESS_TYPES, default: "registered_office" },
    typeOther: { type: String, trim: true, maxlength: 100, default: "" },
    label: str,
    address: str,
    city: str,
    province: str,
    country: { type: String, trim: true, default: "China" },
    postalCode: str,
    // Map pin (optional), set when the location is picked on the map
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    isPrimary: { type: Boolean, default: false },
  },
  { _id: true }
);

const checkSchema = new Schema(
  {
    key: { type: String, required: true, trim: true },
    label: { type: String, required: true, trim: true },
    status: { type: String, enum: CHECK_STATUSES, default: "pending" },
    notes: str,
    checkedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    checkedAt: Date,
  },
  { _id: false }
);

const supplierSchema = new Schema(
  {
    supplierCode: { type: String, unique: true, index: true },

    // ---------- Basic information ----------
    companyName: { type: String, required: [true, "Company name is required"], trim: true },
    companyNameChinese: str,
    supplierType: { type: String, enum: SUPPLIER_TYPES, default: "manufacturer" },
    // The supplier's own description when the type is "other"
    supplierTypeOther: { type: String, trim: true, maxlength: 100, default: "" },
    country: { type: String, trim: true, default: "China" },
    province: str,
    city: str,
    address: str,
    // Map pin of the company address (optional)
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    website: str,

    // ---------- Contacts & addresses ----------
    contacts: { type: [contactSchema], default: [] },
    addresses: { type: [addressSchema], default: [] },

    // ---------- Business details ----------
    business: {
      registeredNameEnglish: str,
      registeredNameChinese: str,
      unifiedSocialCreditCode: str,
      registrationNumber: str,
      registeredCapital: str,
      yearEstablished: { type: Number, min: 1800, max: 2100 },
      facilityType: { type: String, enum: FACILITY_TYPES, default: "" },
      facilityTypeOther: { type: String, trim: true, maxlength: 100, default: "" },
      employeeCount: str,
      exportExperienceYears: { type: Number, min: 0 },
      exportMarkets: { type: [String], default: [] },
      certifications: { type: [String], default: [] },
    },

    // ---------- Product capabilities ----------
    capabilities: {
      categories: { type: [String], default: [] },
      mainProducts: { type: [String], default: [] },
      specifications: str,
      moqNotes: str,
      monthlyCapacity: str,
      // Standard export package: size, weight and CBM
      packaging: {
        packingUnit: { type: String, trim: true, maxlength: 40, default: "Carton" },
        unitsPerPackage: { type: Number, min: 0, default: null },
        length: { type: Number, min: 0, default: null },
        width: { type: Number, min: 0, default: null },
        height: { type: Number, min: 0, default: null },
        dimensionUnit: { type: String, enum: ["cm", "mm", "m", "in"], default: "cm" },
        cbm: { type: Number, min: 0, default: null },
        grossWeight: { type: Number, min: 0, default: null },
        netWeight: { type: Number, min: 0, default: null },
        weightUnit: { type: String, enum: ["kg", "lb"], default: "kg" },
      },
      oem: { type: Boolean, default: false },
      odm: { type: Boolean, default: false },
      privateLabel: { type: Boolean, default: false },
      customizationNotes: str,
      targetMarkets: { type: [String], default: [] },
    },

    // ---------- Commercial details ----------
    commercial: {
      currency: { type: String, trim: true, default: "CNY" },
      priceNotes: str,
      paymentTerms: str,
      leadTimeDays: { type: Number, min: 0 },
      incoterms: { type: [String], default: [] },
      quotationValidityDays: { type: Number, min: 0 },
      portsOfLoading: { type: [String], default: [] },
      shippingNotes: str,
    },

    // ---------- Status & verification ----------
    status: { type: String, enum: SUPPLIER_STATUSES, default: "new", index: true },
    statusReason: str,
    statusChangedAt: Date,
    statusChangedBy: { type: Schema.Types.ObjectId, ref: "Admin" },

    verification: {
      checks: {
        type: [checkSchema],
        default: () => DEFAULT_VERIFICATION_CHECKS.map((c) => ({ ...c, status: "pending" })),
      },
      verifiedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
      verifiedAt: Date,
      rejectedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
      rejectedAt: Date,
      rejectionReason: str,
      lastReviewedAt: Date,
      lastReviewedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    },

    // ---------- Internal controls ----------
    assignedTo: { type: Schema.Types.ObjectId, ref: "Admin", index: true },
    leadSource: { type: String, enum: [...LEAD_SOURCES, ""], default: "" },
    leadSourceDetails: str,
    tags: { type: [String], default: [] },
    internalNotes: str,
    // Derived from pending follow-ups in supplier activities
    nextFollowUpDate: Date,

    // ---------- Performance summary (derived from evaluations) ----------
    rating: {
      average: { type: Number, default: null },
      count: { type: Number, default: 0 },
      lastEvaluatedAt: Date,
      // Recommendation from the most recent evaluation that gave one
      recommendation: { type: String, default: "" },
      breakdown: {
        quality: { type: Number, default: null },
        pricing: { type: Number, default: null },
        delivery: { type: Number, default: null },
        communication: { type: Number, default: null },
        documentation: { type: Number, default: null },
      },
    },

    // ---------- Archive (soft delete) ----------
    isArchived: { type: Boolean, default: false, index: true },
    archivedAt: Date,
    archivedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    archiveReason: str,

    // ---------- Supplier portal (self-registration on the website) ----------
    registrationChannel: { type: String, enum: ["admin", "supplier_portal"], default: "admin", index: true },
    portal: {
      account: { type: Schema.Types.ObjectId, ref: "SupplierAccount" },
      registeredAt: Date,
      submittedForReviewAt: Date,
      lastUpdatedAt: Date,
      profileCompletion: { type: Number, min: 0, max: 100, default: 0 },
    },

    // ---------- Subscription plan (see utils/supplierPlans.js) ----------
    // A paid plan runs until currentPeriodEnd; after that the supplier is on Free.
    // Warehouse add-on: samples stored at our India warehouse (services/warehouseService.js)
    warehouse: {
      status: { type: String, enum: ["none", "active", "expired", "cancelled"], default: "none" },
      startedAt: Date,
      currentPeriodStart: Date,
      currentPeriodEnd: { type: Date, index: true },
      pendingInvoice: { type: Schema.Types.ObjectId, ref: "SupplierSubscriptionInvoice" },
      lastPaymentAt: Date,
    },
    subscription: {
      plan: { type: String, enum: PLAN_KEYS, default: "free", index: true },
      status: { type: String, enum: ["active", "expired", "cancelled"], default: "active" },
      // Higher numbers are listed first wherever the platform ranks suppliers
      placementPriority: { type: Number, default: 0, index: true },
      startedAt: Date,
      currentPeriodStart: Date,
      currentPeriodEnd: { type: Date, index: true },
      // The part of the current period that was free (first-purchase offer)
      bonusStart: Date,
      bonusEnd: Date,
      cancelAtPeriodEnd: { type: Boolean, default: false },
      // A lower plan the supplier chose; it is invoiced when the current plan ends
      scheduledPlan: { type: String, enum: [...PLAN_KEYS, null], default: null },
      pendingInvoice: { type: Schema.Types.ObjectId, ref: "SupplierSubscriptionInvoice" },
      lastPaidPlan: { type: String, default: null },
      lastPaymentAt: Date,
      endedAt: Date,
    },

    // ---------- Brand presentation (plan dependent) ----------
    branding: {
      logo: { url: str, publicId: str },
      banner: { url: str, publicId: str },
      tagline: str,
      about: str,
      videoUrl: str,
      accentColor: str,
      highlights: { type: [String], default: [] },
    },

    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    updatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true, toJSON: { virtuals: true }, toObject: { virtuals: true } }
);

supplierSchema.index({ "capabilities.categories": 1 });
supplierSchema.index({ province: 1 });
supplierSchema.index({ updatedAt: -1 });

supplierSchema.virtual("primaryContact").get(function () {
  const contacts = this.contacts || [];
  return contacts.find((c) => c.isPrimary) || contacts[0] || null;
});

supplierSchema.pre("validate", async function () {
  if (this.supplierType !== "other") this.supplierTypeOther = "";
  for (const a of this.addresses || []) if (a.type !== "other") a.typeOther = "";
  if (this.business && this.business.facilityType !== "other") this.business.facilityTypeOther = "";
  if (!this.supplierCode) {
    const seq = await Counter.next("supplier");
    this.supplierCode = `SUP-${String(seq).padStart(5, "0")}`;
  }
  // Keep exactly one primary contact / address when any exist
  for (const list of [this.contacts, this.addresses]) {
    if (list && list.length && !list.some((i) => i.isPrimary)) list[0].isPrimary = true;
  }
});

module.exports = mongoose.models.Supplier || mongoose.model("Supplier", supplierSchema);
