const { makeConvertHandler } = require('../utils/inquiryLead');
const mongoose = require('mongoose');
const Quotation = require('../models/Quotation');
const Product = require('../models/Product');

// Submit quotation request
const submitQuotation = async (req, res) => {
  try {
    const {
      firstName,
      middleName,
      lastName,
      email,
      phone,
      companyName,
      productId,
      productName,
      productSlug,
      quantity,
      message,
    } = req.body;

    // Validate required fields
    if (!firstName || !lastName || !email || !phone || !productId || !productName || !productSlug || !quantity || !message) {
      return res.status(400).json({
        success: false,
        message: 'Please fill in all required fields'
      });
    }

    // Verify product exists
    const product = await Product.findById(productId);
    if (!product) {
      return res.status(404).json({
        success: false,
        message: 'Product not found'
      });
    }

    // Create quotation
    const quotation = await Quotation.create({
      userId: req.user?._id || null,
      firstName,
      middleName: middleName || '',
      lastName,
      email,
      phone,
      companyName: companyName || '',
      productId,
      productName,
      productSlug,
      quantity,
      message,
    });

    return res.status(201).json({
      success: true,
      message: 'Quotation request submitted successfully',
      quotation
    });
  } catch (error) {
    console.error('submitQuotation:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to submit quotation request'
    });
  }
};

// Get all quotations (admin only)
const getQuotations = async (req, res) => {
  try {
    const { search, status } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { productName: { $regex: search, $options: 'i' } },
        { companyName: { $regex: search, $options: 'i' } }
      ];
    }

    if (status) {
      query.status = status;
    }

    const quotations = await Quotation.find(query)
      .populate('userId', 'firstName lastName email')
      .populate('productId', 'productName slug images')
      .populate('assignedTo', 'firstName lastName email')
      .populate('lead', 'leadNumber customerName status')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      quotations
    });
  } catch (error) {
    console.error('getQuotations:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch quotations'
    });
  }
};

// Get quotation by ID (admin only)
const getQuotationById = async (req, res) => {
  try {
    const { id } = req.params;

    const quotation = await Quotation.findById(id)
      .populate('userId', 'firstName lastName email')
      .populate('productId', 'productName slug');

    if (!quotation) {
      return res.status(404).json({
        success: false,
        message: 'Quotation not found'
      });
    }

    return res.status(200).json({
      success: true,
      quotation
    });
  } catch (error) {
    console.error('getQuotationById:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch quotation'
    });
  }
};

// Update a product request: status, notes, quote, owner (admin only)
const QUOTATION_STATUSES = ['pending', 'in_progress', 'quoted', 'completed', 'rejected'];
const updateQuotationStatus = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Product request not found' });
    const quotation = await Quotation.findById(req.params.id);
    if (!quotation) return res.status(404).json({ success: false, message: 'Product request not found' });
    const { status, adminNotes, quotedPrice, quotedCurrency, assignedTo } = req.body;
    if (status !== undefined) {
      if (!QUOTATION_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid status' });
      quotation.status = status;
    }
    if (adminNotes !== undefined) quotation.adminNotes = String(adminNotes);
    if (quotedPrice !== undefined) {
      const n = quotedPrice === '' || quotedPrice === null ? null : Number(quotedPrice);
      if (n !== null && (!Number.isFinite(n) || n < 0)) return res.status(400).json({ success: false, message: 'Quoted price must be a positive number' });
      quotation.quotedPrice = n;
    }
    if (quotedCurrency !== undefined) quotation.quotedCurrency = quotedCurrency;
    if (assignedTo !== undefined) {
      if (assignedTo && !mongoose.isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Invalid team member' });
      quotation.assignedTo = assignedTo || null;
    }
    if (quotation.status === 'quoted' && quotation.quotedPrice == null) return res.status(400).json({ success: false, message: 'Enter the quoted price before marking it as quoted' });
    await quotation.save({ validateModifiedOnly: true });
    await quotation.populate([{ path: 'assignedTo', select: 'firstName lastName email' }, { path: 'lead', select: 'leadNumber customerName status' }]);
    return res.status(200).json({ success: true, quotation });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const deleteQuotation = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Product request not found' });
    const r = await Quotation.findByIdAndDelete(req.params.id);
    if (!r) return res.status(404).json({ success: false, message: 'Product request not found' });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const convertQuotationToLead = makeConvertHandler({
  Model: Quotation,
  label: 'Product request',
  build: (d) => ({
    firstName: d.firstName,
    lastName: d.lastName,
    customerName: [d.firstName, d.middleName, d.lastName].filter(Boolean).join(' '),
    email: d.email,
    phone: d.phone,
    companyName: d.companyName || '',
    productInterest: d.productName,
    productId: d.productId || undefined,
    quantity: d.quantity ? String(d.quantity) : '',
    productRequirement: [`Product request: ${d.productName}${d.quantity ? ` × ${d.quantity}` : ''}`, d.message && `Customer note: ${d.message}`].filter(Boolean).join('\n'),
    subSource: 'Product Request',
    assignedTo: d.assignedTo || undefined,
    notes: d.adminNotes || '',
  }),
  afterLink: (d) => { if (d.status === 'pending') d.status = 'in_progress'; },
});

module.exports = {submitQuotation,
  getQuotations,
  getQuotationById,
  updateQuotationStatus, deleteQuotation, convertQuotationToLead };
