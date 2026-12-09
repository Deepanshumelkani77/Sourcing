const jwt = require("jsonwebtoken");
const SupplierAccount = require("../models/SupplierAccount");
const Supplier = require("../models/Supplier");

const TOKEN_TYPE = "supplier";

const readToken = (req) => {
  if (req.cookies?.supplier_token) return req.cookies.supplier_token;
  const header = req.headers.authorization || "";
  return header.startsWith("Bearer ") ? header.slice(7) : null;
};

// Authenticates a supplier portal session. Supplier tokens carry `type: "supplier"`,
// so customer or admin tokens are never accepted here (and supplier tokens carry
// no `userId`, so they are never accepted by the customer or admin guards).
const protectSupplier = async (req, res, next) => {
  try {
    const token = readToken(req);
    if (!token) return res.status(401).json({ success: false, message: "Please sign in to your supplier account" });

    const decoded = jwt.verify(token, process.env.JWT_SECRET);
    if (decoded.type !== TOKEN_TYPE || !decoded.accountId) {
      return res.status(401).json({ success: false, message: "Please sign in to your supplier account" });
    }

    const account = await SupplierAccount.findById(decoded.accountId);
    if (!account) return res.status(401).json({ success: false, message: "Supplier account not found" });

    // Tokens issued before a password change stop working
    if (account.passwordChangedAt && decoded.iat * 1000 < account.passwordChangedAt.getTime() - 1000) {
      return res.status(401).json({ success: false, message: "Your session has expired. Please sign in again." });
    }

    if (!account.isActive) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_DEACTIVATED",
        message: "Your supplier account has been deactivated. Please contact the IndoChinaBridge sourcing team.",
      });
    }

    const supplier = await Supplier.findById(account.supplier);
    if (!supplier || supplier.isArchived) {
      return res.status(403).json({
        success: false,
        code: "ACCOUNT_DEACTIVATED",
        message: "Your supplier profile is no longer active. Please contact the IndoChinaBridge sourcing team.",
      });
    }

    req.supplierAccount = account;
    req.supplier = supplier;
    next();
  } catch (error) {
    return res.status(401).json({ success: false, message: "Your session has expired. Please sign in again." });
  }
};

// Small in-memory limiter for login / OTP endpoints. Enough for a single
// server instance; counts reset when the window passes or the server restarts.
const rateLimit = ({ windowMs, max, message, key = (req) => req.ip }) => {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.resetAt <= now) hits.delete(k);
  }, windowMs).unref();

  return (req, res, next) => {
    const k = `${key(req)}`;
    const now = Date.now();
    const entry = hits.get(k);
    if (!entry || entry.resetAt <= now) {
      hits.set(k, { count: 1, resetAt: now + windowMs });
      return next();
    }
    entry.count += 1;
    if (entry.count > max) {
      res.set("Retry-After", String(Math.ceil((entry.resetAt - now) / 1000)));
      return res.status(429).json({ success: false, message });
    }
    next();
  };
};

module.exports = { protectSupplier, rateLimit, TOKEN_TYPE };
