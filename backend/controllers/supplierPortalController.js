// Supplier portal: lets suppliers register on the website, sign in, and manage
// their own supplier record. Everything they enter lands in the same Supplier
// collection the admin panel uses, so the sourcing team can track, verify and
// work with portal suppliers exactly like suppliers they add themselves.

const bcrypt = require("bcryptjs");
const crypto = require("crypto");
const jwt = require("jsonwebtoken");
const mongoose = require("mongoose");
const path = require("path");

const Supplier = require("../models/Supplier");
const SupplierAccount = require("../models/SupplierAccount");
const SupplierProduct = require("../models/SupplierProduct");
const SupplierDocument = require("../models/SupplierDocument");
const Product = require("../models/Product");
const OTP = require("../models/OTP");
const { cloudinary } = require("../config/cloudinary");
const generateOTP = require("../utils/generateOTP");
const { SUPPLIER_TYPES } = require("../utils/supplierConstants");
const { HttpError, handle, escapeRegex, pick, diffChanges, toPlain, logAudit } = require("../utils/supplierHelpers");
const { computeProfileCompletion } = require("../utils/supplierProfileCompletion");
const { sanitizeSupplierInput } = require("./supplierController");
const { uploadPrivate } = require("./supplierRecordsController");
const { removeUnusedCards, uploadCardHandler } = require("../utils/contactCard");
const {
  sendSupplierOTPEmail,
  sendSupplierPasswordResetEmail,
  sendSupplierWelcomeEmail,
} = require("../services/emailService");
const { TOKEN_TYPE } = require("../middleware/supplierAuthMiddleware");
const { resolveSubscription, requiredPlanFor, getPlan } = require("../utils/supplierPlans");
const offers = require("../services/supplierOfferService");
const {
  SUPPLIER_EDITABLE_FIELDS,
  REVIEW_FIELDS,
  sanitizeSupplierProduct,
  assertRequired,
  catalogueTaxonomy,
} = require("../utils/supplierProductFields");
const SupplierSubscriptionInvoice = require("../models/SupplierSubscriptionInvoice");

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const PHONE_RX = /^\+?[0-9]{7,15}$/;
const OTP_PURPOSE = "supplier-signup";
const OTP_TTL_MS = 10 * 60 * 1000;
const VERIFIED_OTP_TTL_MS = 30 * 60 * 1000; // time allowed between verifying the email and finishing signup
const OTP_RESEND_COOLDOWN_MS = 45 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const MAX_PRODUCTS = 200;
const { countPublished } = require("../utils/supplierPublishing");
const MAX_DOCUMENTS = 40;

const frontendUrl = () => (process.env.FRONTEND_URL || "https://www.indochinabridge.com").replace(/\/+$/, "");

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const normalizeEmail = (e) => String(e || "").toLowerCase().trim();
const hashOtp = (email, otp) => crypto.createHash("sha256").update(`${email}:${otp}`).digest("hex");
const sameHash = (a, b) => {
  const x = Buffer.from(String(a || ""), "hex");
  const y = Buffer.from(String(b || ""), "hex");
  return x.length === y.length && x.length > 0 && crypto.timingSafeEqual(x, y);
};

const validatePassword = (password) => {
  if (!password || String(password).length < 8) return "Password must be at least 8 characters";
  if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) return "Password must contain letters and numbers";
  return null;
};

const createToken = (account) =>
  jwt.sign({ accountId: String(account._id), type: TOKEN_TYPE }, process.env.JWT_SECRET, { expiresIn: "7d" });

const cookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: "none",
  path: "/",
  domain: process.env.COOKIE_DOMAIN || undefined,
};

const setSessionCookie = (res, token) =>
  res.cookie("supplier_token", token, { ...cookieOptions, maxAge: 7 * 24 * 60 * 60 * 1000 });

const actorName = (account) =>
  `${`${account.firstName || ""} ${account.lastName || ""}`.trim() || account.email} (supplier portal)`;

const accountView = (a) => ({
  id: a._id,
  firstName: a.firstName,
  lastName: a.lastName,
  designation: a.designation,
  email: a.email,
  phone: a.phone,
  emailVerified: a.emailVerified,
  lastLoginAt: a.lastLoginAt,
  createdAt: a.createdAt,
  role: "supplier",
});

const brandingView = (b = {}) => ({
  logo: b.logo?.url ? { url: b.logo.url } : null,
  banner: b.banner?.url ? { url: b.banner.url } : null,
  tagline: b.tagline || "",
  about: b.about || "",
  videoUrl: b.videoUrl || "",
  accentColor: b.accentColor || "",
  highlights: b.highlights || [],
});

// Plan details the portal needs on every page: what the supplier is on, what it allows,
// and any invoice waiting for payment.
const subscriptionSummary = async (supplier) => {
  const sub = resolveSubscription(supplier);
  const pending = supplier.subscription?.pendingInvoice
    ? await SupplierSubscriptionInvoice.findOne({ _id: supplier.subscription.pendingInvoice, status: "pending" })
        .select("supplier invoiceNumber product plan planName months amount credit setupFee bonusMonths currency dueDate createdAt kind")
        .lean()
    : null;
  if (pending) pending.bonusMonths = await offers.bonusMonthsForInvoice(pending);
  return {
    ...sub,
    scheduledPlanName: sub.scheduledPlan ? getPlan(sub.scheduledPlan).name : null,
    lastPaidPlanName: sub.lastPaidPlan ? getPlan(sub.lastPaidPlan).name : null,
    pendingInvoice: pending,
    // The first-purchase offer, while this supplier can still use it
    offer: await offers.offerForSupplier(supplier._id),
    // The verification badge is shown to buyers only on plans that include it
    verifiedBadge: supplier.status === "verified" && sub.features.verificationBadge,
  };
};

// Turns a missing plan feature into a clear "upgrade" error
const PLAN_FEATURE_LABELS = {
  companyLogo: "A company logo",
  productImages: "Product images",
  productSpecifications: "Product specifications",
  brandPresentation: "Enhanced brand presentation",
  featuredPlacement: "Featured product placement",
  promotionalMedia: "Product brochures and promotional media",
  customStorefront: "A customized storefront",
  bulkUpload: "Bulk product upload",
  categoryInsights: "Category visibility insights",
};
const requireFeature = (supplier, feature) => {
  const sub = resolveSubscription(supplier);
  if (sub.features[feature]) return sub;
  const plan = requiredPlanFor(feature);
  throw new HttpError(403, `${PLAN_FEATURE_LABELS[feature] || "This feature"} is available on the ${plan.name} and above. Upgrade your plan to use it.`);
};

// The supplier only ever sees their own business data – never internal notes,
// tags, owner assignment, lead source, ratings or verification check notes.
const supplierView = (s) => ({
  _id: s._id,
  supplierCode: s.supplierCode,
  companyName: s.companyName,
  companyNameChinese: s.companyNameChinese,
  supplierType: s.supplierType,
  supplierTypeOther: s.supplierTypeOther,
  country: s.country,
  province: s.province,
  city: s.city,
  address: s.address,
  latitude: s.latitude,
  longitude: s.longitude,
  website: s.website,
  contacts: s.contacts,
  addresses: s.addresses,
  business: s.business,
  capabilities: s.capabilities,
  commercial: s.commercial,
  status: s.status,
  statusChangedAt: s.statusChangedAt,
  verifiedAt: s.status === "verified" ? s.verification?.verifiedAt : undefined,
  registrationChannel: s.registrationChannel,
  branding: brandingView(s.branding),
  portal: {
    registeredAt: s.portal?.registeredAt,
    submittedForReviewAt: s.portal?.submittedForReviewAt,
    lastUpdatedAt: s.portal?.lastUpdatedAt,
  },
  createdAt: s.createdAt,
  updatedAt: s.updatedAt,
});

const sessionSummary = (account, supplier) => ({
  ...accountView(account),
  supplier: supplier
    ? { id: supplier._id, supplierCode: supplier.supplierCode, companyName: supplier.companyName, status: supplier.status }
    : null,
});

const completionFor = async (supplier) => {
  const [productCount, licenceCount] = await Promise.all([
    SupplierProduct.countDocuments({ supplier: supplier._id }),
    SupplierDocument.countDocuments({ supplier: supplier._id, documentType: "business_licence", reviewStatus: { $ne: "rejected" } }),
  ]);
  return computeProfileCompletion(toPlain(supplier), { productCount, licenceCount });
};

// Keep the stored percentage current so the admin directory can show it without extra queries
const refreshCompletion = async (supplier) => {
  const completion = await completionFor(supplier);
  await Supplier.updateOne(
    { _id: supplier._id },
    { $set: { "portal.profileCompletion": completion.percent, "portal.lastUpdatedAt": new Date() } }
  );
  return completion;
};

/* ------------------------------------------------------------------ */
/* Registration                                                        */
/* ------------------------------------------------------------------ */

exports.sendOtp = handle(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!EMAIL_RX.test(email)) throw new HttpError(400, "Please enter a valid email address");

  if (await SupplierAccount.exists({ email })) {
    throw new HttpError(409, "This email is already registered as a supplier. Please sign in instead.");
  }

  const existing = await OTP.findOne({ email, purpose: OTP_PURPOSE });
  if (existing && Date.now() - existing.updatedAt.getTime() < OTP_RESEND_COOLDOWN_MS) {
    throw new HttpError(429, "Please wait a moment before requesting a new code");
  }

  const otp = generateOTP();
  await OTP.findOneAndUpdate(
    { email, purpose: OTP_PURPOSE },
    { $set: { otpHash: hashOtp(email, otp), expiresAt: new Date(Date.now() + OTP_TTL_MS), attempts: 0, verifiedAt: null } },
    { upsert: true, setDefaultsOnInsert: true }
  );

  try {
    await sendSupplierOTPEmail(email, otp);
  } catch (error) {
    console.error("Supplier OTP email failed:", error.message);
    throw new HttpError(502, "We could not send the verification email. Please try again.");
  }

  res.json({ success: true, message: "Verification code sent to your email" });
});

exports.verifyOtp = handle(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const otp = String(req.body.otp || "").trim();
  if (!EMAIL_RX.test(email) || !/^\d{6}$/.test(otp)) throw new HttpError(400, "Please enter the 6-digit code");

  const record = await OTP.findOne({ email, purpose: OTP_PURPOSE });
  if (!record || record.expiresAt < new Date()) throw new HttpError(400, "The code has expired. Please request a new one.");
  if (record.attempts >= OTP_MAX_ATTEMPTS) throw new HttpError(429, "Too many incorrect attempts. Please request a new code.");

  if (!sameHash(record.otpHash, hashOtp(email, otp))) {
    record.attempts += 1;
    await record.save();
    throw new HttpError(400, "Incorrect code. Please check and try again.");
  }

  record.verifiedAt = new Date();
  record.expiresAt = new Date(Date.now() + VERIFIED_OTP_TTL_MS);
  await record.save();
  res.json({ success: true, message: "Email verified" });
});

exports.signup = handle(async (req, res) => {
  const b = req.body || {};
  const email = normalizeEmail(b.email);
  const firstName = String(b.firstName || "").trim();
  const lastName = String(b.lastName || "").trim();
  const designation = String(b.designation || "").trim();
  const companyName = String(b.companyName || "").trim();
  const phone = String(b.phone || "").replace(/[\s-]/g, "");
  const country = String(b.country || "").trim() || "China";
  const city = String(b.city || "").trim();
  const supplierType = SUPPLIER_TYPES.includes(b.supplierType) ? b.supplierType : "manufacturer";

  if (!firstName || !lastName) throw new HttpError(400, "Please enter your first and last name");
  if (companyName.length < 2) throw new HttpError(400, "Please enter your company name");
  if (!EMAIL_RX.test(email)) throw new HttpError(400, "Please enter a valid email address");
  if (!PHONE_RX.test(phone)) throw new HttpError(400, "Please enter a valid phone number");
  const pwError = validatePassword(b.password);
  if (pwError) throw new HttpError(400, pwError);
  if (b.acceptTerms !== true) throw new HttpError(400, "Please accept the supplier terms to continue");

  const otpRecord = await OTP.findOne({ email, purpose: OTP_PURPOSE });
  if (!otpRecord || !otpRecord.verifiedAt || otpRecord.expiresAt < new Date()) {
    throw new HttpError(400, "Please verify your email address before creating your account");
  }
  if (await SupplierAccount.exists({ email })) {
    throw new HttpError(409, "This email is already registered as a supplier. Please sign in instead.");
  }

  const now = new Date();
  const contact = { name: `${firstName} ${lastName}`, designation, phone, email, isPrimary: true };

  // If the sourcing team already created a record for this company with this exact
  // contact email (now proven by the OTP), attach the account to it instead of
  // creating a duplicate supplier.
  let supplier = await Supplier.findOne({
    isArchived: false,
    "contacts.email": { $regex: `^${escapeRegex(email)}$`, $options: "i" },
    $or: [{ "portal.account": { $exists: false } }, { "portal.account": null }],
  });
  const linkedExisting = !!supplier;

  if (!supplier) {
    supplier = new Supplier({
      companyName,
      supplierType,
      country,
      city,
      contacts: [contact],
      status: "new",
      statusChangedAt: now,
      leadSource: "website",
      leadSourceDetails: "Self-registered through the website supplier portal",
      registrationChannel: "supplier_portal",
      portal: { registeredAt: now },
    });
    await supplier.save();
  }

  let account;
  try {
    account = await SupplierAccount.create({
      supplier: supplier._id,
      firstName,
      lastName,
      designation,
      email,
      phone,
      password: await bcrypt.hash(b.password, 12),
      emailVerified: true,
      lastLoginAt: now,
      loginCount: 1,
    });
  } catch (error) {
    // Roll back the supplier we just created so a failed signup leaves nothing behind
    if (!linkedExisting) await Supplier.deleteOne({ _id: supplier._id }).catch(() => {});
    if (error?.code === 11000) throw new HttpError(409, "This email is already registered as a supplier. Please sign in instead.");
    throw error;
  }

  supplier.portal = { ...toPlain(supplier).portal, account: account._id, registeredAt: supplier.portal?.registeredAt || now };
  await supplier.save();
  await OTP.deleteOne({ _id: otpRecord._id });
  await refreshCompletion(supplier);

  await logAudit(req, {
    supplier: supplier._id,
    action: linkedExisting ? "portal_linked" : "portal_registered",
    entityId: supplier._id,
    summary: linkedExisting
      ? `Supplier portal account created by ${email} and linked to this existing record`
      : `Supplier self-registered on the website: ${supplier.supplierCode} – ${supplier.companyName}`,
    actorName: actorName(account),
  });

  sendSupplierWelcomeEmail(email, {
    name: firstName,
    companyName: supplier.companyName,
    supplierCode: supplier.supplierCode,
    portalUrl: `${frontendUrl()}/supplier/portal`,
  }).catch((e) => console.error("Supplier welcome email failed:", e.message));

  const token = createToken(account);
  setSessionCookie(res, token);
  res.status(201).json({
    success: true,
    message: linkedExisting
      ? "Account created and connected to your existing supplier profile"
      : "Your supplier account has been created",
    token,
    account: sessionSummary(account, supplier),
  });
});

/* ------------------------------------------------------------------ */
/* Sessions                                                            */
/* ------------------------------------------------------------------ */

exports.login = handle(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  const password = String(req.body.password || "");
  if (!EMAIL_RX.test(email) || !password) throw new HttpError(400, "Please enter your email and password");

  const account = await SupplierAccount.findOne({ email }).select("+password");
  const valid = account ? await bcrypt.compare(password, account.password) : false;
  if (!valid) throw new HttpError(401, "Invalid email or password");

  if (!account.isActive) {
    throw new HttpError(403, "Your supplier account has been deactivated. Please contact the IndoChinaBridge sourcing team.");
  }
  const supplier = await Supplier.findById(account.supplier);
  if (!supplier || supplier.isArchived) {
    throw new HttpError(403, "Your supplier profile is no longer active. Please contact the IndoChinaBridge sourcing team.");
  }

  account.lastLoginAt = new Date();
  account.loginCount = (account.loginCount || 0) + 1;
  await account.save();

  const token = createToken(account);
  setSessionCookie(res, token);
  res.json({ success: true, message: "Signed in", token, account: sessionSummary(account, supplier) });
});

exports.logout = (req, res) => {
  res.clearCookie("supplier_token", cookieOptions);
  res.json({ success: true, message: "Signed out" });
};

exports.me = handle(async (req, res) => {
  res.json({ success: true, account: sessionSummary(req.supplierAccount, req.supplier) });
});

exports.forgotPassword = handle(async (req, res) => {
  const email = normalizeEmail(req.body.email);
  if (!EMAIL_RX.test(email)) throw new HttpError(400, "Please enter a valid email address");

  // Same answer whether or not the account exists, so emails cannot be probed
  const generic = { success: true, message: "If a supplier account exists for this email, a reset link has been sent." };
  const account = await SupplierAccount.findOne({ email });
  if (!account || !account.isActive) return res.json(generic);

  const rawToken = crypto.randomBytes(32).toString("hex");
  account.resetPasswordToken = crypto.createHash("sha256").update(rawToken).digest("hex");
  account.resetPasswordExpires = new Date(Date.now() + 30 * 60 * 1000);
  await account.save();

  try {
    await sendSupplierPasswordResetEmail(email, `${frontendUrl()}/supplier/reset-password/${rawToken}`);
  } catch (error) {
    console.error("Supplier reset email failed:", error.message);
    throw new HttpError(502, "We could not send the reset email. Please try again.");
  }
  res.json(generic);
});

exports.resetPassword = handle(async (req, res) => {
  const pwError = validatePassword(req.body.password);
  if (pwError) throw new HttpError(400, pwError);

  const hashed = crypto.createHash("sha256").update(String(req.params.token || "")).digest("hex");
  const account = await SupplierAccount.findOne({
    resetPasswordToken: hashed,
    resetPasswordExpires: { $gt: new Date() },
  }).select("+resetPasswordToken +resetPasswordExpires");
  if (!account) throw new HttpError(400, "This reset link is invalid or has expired. Please request a new one.");

  account.password = await bcrypt.hash(req.body.password, 12);
  account.passwordChangedAt = new Date();
  account.resetPasswordToken = undefined;
  account.resetPasswordExpires = undefined;
  await account.save();

  await logAudit(req, {
    supplier: account.supplier,
    action: "portal_password_reset",
    entityId: account.supplier,
    summary: "Supplier reset their portal password by email link",
    actorName: actorName(account),
  });
  res.json({ success: true, message: "Password updated. You can now sign in with your new password." });
});

/* ------------------------------------------------------------------ */
/* Account settings                                                    */
/* ------------------------------------------------------------------ */

exports.updateAccount = handle(async (req, res) => {
  const account = req.supplierAccount;
  const data = pick(req.body, ["firstName", "lastName", "designation", "phone"]);
  Object.keys(data).forEach((k) => (data[k] = String(data[k] ?? "").trim()));
  if ("firstName" in data && !data.firstName) throw new HttpError(400, "First name is required");
  if ("phone" in data) {
    data.phone = data.phone.replace(/[\s-]/g, "");
    if (data.phone && !PHONE_RX.test(data.phone)) throw new HttpError(400, "Please enter a valid phone number");
  }
  account.set(data);
  await account.save();
  res.json({ success: true, message: "Account details saved", account: sessionSummary(account, req.supplier) });
});

exports.changePassword = handle(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const account = await SupplierAccount.findById(req.supplierAccount._id).select("+password");
  if (!(await bcrypt.compare(String(currentPassword || ""), account.password))) {
    throw new HttpError(400, "Your current password is incorrect");
  }
  const pwError = validatePassword(newPassword);
  if (pwError) throw new HttpError(400, pwError);
  if (currentPassword === newPassword) throw new HttpError(400, "Choose a password different from your current one");

  account.password = await bcrypt.hash(newPassword, 12);
  account.passwordChangedAt = new Date();
  await account.save();

  // Other sessions are signed out by passwordChangedAt; keep this one signed in
  const token = createToken(account);
  setSessionCookie(res, token);
  res.json({ success: true, message: "Password changed", token });
});

/* ------------------------------------------------------------------ */
/* Company profile                                                     */
/* ------------------------------------------------------------------ */

const PORTAL_FIELDS = [
  "companyName", "companyNameChinese", "supplierType", "supplierTypeOther", "country", "province", "city", "address", "latitude", "longitude", "website",
  "contacts", "addresses", "business", "capabilities", "commercial",
];
const GROUPS = ["business", "capabilities", "commercial"];

// Once verified, the identity details the team checked can only be changed by the team
const LOCKED_WHEN_VERIFIED = ["companyName", "companyNameChinese", "supplierType", "supplierTypeOther"];
const LOCKED_BUSINESS_WHEN_VERIFIED = ["unifiedSocialCreditCode", "registrationNumber"];

// Light warehouse add-on state for the portal menu
const warehouseSummary = async (supplier) => {
  const warehouse = require("../services/warehouseService");
  const settings = await warehouse.getSettings();
  const state = warehouse.warehouseState(supplier);
  return { available: warehouse.isAvailable(settings), active: state.active, status: state.status, currentPeriodEnd: state.currentPeriodEnd };
};

exports.getProfile = handle(async (req, res) => {
  const supplier = req.supplier;
  const [completion, products, documents, pendingDocuments] = await Promise.all([
    completionFor(supplier),
    SupplierProduct.countDocuments({ supplier: supplier._id }),
    SupplierDocument.countDocuments({ supplier: supplier._id }),
    SupplierDocument.countDocuments({ supplier: supplier._id, reviewStatus: "pending" }),
  ]);
  res.json({
    success: true,
    data: {
      supplier: supplierView(supplier),
      account: accountView(req.supplierAccount),
      completion,
      counts: { products, documents, pendingDocuments },
      subscription: await subscriptionSummary(supplier),
      warehouse: await warehouseSummary(supplier),
      locked: supplier.status === "verified" ? { fields: LOCKED_WHEN_VERIFIED, business: LOCKED_BUSINESS_WHEN_VERIFIED } : null,
    },
  });
});

exports.updateProfile = handle(async (req, res) => {
  const supplier = req.supplier;
  const current = toPlain(supplier);
  const data = sanitizeSupplierInput(pick(req.body, PORTAL_FIELDS));

  // Each portal section saves only its own fields, so merge grouped objects
  GROUPS.forEach((g) => {
    if (data[g] && typeof data[g] === "object") data[g] = { ...(current[g] || {}), ...data[g] };
  });

  if (supplier.status === "verified") {
    LOCKED_WHEN_VERIFIED.forEach((k) => delete data[k]);
    if (data.business) LOCKED_BUSINESS_WHEN_VERIFIED.forEach((k) => (data.business[k] = current.business?.[k]));
  }

  if ("companyName" in data && !String(data.companyName || "").trim()) throw new HttpError(400, "Company name is required");
  if ("companyNameChinese" in data && !String(data.companyNameChinese || "").trim()) throw new HttpError(400, "Please enter your company name in Chinese");
  // Only checked when sent, so sections that save other business fields are not blocked
  const sentBusiness = req.body?.business && typeof req.body.business === "object" ? req.body.business : {};
  if (supplier.status !== "verified") {
    if ("unifiedSocialCreditCode" in sentBusiness && !String(data.business?.unifiedSocialCreditCode || "").trim()) throw new HttpError(400, "Please enter your Unified Social Credit Code");
    if ("unifiedSocialCreditCode" in sentBusiness && String(data.business.unifiedSocialCreditCode).trim().length !== 18) throw new HttpError(400, "Unified Social Credit Code must be 18 characters");
    if ("registrationNumber" in sentBusiness && !String(data.business?.registrationNumber || "").trim()) throw new HttpError(400, "Please enter your company registration number");
  }
  // Suppliers quote in Chinese yuan only
  if (data.commercial) data.commercial.currency = "CNY";
  if (data.business && data.business.facilityType === "other" && !String(data.business.facilityTypeOther || "").trim()) {
    throw new HttpError(400, "Please describe your facility type");
  }
  if (Array.isArray(data.addresses) && data.addresses.some((a) => a && a.type === "other" && (String(a.address || "").trim() || String(a.city || "").trim()) && !String(a.typeOther || "").trim())) {
    throw new HttpError(400, "Please specify the type for each location marked Other");
  }
  if ((data.supplierType ?? supplier.supplierType) === "other" && "supplierType" in data && !String(data.supplierTypeOther || "").trim()) {
    throw new HttpError(400, "Please describe your business type");
  }
  if (Array.isArray(data.contacts) && data.contacts.length === 0) throw new HttpError(400, "Add at least one contact person");
  if (Array.isArray(data.contacts)) {
    const badEmail = data.contacts.find((c) => c.email && !EMAIL_RX.test(String(c.email).trim()));
    if (badEmail) throw new HttpError(400, `Please check the email address for ${badEmail.name}`);
  }
  if (data.website && !/^(https?:\/\/)?[\w-]+(\.[\w-]+)+([/?#].*)?$/i.test(String(data.website).trim())) {
    throw new HttpError(400, "Please enter a valid website address");
  }

  const uscc = data.business?.unifiedSocialCreditCode;
  if (uscc && uscc !== current.business?.unifiedSocialCreditCode) {
    const dup = await Supplier.exists({ _id: { $ne: supplier._id }, "business.unifiedSocialCreditCode": uscc });
    if (dup) throw new HttpError(409, "This Unified Social Credit Code is already registered with another supplier. Please contact our team.");
  }

  supplier.set(data);
  await supplier.save();
  if (Array.isArray(data.contacts)) removeUnusedCards(current.contacts, supplier.contacts);
  const completion = await refreshCompletion(supplier);

  const changes = diffChanges(current, toPlain(supplier), Object.keys(data));
  if (changes.length) {
    await logAudit(req, {
      supplier: supplier._id,
      action: "updated",
      entityId: supplier._id,
      summary: `Supplier updated their profile on the website (${changes.length} field${changes.length > 1 ? "s" : ""})`,
      changes,
      actorName: actorName(req.supplierAccount),
    });
  }

  res.json({ success: true, message: "Profile saved", data: { supplier: supplierView(supplier), completion } });
});

exports.uploadContactCard = uploadCardHandler((req) => req.supplier.supplierCode);

exports.submitForReview = handle(async (req, res) => {
  const supplier = req.supplier;
  if (supplier.status === "under_review") throw new HttpError(400, "Your profile is already being reviewed by our team");
  if (supplier.status === "verified") throw new HttpError(400, "Your company is already verified");
  if (supplier.status === "inactive") {
    throw new HttpError(403, "Your supplier profile is inactive. Please contact the IndoChinaBridge sourcing team.");
  }

  const completion = await completionFor(supplier);
  if (!completion.readyForReview) {
    const missing = completion.sections.filter((s) => s.required && !s.complete).map((s) => s.label);
    throw new HttpError(400, `Please complete these sections first: ${missing.join(", ")}`);
  }

  const from = supplier.status;
  const now = new Date();
  supplier.status = "under_review";
  supplier.statusChangedAt = now;
  supplier.statusChangedBy = undefined;
  supplier.statusReason = from === "rejected" ? "Resubmitted by the supplier after updating their profile" : "Submitted for review by the supplier";
  supplier.portal.submittedForReviewAt = now;
  await supplier.save();

  await logAudit(req, {
    supplier: supplier._id,
    action: "submitted_for_review",
    entityId: supplier._id,
    summary: from === "rejected" ? "Supplier resubmitted their profile for review" : "Supplier submitted their profile for verification",
    changes: [{ field: "status", from, to: "under_review" }],
    actorName: actorName(req.supplierAccount),
  });

  res.json({ success: true, message: "Submitted for review. Our sourcing team will be in touch.", data: { supplier: supplierView(supplier), completion } });
});

/* ------------------------------------------------------------------ */
/* Product catalogue                                                   */
/* ------------------------------------------------------------------ */

// Field rules (incl. the required fields) are shared with the admin panel: utils/supplierProductFields.js
const productInput = (body) => sanitizeSupplierProduct(body, SUPPLIER_EDITABLE_FIELDS);

// Products the team added stay visible to the supplier but read-only, without internal notes
// Changes to these fields send a verified product back for review
const changedForReview = (before, after) =>
  REVIEW_FIELDS.some((k) => JSON.stringify(before[k] ?? null) !== JSON.stringify(after[k] ?? null));

// Puts a supplier product back in the verification queue
const resubmitForReview = (doc) => {
  doc.verification = { ...(toPlain(doc).verification || {}), status: "pending", submittedAt: new Date() };
};

// Website listing for a verified product (only active listings are public)
const listingView = (product) =>
  product && typeof product === "object" && product.slug
    ? { slug: product.slug, productName: product.productName, live: product.status === "active" }
    : null;

const productView = (p, sub) => {
  const o = toPlain(p);
  o.listing = o.verification?.status === "verified" ? listingView(o.product) : null;
  o.verification = o.source === "supplier_portal"
    ? { status: o.verification?.status || "pending", notes: o.verification?.status === "rejected" ? o.verification?.notes || "" : "", reviewedAt: o.verification?.reviewedAt || null }
    : null;
  o.images = (o.images || []).map((i) => ({ _id: i._id, url: i.url }));
  // Featured only counts while the plan includes featured placement
  o.isFeatured = !!o.isFeatured && (!sub || !!sub.features.featuredPlacement);
  const own = o.source === "supplier_portal";
  delete o.isPreferred;
  delete o.createdBy;
  delete o.updatedBy;
  delete o.product;
  if (!own) delete o.notes;
  o.editable = own;
  return o;
};

const loadOwnProduct = async (req) => {
  if (!mongoose.isValidObjectId(req.params.productId)) throw new HttpError(404, "Product not found");
  const doc = await SupplierProduct.findOne({ _id: req.params.productId, supplier: req.supplier._id });
  if (!doc) throw new HttpError(404, "Product not found");
  if (doc.source !== "supplier_portal") throw new HttpError(403, "This product was added by our sourcing team. Contact us to change it.");
  return doc;
};

// Keep the supplier's category list in step with the products they list,
// so the admin directory's category filter finds them.
const syncCategory = async (supplier, category) => {
  const c = String(category || "").trim();
  if (!c) return;
  const existing = (supplier.capabilities?.categories || []).map((x) => x.toLowerCase());
  if (!existing.includes(c.toLowerCase())) {
    await Supplier.updateOne({ _id: supplier._id }, { $push: { "capabilities.categories": c } });
    supplier.capabilities.categories.push(c);
  }
};

// Products the supplier listed themselves; the team's own records don't use up plan slots
const ownProductCount = (supplierId) => SupplierProduct.countDocuments({ supplier: supplierId, source: "supplier_portal" });

// listed: products saved in the portal (any number, up to MAX_PRODUCTS)
// published / limit: products live on the website and how many the plan allows
const productUsage = async (supplier, sub = resolveSubscription(supplier)) => {
  const [listed, published, featured] = await Promise.all([
    ownProductCount(supplier._id),
    countPublished(supplier._id),
    SupplierProduct.countDocuments({ supplier: supplier._id, source: "supplier_portal", isFeatured: true }),
  ]);
  return {
    listed,
    published,
    maxProducts: MAX_PRODUCTS,
    limit: Math.min(sub.publishLimit, MAX_PRODUCTS),
    planLimit: Math.min(sub.limits.products, MAX_PRODUCTS),
    setupDue: sub.setup.due,
    featured: sub.features.featuredPlacement ? featured : 0,
    featuredLimit: sub.limits.featuredProducts,
    imagesPerProduct: sub.limits.imagesPerProduct,
  };
};

// Plan checks shared by create and update
const checkProductEntitlements = async (req, data, existing) => {
  const sub = resolveSubscription(req.supplier);
  // Specifications are open to every plan
  if (data.isFeatured && !existing?.isFeatured) {
    requireFeature(req.supplier, "featuredPlacement");
    const featured = await SupplierProduct.countDocuments({ supplier: req.supplier._id, source: "supplier_portal", isFeatured: true });
    if (featured >= sub.limits.featuredProducts) {
      throw new HttpError(400, `Your ${sub.planName} allows ${sub.limits.featuredProducts} featured product${sub.limits.featuredProducts === 1 ? "" : "s"}. Remove the featured mark from another product first.`);
    }
  }
  return sub;
};

// Published catalogue products reuse the supplier's image URLs; keep those files
const destroyImageUnlessPublished = async (img) => {
  if (!img?.publicId) return;
  if (await Product.exists({ images: img.url })) return;
  cloudinary.uploader.destroy(img.publicId).catch(() => {});
};

// Website catalogue categories, so suppliers file products where buyers will look for them
exports.catalogueCategories = handle(async (req, res) => {
  res.json({ success: true, data: await catalogueTaxonomy({ activeOnly: true }) });
});

exports.listProducts = handle(async (req, res) => {
  const sub = resolveSubscription(req.supplier);
  const items = await SupplierProduct.find({ supplier: req.supplier._id })
    .populate("product", "slug productName status")
    .sort({ isFeatured: -1, createdAt: -1 });
  res.json({ success: true, data: items.map((p) => productView(p, sub)), usage: await productUsage(req.supplier, sub) });
});

exports.createProduct = handle(async (req, res) => {
  const sub = resolveSubscription(req.supplier);
  // Suppliers can save any number of products; the plan limits how many are published
  const count = await ownProductCount(req.supplier._id);
  if (count >= MAX_PRODUCTS) {
    throw new HttpError(403, `You can save up to ${MAX_PRODUCTS} products. Remove products you no longer supply to add new ones.`);
  }

  const data = productInput(req.body);
  assertRequired(data);
  if (!data.countryOfOrigin) data.countryOfOrigin = req.supplier.country || "";
  await checkProductEntitlements(req, data, null);
  const doc = await SupplierProduct.create({
    ...data,
    supplier: req.supplier._id,
    source: "supplier_portal",
    verification: { status: "pending", submittedAt: new Date() },
  });
  await syncCategory(req.supplier, doc.category);
  await refreshCompletion(req.supplier);

  await logAudit(req, {
    supplier: req.supplier._id,
    action: "product_created",
    entityType: "product",
    entityId: doc._id,
    summary: `Supplier added product on the website: ${doc.productName}`,
    actorName: actorName(req.supplierAccount),
  });
  const published = await countPublished(req.supplier._id);
  const limit = Math.min(sub.publishLimit, MAX_PRODUCTS);
  const message = !sub.setup.live
    ? `Product saved. Pay the one-time platform setup fee (${sub.currency} ${sub.setup.due.toLocaleString("en-US")}) so your products can go live on the website.`
    : published >= limit
    ? `Product saved. Your ${sub.planName} publishes ${limit} product${limit === 1 ? "" : "s"} on the website. Upgrade to publish this one too.`
    : "Product added. Our team will review it before it appears on the website.";
  res.status(201).json({ success: true, message, data: productView(doc, sub) });
});

exports.updateProduct = handle(async (req, res) => {
  const doc = await loadOwnProduct(req);
  const data = productInput(req.body);
  // A form without the (plan-locked) Chinese specifications keeps the ones already saved
  if (data.translationZh && !Array.isArray(req.body.translationZh?.specs)) {
    data.translationZh.specs = toPlain(doc).translationZh?.specs || [];
  }
  const sub = await checkProductEntitlements(req, data, doc);
  const before = toPlain(doc);
  doc.set(data);
  assertRequired(toPlain(doc));
  // Rejected products go back to review on any edit; verified ones when key details change
  const status = doc.verification?.status;
  const resubmitted =
    (status === "rejected" && Object.keys(data).some((k) => k !== "isFeatured")) ||
    (status === "verified" && changedForReview(before, toPlain(doc)));
  if (resubmitted) resubmitForReview(doc);
  await doc.save();
  await doc.populate("product", "slug productName status");
  await syncCategory(req.supplier, doc.category);

  const changes = diffChanges(before, toPlain(doc), Object.keys(data));
  if (changes.length) {
    await logAudit(req, {
      supplier: req.supplier._id,
      action: "product_updated",
      entityType: "product",
      entityId: doc._id,
      summary: `Supplier updated product on the website: ${doc.productName}`,
      changes,
      actorName: actorName(req.supplierAccount),
    });
  }
  res.json({
    success: true,
    message: resubmitted ? "Product updated and sent to our team for review" : "Product updated",
    data: productView(doc, sub),
  });
});

exports.deleteProduct = handle(async (req, res) => {
  const doc = await loadOwnProduct(req);
  await doc.deleteOne();
  for (const img of doc.images || []) await destroyImageUnlessPublished(img);
  // Keep its certificates under Documents, no longer linked to the removed product
  await SupplierDocument.updateMany({ supplier: req.supplier._id, product: doc._id }, { $set: { product: null } });
  await refreshCompletion(req.supplier);
  await logAudit(req, {
    supplier: req.supplier._id,
    action: "product_deleted",
    entityType: "product",
    entityId: doc._id,
    summary: `Supplier removed product on the website: ${doc.productName}`,
    actorName: actorName(req.supplierAccount),
  });
  res.json({ success: true, message: "Product removed" });
});

/* ------------------------------------------------------------------ */
/* Documents                                                           */
/* ------------------------------------------------------------------ */

const DOC_FIELDS = ["documentType", "documentTypeOther", "title", "documentNumber", "issuingAuthority", "issueDate", "expiryDate", "notes", "product"];

const documentView = (d) => {
  const o = toPlain(d);
  return {
    _id: o._id,
    documentType: o.documentType,
    documentTypeOther: o.documentTypeOther || "",
    product: o.product ? String(o.product) : null,
    title: o.title,
    documentNumber: o.documentNumber,
    issuingAuthority: o.issuingAuthority,
    issueDate: o.issueDate,
    expiryDate: o.expiryDate,
    notes: o.source === "supplier_portal" ? o.notes : "",
    reviewStatus: o.reviewStatus,
    reviewedAt: o.reviewedAt,
    file: { originalName: o.file?.originalName, mimeType: o.file?.mimeType, size: o.file?.size },
    source: o.source,
    // Suppliers may withdraw their own uploads until the team has reviewed them
    deletable: o.source === "supplier_portal" && o.reviewStatus === "pending",
    createdAt: o.createdAt,
  };
};

const loadDocument = async (req) => {
  if (!mongoose.isValidObjectId(req.params.documentId)) throw new HttpError(404, "Document not found");
  const doc = await SupplierDocument.findOne({ _id: req.params.documentId, supplier: req.supplier._id });
  if (!doc) throw new HttpError(404, "Document not found");
  return doc;
};

exports.listDocuments = handle(async (req, res) => {
  const filter = { supplier: req.supplier._id };
  // ?product=<id> lists the certificates of one product
  if (req.query.product && mongoose.isValidObjectId(req.query.product)) filter.product = req.query.product;
  const docs = await SupplierDocument.find(filter).sort({ createdAt: -1 });
  res.json({ success: true, data: docs.map(documentView) });
});

exports.uploadDocument = handle(async (req, res) => {
  if (!req.file) throw new HttpError(400, "Please choose a file to upload");
  const count = await SupplierDocument.countDocuments({ supplier: req.supplier._id });
  if (count >= MAX_DOCUMENTS) throw new HttpError(400, `You can upload up to ${MAX_DOCUMENTS} documents. Contact us if you need to share more.`);

  const data = pick(req.body, DOC_FIELDS);
  ["issueDate", "expiryDate"].forEach((k) => {
    if (k in data && !data[k]) data[k] = null;
  });
  // Brochures and catalogues are promotional media, included from the Professional plan
  if (data.documentType === "catalogue") {
    const sub = requireFeature(req.supplier, "promotionalMedia");
    const brochures = await SupplierDocument.countDocuments({ supplier: req.supplier._id, source: "supplier_portal", documentType: "catalogue" });
    if (brochures >= sub.limits.brochures) {
      throw new HttpError(400, `Your ${sub.planName} includes ${sub.limits.brochures} brochure${sub.limits.brochures === 1 ? "" : "s"}. Remove one or upgrade to add more.`);
    }
  }
  if (data.documentType === "other" && !String(data.documentTypeOther || "").trim()) throw new HttpError(400, "Please describe the document type");
  if (!data.title) data.title = path.parse(req.file.originalname).name;
  // A certificate can only be attached to one of the supplier's own products
  if (data.product) {
    if (!mongoose.isValidObjectId(data.product) || !(await SupplierProduct.exists({ _id: data.product, supplier: req.supplier._id }))) {
      throw new HttpError(400, "Product not found");
    }
  } else {
    data.product = null;
  }

  let uploaded;
  try {
    uploaded = await uploadPrivate(req.file, req.supplier.supplierCode);
  } catch (error) {
    console.error("Supplier portal upload failed:", error.message);
    throw new HttpError(502, "File storage is unavailable. Please try again.");
  }

  let doc;
  try {
    doc = await SupplierDocument.create({
      ...data,
      supplier: req.supplier._id,
      source: "supplier_portal",
      reviewStatus: "pending",
      file: {
        publicId: uploaded.result.public_id,
        resourceType: uploaded.resourceType,
        format: uploaded.result.format || uploaded.ext,
        originalName: req.file.originalname,
        mimeType: req.file.mimetype,
        size: req.file.size,
      },
    });
  } catch (error) {
    cloudinary.uploader
      .destroy(uploaded.result.public_id, { type: "private", resource_type: uploaded.resourceType })
      .catch(() => {});
    throw error;
  }

  await refreshCompletion(req.supplier);
  await logAudit(req, {
    supplier: req.supplier._id,
    action: "document_uploaded",
    entityType: "document",
    entityId: doc._id,
    summary: `Supplier uploaded document on the website: ${doc.title}`,
    actorName: actorName(req.supplierAccount),
  });
  res.status(201).json({ success: true, message: "Document uploaded. Our team will review it.", data: documentView(doc) });
});

exports.getDocumentLink = handle(async (req, res) => {
  const doc = await loadDocument(req);
  const download = req.query.download === "true";
  const expiresAt = Math.floor(Date.now() / 1000) + 5 * 60;
  const isRaw = doc.file.resourceType === "raw";
  const url = cloudinary.utils.private_download_url(doc.file.publicId, isRaw ? "" : doc.file.format, {
    resource_type: doc.file.resourceType || "image",
    type: "private",
    expires_at: expiresAt,
    attachment: download,
  });
  res.json({ success: true, data: { url, expiresAt: new Date(expiresAt * 1000) } });
});

exports.deleteDocument = handle(async (req, res) => {
  const doc = await loadDocument(req);
  if (doc.source !== "supplier_portal" || doc.reviewStatus !== "pending") {
    throw new HttpError(403, "Reviewed documents can't be removed. Contact our team if this document needs replacing.");
  }
  try {
    await cloudinary.uploader.destroy(doc.file.publicId, { type: "private", resource_type: doc.file.resourceType || "image" });
  } catch (error) {
    console.error("Cloudinary destroy failed:", error.message);
  }
  await doc.deleteOne();
  await refreshCompletion(req.supplier);
  await logAudit(req, {
    supplier: req.supplier._id,
    action: "document_deleted",
    entityType: "document",
    entityId: doc._id,
    summary: `Supplier withdrew document on the website: ${doc.title}`,
    actorName: actorName(req.supplierAccount),
  });
  res.json({ success: true, message: "Document removed" });
});

// Shared with the subscription, branding and analytics controller
exports.helpers = {
  actorName,
  productView,
  productUsage,
  loadOwnProduct,
  refreshCompletion,
  subscriptionSummary,
  brandingView,
  requireFeature,
  ownProductCount,
  syncCategory,
  resubmitForReview,
  destroyImageUnlessPublished,
  productInput,
  checkProductEntitlements,
  MAX_PRODUCTS,
};
