const mongoose = require("mongoose");
const SupplierAuditLog = require("../models/SupplierAuditLog");

class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

// Wraps an async controller so every error becomes a clean JSON response.
const handle = (fn) => async (req, res) => {
  try {
    await fn(req, res);
  } catch (error) {
    if (error instanceof HttpError) {
      return res.status(error.status).json({ success: false, message: error.message });
    }
    if (error instanceof mongoose.Error.ValidationError) {
      const message = Object.values(error.errors).map((e) => e.message).join(", ");
      return res.status(400).json({ success: false, message });
    }
    if (error instanceof mongoose.Error.CastError) {
      return res.status(400).json({ success: false, message: `Invalid value for ${error.path}` });
    }
    if (error && error.code === 11000) {
      return res.status(409).json({ success: false, message: "A record with these details already exists" });
    }
    console.error("Supplier module error:", error);
    return res.status(500).json({ success: false, message: "Something went wrong. Please try again." });
  }
};

const escapeRegex = (s = "") => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Copy only whitelisted keys that are present in `source`.
const pick = (source = {}, keys = []) => {
  const out = {};
  keys.forEach((k) => {
    if (Object.prototype.hasOwnProperty.call(source, k)) out[k] = source[k];
  });
  return out;
};

const adminName = (u) =>
  u ? `${u.firstName || ""} ${u.lastName || ""}`.trim() || u.email || "Unknown user" : "System";

const isPlainObject = (v) =>
  v !== null && typeof v === "object" && !Array.isArray(v) && !(v instanceof Date) && !mongoose.isValidObjectId(v);

// Turn a stored value into something short and readable for the audit trail.
const display = (v) => {
  if (v === undefined || v === null || v === "") return null;
  if (v instanceof Date) return v.toISOString().slice(0, 10);
  if (Array.isArray(v)) {
    if (!v.length) return null;
    if (v.every((x) => typeof x !== "object")) return v.join(", ").slice(0, 300);
    return `${v.length} item${v.length === 1 ? "" : "s"}`;
  }
  if (typeof v === "object" && v._bsontype === "ObjectId") return String(v);
  if (typeof v === "object") return JSON.stringify(v).slice(0, 300);
  return String(v).slice(0, 300);
};

const comparable = (v) => {
  if (v === undefined || v === null || v === "") return null;
  if (Array.isArray(v)) {
    if (!v.length) return null;
    return JSON.stringify(
      v.map((x) => {
        if (x && typeof x === "object") {
          const { _id, ...rest } = x;
          return rest;
        }
        return x;
      })
    );
  }
  if (v instanceof Date) return v.toISOString();
  return JSON.stringify(v);
};

// Field-level diff between two plain objects, one nesting level deep
// (e.g. "business.registrationNumber"), limited to `fields`.
const diffChanges = (before = {}, after = {}, fields = []) => {
  const changes = [];
  fields.forEach((field) => {
    const a = before[field];
    const b = after[field];
    if (isPlainObject(a) || isPlainObject(b)) {
      const keys = new Set([...Object.keys(a || {}), ...Object.keys(b || {})]);
      keys.forEach((k) => {
        if (k === "_id") return;
        if (comparable(a?.[k]) !== comparable(b?.[k])) {
          changes.push({ field: `${field}.${k}`, from: display(a?.[k]), to: display(b?.[k]) });
        }
      });
    } else if (comparable(a) !== comparable(b)) {
      changes.push({ field, from: display(a), to: display(b) });
    }
  });
  return changes;
};

const toPlain = (doc) => (doc && typeof doc.toObject === "function" ? doc.toObject({ virtuals: false }) : doc || {});

// Never let an audit failure break the user's action.
// `actorName` marks actions taken outside the admin panel (e.g. by the supplier
// in the website portal); those entries have no admin in performedBy.
const logAudit = async (req, { supplier, action, entityType = "supplier", entityId, summary = "", changes = [], actorName }) => {
  try {
    await SupplierAuditLog.create({
      supplier,
      action,
      entityType,
      entityId,
      summary,
      changes,
      performedBy: actorName ? undefined : req?.user?._id,
      performedByName: actorName || adminName(req?.user),
    });
  } catch (error) {
    console.error("Supplier audit log failed:", error.message);
  }
};

module.exports = { HttpError, handle, escapeRegex, pick, adminName, diffChanges, toPlain, logAudit };
