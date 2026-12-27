// Customer self-service: what the signed-in buyer sees and edits on their dashboard
const bcrypt = require('bcryptjs');
const User = require('../models/User');
const Quotation = require('../models/Quotation');
const SampleRequest = require('../models/SampleRequest');
const SourcingRequest = require('../models/SourcingRequest');
const Issue = require('../models/Issue');
const Review = require('../models/Review');

const SAFE = '-password -resetPasswordToken -resetPasswordExpires';
const escapeRx = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
// Requests from before accounts were linked only carry the email, so match on either
const mine = (user) => ({ $or: [{ userId: user._id }, { email: new RegExp(`^${escapeRx(user.email)}$`, 'i') }] });

// GET /api/user/auth/activity — the customer's requests, tickets and reviews
const getMyActivity = async (req, res) => {
  try {
    const u = req.user;
    const [quotations, samples, services, issues, reviews] = await Promise.all([
      Quotation.find(mine(u)).select('productName productSlug quantity message status quotedPrice quotedCurrency createdAt updatedAt').sort({ createdAt: -1 }).limit(100).lean(),
      SampleRequest.find({ userId: u._id }).select('requestNumber productName productImage sampleQuantity status shipment.courier shipment.trackingNumber shipment.trackingUrl createdAt updatedAt').sort({ createdAt: -1 }).limit(100).lean(),
      SourcingRequest.find(mine(u)).select('selectedServices productCategory quantity destinationCountry status createdAt updatedAt').sort({ createdAt: -1 }).limit(100).lean(),
      Issue.find({ userId: u._id }).select('ticketNumber orderNumber type description resolution status resolvedAt createdAt updatedAt').sort({ createdAt: -1 }).limit(100).lean(),
      Review.find({ userId: u._id }).select('orderId orderNumber rating title comment status adminResponse createdAt').sort({ createdAt: -1 }).limit(100).lean()
    ]);
    return res.status(200).json({ success: true, quotations, samples, services, issues, reviews });
  } catch (error) {
    console.error('getMyActivity:', error);
    return res.status(500).json({ success: false, message: 'Unable to load your activity' });
  }
};

const PROFILE_FIELDS = ['firstName', 'middleName', 'lastName', 'companyName', 'phone', 'whatsapp', 'alternateMobile', 'address', 'city', 'state', 'country', 'pincode', 'gstNumber', 'panNumber'];
const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/;
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/;

// PUT /api/user/auth/profile — the customer edits their own details (email stays fixed)
const updateMyProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const b = req.body || {};
    for (const k of PROFILE_FIELDS) {
      if (b[k] === undefined) continue;
      user[k] = typeof b[k] === 'string' ? b[k].trim().slice(0, k === 'address' ? 500 : 120) : '';
    }
    if (!user.firstName || !user.lastName) return res.status(400).json({ success: false, message: 'First and last name are required' });
    if (user.gstNumber) { user.gstNumber = user.gstNumber.toUpperCase(); if (!GST_RE.test(user.gstNumber)) return res.status(400).json({ success: false, message: 'GST number should be 15 characters, e.g. 07ABCDE1234F1Z5' }); }
    if (user.panNumber) { user.panNumber = user.panNumber.toUpperCase(); if (!PAN_RE.test(user.panNumber)) return res.status(400).json({ success: false, message: 'PAN should be 10 characters, e.g. ABCDE1234F' }); }
    await user.save();
    const fresh = await User.findById(user._id).select(SAFE);
    return res.status(200).json({ success: true, user: fresh, message: 'Profile updated' });
  } catch (error) {
    console.error('updateMyProfile:', error);
    if (error.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(error.errors)[0]?.message || 'Invalid details' });
    return res.status(500).json({ success: false, message: 'Unable to update profile' });
  }
};

// PUT /api/user/auth/password — change password (or set one for Google/Facebook accounts)
const changeMyPassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body || {};
    if (!newPassword || String(newPassword).length < 8) return res.status(400).json({ success: false, message: 'New password must be at least 8 characters' });
    if (!/[A-Za-z]/.test(newPassword) || !/\d/.test(newPassword)) return res.status(400).json({ success: false, message: 'Use at least one letter and one number' });
    const user = await User.findById(req.user._id).select('+password');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    if (user.password) {
      if (!currentPassword || !(await bcrypt.compare(String(currentPassword), user.password))) {
        return res.status(400).json({ success: false, message: 'Current password is incorrect' });
      }
      if (await bcrypt.compare(String(newPassword), user.password)) return res.status(400).json({ success: false, message: 'New password must be different from the current one' });
    }
    user.password = await bcrypt.hash(String(newPassword), 10);
    await user.save();
    return res.status(200).json({ success: true, message: 'Password updated' });
  } catch (error) {
    console.error('changeMyPassword:', error);
    return res.status(500).json({ success: false, message: 'Unable to change password' });
  }
};

module.exports = { getMyActivity, updateMyProfile, changeMyPassword };
