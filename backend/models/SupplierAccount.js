const mongoose = require("mongoose");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

// Login identity for a supplier using the website's supplier portal.
// Kept separate from customer accounts (User) so a supplier session can never
// reach customer data and vice versa. Each account belongs to exactly one
// Supplier record, which is what the admin panel manages.
const supplierAccountSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, unique: true },

    firstName: { type: String, required: [true, "First name is required"], trim: true, maxlength: 60 },
    lastName: { type: String, trim: true, maxlength: 60, default: "" },
    designation: { ...str, maxlength: 80 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    phone: str,

    password: { type: String, required: true, select: false },
    emailVerified: { type: Boolean, default: false },

    // Admins can switch portal access off without touching the supplier record
    isActive: { type: Boolean, default: true },
    deactivatedReason: str,
    deactivatedAt: Date,
    deactivatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },

    lastLoginAt: Date,
    loginCount: { type: Number, default: 0 },
    passwordChangedAt: Date,

    resetPasswordToken: { type: String, select: false },
    resetPasswordExpires: { type: Date, select: false },
  },
  { timestamps: true }
);

module.exports =
  mongoose.models.SupplierAccount || mongoose.model("SupplierAccount", supplierAccountSchema);
