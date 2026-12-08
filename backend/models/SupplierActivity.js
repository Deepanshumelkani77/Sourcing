const mongoose = require("mongoose");
const { ACTIVITY_TYPES } = require("../utils/supplierConstants");

const { Schema } = mongoose;
const str = { type: String, trim: true, default: "" };

// Communication log: calls, emails, meetings, WeChat notes and follow-up tasks.
const supplierActivitySchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    type: { type: String, enum: ACTIVITY_TYPES, default: "note" },
    subject: { type: String, required: [true, "Subject is required"], trim: true },
    notes: str,
    contactName: str,
    activityDate: { type: Date, default: Date.now },

    followUpDate: Date,
    followUpStatus: { type: String, enum: ["none", "pending", "done"], default: "none", index: true },
    completedAt: Date,
    completedBy: { type: Schema.Types.ObjectId, ref: "Admin" },

    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true }
);

supplierActivitySchema.index({ followUpStatus: 1, followUpDate: 1 });

supplierActivitySchema.pre("validate", function () {
  if (this.followUpDate && this.followUpStatus === "none") this.followUpStatus = "pending";
  if (!this.followUpDate && this.followUpStatus === "pending") this.followUpStatus = "none";
});

module.exports =
  mongoose.models.SupplierActivity || mongoose.model("SupplierActivity", supplierActivitySchema);
