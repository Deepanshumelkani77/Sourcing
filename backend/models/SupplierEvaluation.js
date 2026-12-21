const mongoose = require("mongoose");
const { EVALUATION_MEASURES, EVALUATION_RECOMMENDATIONS } = require("../utils/supplierConstants");

const { Schema } = mongoose;

// A score is optional: leave it null when there is not enough evidence.
const measureSchema = new Schema(
  {
    score: { type: Number, min: 1, max: 5, default: null },
    comment: { type: String, trim: true, default: "" },
  },
  { _id: false }
);

const scores = {};
EVALUATION_MEASURES.forEach((m) => {
  scores[m] = { type: measureSchema, default: () => ({}) };
});

const supplierEvaluationSchema = new Schema(
  {
    supplier: { type: Schema.Types.ObjectId, ref: "Supplier", required: true, index: true },
    evaluationDate: { type: Date, default: Date.now },
    period: { type: String, trim: true, default: "" }, // e.g. "Q4 2026" or "PO-2026-014"
    relatedOrder: { type: Schema.Types.ObjectId, ref: "Order" },
    scores,
    overallScore: { type: Number, default: null },
    summary: { type: String, trim: true, default: "" },
    recommendation: { type: String, enum: ["", ...EVALUATION_RECOMMENDATIONS], default: "" },
    evaluatedBy: { type: Schema.Types.ObjectId, ref: "Admin" },
  },
  { timestamps: true }
);

supplierEvaluationSchema.pre("validate", function () {
  const values = EVALUATION_MEASURES.map((m) => this.scores?.[m]?.score).filter(
    (v) => typeof v === "number"
  );
  this.overallScore = values.length
    ? Math.round((values.reduce((a, b) => a + b, 0) / values.length) * 10) / 10
    : null;
});

module.exports =
  mongoose.models.SupplierEvaluation ||
  mongoose.model("SupplierEvaluation", supplierEvaluationSchema);
