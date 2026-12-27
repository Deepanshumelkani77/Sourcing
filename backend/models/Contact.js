const mongoose = require("mongoose");

const contactSchema = new mongoose.Schema(
  {
    firstName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },

    middleName: {
      type: String,
      trim: true,
      maxlength: 50,
      default: "",
    },

    lastName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 50,
    },

    email: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },

    subject: {
      type: String,
      required: true,
      trim: true,
      enum: ["Sourcing Quote", "Machinery Sourcing", "Product Sourcing", "Quality Inspection", "Logistics Inquiry", "Partnership", "General Inquiry"],
    },

    message: {
      type: String,
      required: true,
      trim: true,
    },

    status: {
      type: String,
      enum: ["pending", "contacted", "resolved", "spam"],
      default: "pending",
    },

    // Admin handling
    phone: { type: String, trim: true, default: "" },
    adminNotes: { type: String, trim: true, default: "", maxlength: 4000 },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: "Admin", default: null },
    lead: { type: mongoose.Schema.Types.ObjectId, ref: "Lead", default: null },
    handledAt: { type: Date, default: null },
  },
  {
    timestamps: true,
  }
);

const Contact = mongoose.model("Contact", contactSchema);

module.exports = Contact;
