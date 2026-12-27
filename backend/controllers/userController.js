const mongoose = require('mongoose');
const User = require('../models/User');
const Order = require('../models/Order');
const FollowUp = require('../models/FollowUp');
const Quotation = require('../models/Quotation');
const SampleRequest = require('../models/SampleRequest');

const SAFE = '-password -resetPasswordToken -resetPasswordExpires';

// Order figures for many customers in one query: all orders, delivered, open, spend and last order
const orderStatsFor = async (ids) => {
  const rows = await Order.aggregate([
    { $match: { userId: { $in: ids } } },
    { $group: {
      _id: '$userId',
      totalOrders: { $sum: 1 },
      deliveredOrders: { $sum: { $cond: [{ $eq: ['$status', 'Delivered'] }, 1, 0] } },
      totalSpent: { $sum: { $cond: [{ $eq: ['$status', 'Delivered'] }, '$totalAmount', 0] } },
      orderValue: { $sum: '$totalAmount' },
      lastOrderAt: { $max: '$createdAt' }
    } }
  ]);
  const map = new Map(rows.map((r) => [String(r._id), r]));
  return (id) => {
    const r = map.get(String(id)) || {};
    const totalOrders = r.totalOrders || 0;
    const deliveredOrders = r.deliveredOrders || 0;
    return { totalOrders, deliveredOrders, activeOrders: totalOrders - deliveredOrders, totalSpent: r.totalSpent || 0, orderValue: r.orderValue || 0, lastOrderAt: r.lastOrderAt || null };
  };
};

// Get all users (admin only)
const getAllUsers = async (req, res) => {
  try {
    const search = req.query.search ? String(req.query.search).replace(/[.*+?^${}()|[\]\\]/g, '\\$&') : '';
    const query = {}; // All users in User model are customers now

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } },
        { phone: { $regex: search, $options: 'i' } },
        { city: { $regex: search, $options: 'i' } },
        { gstNumber: { $regex: search, $options: 'i' } }
      ];
    }

    const users = await User.find(query)
      .select(SAFE)
      .populate('assignedTo', 'firstName lastName email')
      .populate('leadId', 'leadNumber status customerName')
      .sort({ createdAt: -1 })
      .lean();

    const statsOf = await orderStatsFor(users.map((u) => u._id));
    const usersWithTotals = users.map((u) => ({ ...u, ...statsOf(u._id) }));

    return res.status(200).json({
      success: true,
      users: usersWithTotals
    });
  } catch (error) {
    console.error('getAllUsers:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch users'
    });
  }
};

// Get user by ID
const getUserById = async (req, res) => {
  try {
    const { id } = req.params;

    const user = await User.findById(id)
      .select('-password -resetPasswordToken -resetPasswordExpires');

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    return res.status(200).json({
      success: true,
      user
    });
  } catch (error) {
    console.error('getUserById:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch user'
    });
  }
};

// Delete user
const deleteUser = async (req, res) => {
  try {
    const { id } = req.params;

    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ success: false, message: 'User not found' });
    const orderCount = await Order.countDocuments({ userId: id });
    if (orderCount > 0) {
      return res.status(409).json({
        success: false,
        orderCount,
        message: `This customer has ${orderCount} order${orderCount === 1 ? '' : 's'} and can't be deleted. Mark them Inactive instead.`
      });
    }
    const user = await User.findByIdAndDelete(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'User deleted successfully'
    });
  } catch (error) {
    console.error('deleteUser:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to delete user'
    });
  }
};

// Update user
const updateUser = async (req, res) => {
  try {
    const { id } = req.params;
    const {
      firstName, lastName, middleName, email, emailVerified, approvalStatus,
      companyName, phone, whatsapp, alternateMobile,
      address, city, state, country, pincode,
      gstNumber, panNumber, source, customerStatus, notes, assignedTo, lastContactDate
    } = req.body;

    const user = await User.findById(id);

    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    if (approvalStatus !== undefined && !['pending', 'approved', 'rejected'].includes(approvalStatus)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid approval status'
      });
    }

    // Update fields
    if (firstName !== undefined) user.firstName = firstName;
    if (lastName !== undefined) user.lastName = lastName;
    if (middleName !== undefined) user.middleName = middleName;
    if (email !== undefined) user.email = email;
    if (emailVerified !== undefined) user.emailVerified = emailVerified;
    if (companyName !== undefined) user.companyName = companyName;
    if (phone !== undefined) user.phone = phone;
    if (whatsapp !== undefined) user.whatsapp = whatsapp;
    if (alternateMobile !== undefined) user.alternateMobile = alternateMobile;
    if (address !== undefined) user.address = address;
    if (city !== undefined) user.city = city;
    if (state !== undefined) user.state = state;
    if (country !== undefined) user.country = country;
    if (pincode !== undefined) user.pincode = pincode;
    if (gstNumber !== undefined) user.gstNumber = gstNumber;
    if (panNumber !== undefined) user.panNumber = panNumber;
    if (source !== undefined) user.source = source;
    if (customerStatus !== undefined) user.customerStatus = customerStatus;
    if (notes !== undefined) user.notes = notes;
    if (assignedTo !== undefined) {
      if (assignedTo && !mongoose.isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Invalid account manager' });
      user.assignedTo = assignedTo || null;
    }
    if (lastContactDate !== undefined) user.lastContactDate = lastContactDate || null;
    if (approvalStatus !== undefined) {
      user.approvalStatus = approvalStatus;
      user.approvedAt = approvalStatus === 'approved' ? new Date() : null;
    }

    await user.save();

    await user.populate([{ path: 'assignedTo', select: 'firstName lastName email' }, { path: 'leadId', select: 'leadNumber status customerName' }]);
    const statsOf = await orderStatsFor([user._id]);
    const updatedUser = { ...user.toObject(), ...statsOf(user._id) };
    delete updatedUser.password; delete updatedUser.resetPasswordToken; delete updatedUser.resetPasswordExpires;

    return res.status(200).json({
      success: true,
      user: updatedUser,
      message: 'User updated successfully'
    });
  } catch (error) {
    console.error('updateUser:', error);
    if (error.code === 11000) return res.status(400).json({ success: false, message: 'Another customer already uses this email' });
    if (error.name === 'ValidationError') return res.status(400).json({ success: false, message: Object.values(error.errors)[0]?.message || 'Invalid details' });
    return res.status(500).json({
      success: false,
      message: 'Unable to update user'
    });
  }
};

// Everything about one customer for the details panel
const getUserOverview = async (req, res) => {
  try {
    const { id } = req.params;
    if (!mongoose.isValidObjectId(id)) return res.status(404).json({ success: false, message: 'Customer not found' });
    const user = await User.findById(id).select(SAFE)
      .populate('assignedTo', 'firstName lastName email')
      .populate('leadId', 'leadNumber status customerName').lean();
    if (!user) return res.status(404).json({ success: false, message: 'Customer not found' });

    const [orders, followUps, quotations, samples, statsOf] = await Promise.all([
      Order.find({ userId: id }).select('orderNumber status totalAmount totalQuantity items.productName createdAt').sort({ createdAt: -1 }).limit(50).lean(),
      FollowUp.find({ customerId: id }).populate('assignedTo', 'firstName lastName').sort({ scheduledDate: -1 }).limit(30).lean(),
      Quotation.find({ userId: id }).select('productName quantity status quotedPrice quotedCurrency createdAt').sort({ createdAt: -1 }).limit(30).lean(),
      SampleRequest.find({ userId: id }).select('requestNumber productName sampleQuantity status createdAt').sort({ createdAt: -1 }).limit(30).lean(),
      orderStatsFor([user._id])
    ]);

    return res.status(200).json({ success: true, user: { ...user, ...statsOf(user._id) }, orders, followUps, quotations, samples });
  } catch (error) {
    console.error('getUserOverview:', error);
    return res.status(500).json({ success: false, message: 'Unable to load customer' });
  }
};

module.exports = {
  getUserOverview,
  getAllUsers,
  getUserById,
  deleteUser,
  updateUser
};
