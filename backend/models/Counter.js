const mongoose = require("mongoose");

// Atomic sequence generator, e.g. for human-readable supplier codes (SUP-00001).
const counterSchema = new mongoose.Schema({
  _id: { type: String, required: true },
  seq: { type: Number, default: 0 },
});

counterSchema.statics.next = async function (name) {
  const doc = await this.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { returnDocument: "after", upsert: true }
  );
  return doc.seq;
};

module.exports = mongoose.models.Counter || mongoose.model("Counter", counterSchema);
