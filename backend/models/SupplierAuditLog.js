const mongoose = require("mongoose");

const { Schema } = mongoose;

// Append-only audit trail for the Supplier Management System.
// Records who did what and when: creates, edits, status changes,
// verification decisions, document access, archive and export actions.
const supplierAuditLogSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", index: true },
    action: { type: String, required: true, trim: true },
    entityType: { type: String, trim: true, default: "supplier" },
    entityId: { type: Schema.Types.ObjectId },
    summary: { type: String, trim: true, default: "" },
    changes: {
      type: [
        new Schema(
          { field: String, from: Schema.Types.Mixed, to: Schema.Types.Mixed },
          { _id: false }
        ),
      ],
      default: [],
    },
    performedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
    performedByName: { type: String, trim: true, default: "" },
  },
  { timestamps: { createdAt: true, updatedAt: false } }
);

supplierAuditLogSchema.index({ supplier: 1, createdAt: -1 });
supplierAuditLogSchema.index({ createdAt: -1 });

module.exports =
  mongoose.models.SupplierAuditLog || mongoose.model("SupplierAuditLog", supplierAuditLogSchema);
