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

    // Employee responsible for following up. Shows on their dashboard until marked done.
    handledBy: { type: Schema.Types.ObjectId, ref: "Admin", default: null, index: true },

    followUpDate: Date,
    followUpStatus: { type: String, enum: ["none", "pending", "done"], default: "none", index: true },
    completedAt: Date,
    completedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    completionNote: str,

    createdBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true }
);

supplierActivitySchema.index({ followUpStatus: 1, followUpDate: 1 });
supplierActivitySchema.index({ handledBy: 1, followUpStatus: 1 });

supplierActivitySchema.pre("validate", function () {
  // A follow-up exists when someone handles it (or, on older records, when it has a date)
  const hasFollowUp = !!(this.handledBy || this.followUpDate);
  if (hasFollowUp && this.followUpStatus === "none") this.followUpStatus = "pending";
  if (!hasFollowUp && this.followUpStatus !== "none") this.followUpStatus = "none";
});

module.exports =
  mongoose.models.SupplierActivity || mongoose.model("SupplierActivity", supplierActivitySchema);
