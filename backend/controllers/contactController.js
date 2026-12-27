const mongoose = require('mongoose');
const { makeConvertHandler } = require('../utils/inquiryLead');
const CONTACT_STATUSES = ['pending', 'contacted', 'resolved', 'spam'];
const Contact = require('../models/Contact');

// Submit contact form
const submitContact = async (req, res) => {
  try {
    const { firstName, middleName, lastName, email, subject, message } = req.body;

    // Validate required fields
    if (!firstName || !lastName || !email || !subject || !message) {
      return res.status(400).json({
        success: false,
        message: 'Please fill in all required fields'
      });
    }

    // Create new contact submission
    const contact = await Contact.create({
      firstName,
      middleName: middleName || '',
      lastName,
      email,
      subject,
      message,
    });

    return res.status(201).json({
      success: true,
      message: 'Contact form submitted successfully',
      contact
    });
  } catch (error) {
    console.error('submitContact:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to submit contact form'
    });
  }
};

// Get all contact submissions (admin only)
const getContacts = async (req, res) => {
  try {
    const { search, status } = req.query;
    const query = {};

    if (search) {
      query.$or = [
        { firstName: { $regex: search, $options: 'i' } },
        { lastName: { $regex: search, $options: 'i' } },
        { email: { $regex: search, $options: 'i' } },
        { subject: { $regex: search, $options: 'i' } }
      ];
    }

    if (status) {
      query.status = status;
    }

    const contacts = await Contact.find(query)
      .populate('assignedTo', 'firstName lastName email')
      .populate('lead', 'leadNumber customerName status')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      contacts
    });
  } catch (error) {
    console.error('getContacts:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch contact submissions'
    });
  }
};

// Update contact status (admin only)
const updateContactStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status || !CONTACT_STATUSES.includes(status)) {
      return res.status(400).json({
        success: false,
        message: 'Invalid status'
      });
    }

    const contact = await Contact.findByIdAndUpdate(
      id,
      { status },
      { new: true }
    );

    if (!contact) {
      return res.status(404).json({
        success: false,
        message: 'Contact submission not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Contact status updated successfully',
      contact
    });
  } catch (error) {
    console.error('updateContactStatus:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to update contact status'
    });
  }
};


// Update a contact submission: status, notes, owner, phone (admin only)
const updateContact = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Contact not found' });
    const contact = await Contact.findById(req.params.id);
    if (!contact) return res.status(404).json({ success: false, message: 'Contact not found' });
    const { status, adminNotes, assignedTo, phone } = req.body;
    if (status !== undefined) {
      if (!CONTACT_STATUSES.includes(status)) return res.status(400).json({ success: false, message: 'Invalid status' });
      if (status !== contact.status && status !== 'pending' && !contact.handledAt) contact.handledAt = new Date();
      contact.status = status;
    }
    if (adminNotes !== undefined) contact.adminNotes = String(adminNotes);
    if (phone !== undefined) contact.phone = String(phone).trim();
    if (assignedTo !== undefined) {
      if (assignedTo && !mongoose.isValidObjectId(assignedTo)) return res.status(400).json({ success: false, message: 'Invalid team member' });
      contact.assignedTo = assignedTo || null;
    }
    await contact.save({ validateModifiedOnly: true });
    await contact.populate([{ path: 'assignedTo', select: 'firstName lastName email' }, { path: 'lead', select: 'leadNumber customerName status' }]);
    return res.status(200).json({ success: true, contact });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const deleteContact = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ success: false, message: 'Contact not found' });
    const r = await Contact.findByIdAndDelete(req.params.id);
    if (!r) return res.status(404).json({ success: false, message: 'Contact not found' });
    return res.status(200).json({ success: true });
  } catch (error) {
    return res.status(400).json({ success: false, message: error.message });
  }
};

const convertContactToLead = makeConvertHandler({
  Model: Contact,
  label: 'Contact submission',
  build: (d) => ({
    firstName: d.firstName,
    lastName: d.lastName,
    customerName: [d.firstName, d.middleName, d.lastName].filter(Boolean).join(' '),
    email: d.email,
    phone: d.phone,
    productInterest: d.subject,
    productRequirement: `${d.subject}: ${d.message}`.slice(0, 2000),
    subSource: 'Contact Form',
    assignedTo: d.assignedTo || undefined,
    notes: d.adminNotes || '',
  }),
  afterLink: (d, { phone }) => {
    if (phone && !d.phone) d.phone = phone;
    if (d.status === 'pending') { d.status = 'contacted'; d.handledAt = d.handledAt || new Date(); }
  },
});

module.exports = { submitContact, getContacts, updateContactStatus, updateContact, deleteContact, convertContactToLead };
