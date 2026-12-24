const mongoose = require('mongoose');

const orderItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      required: true
    },
    productName: {
      type: String,
      required: true
    },
    quantity: {
      type: Number,
      required: true,
      min: 1
    },
    price: {
      type: Number,
      required: true,
      min: 0
    }
  },
  { _id: false }
);

const orderSchema = new mongoose.Schema(
  {
    orderNumber: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      uppercase: true
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true
    },
    items: [orderItemSchema],
    totalQuantity: {
      type: Number,
      required: true,
      min: 0
    },
    totalAmount: {
      type: Number,
      required: true,
      min: 0
    },
    status: {
      type: String,
      required: true,
      enum: [
        'Pending',
        'Order Placed',
        'Under Agreement Signing',
        'Under Sample Approval',
        'Under Production',
        'Under Manufacturing',
        'Under Inspection',
        'Under Packing',
        'Transportation to Shipping Port/Airport',
        'Under Delivery',
        'Delivered'
      ],
      default: 'Pending'
    },
    // Shipper/Exporter Information
    shipperInfo: {
      name: {
        type: String,
        trim: true,
        default: ''
      },
      firstName: {
        type: String,
        trim: true,
        default: ''
      },
      middleName: {
        type: String,
        trim: true,
        default: ''
      },
      lastName: {
        type: String,
        trim: true,
        default: ''
      },
      address: {
        type: String,
        trim: true,
        default: ''
      },
      subDistrict: {
        type: String,
        trim: true,
        default: ''
      },
      district: {
        type: String,
        trim: true,
        default: ''
      },
      province: {
        type: String,
        trim: true,
        default: ''
      },
      city: {
        type: String,
        trim: true,
        default: ''
      },
      state: {
        type: String,
        trim: true,
        default: ''
      },
      country: {
        type: String,
        trim: true,
        default: ''
      },
      pinCode: {
        type: String,
        trim: true,
        default: ''
      },
      contactPerson: {
        type: String,
        trim: true,
        default: ''
      },
      // Pin picked on the map (optional)
      latitude: { type: Number, default: null },
      longitude: { type: Number, default: null },
      contactNo: {
        type: String,
        trim: true,
        default: ''
      }
    },
    shippingAddress: {
      type: String,
      trim: true
    },
    billingAddress: {
      type: String,
      trim: true
    },
    notes: {
      type: String,
      trim: true,
      default: ''
    },
    registrationDocuments: [{
      name: {
        type: String,
        trim: true
      },
      url: {
        type: String,
        trim: true
      },
      publicId: {
        type: String,
        trim: true
      },
      uploadedAt: {
        type: Date,
        default: Date.now
      }
    }],
    issueReported: {
      type: Boolean,
      default: false
    },
    // Supplier fulfilling this order (admin only). The order then also appears
    // in the Orders section of that supplier's profile.
    supplier: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Supplier',
      default: null
    },
    supplierDetails: {
      poNumber: { type: String, trim: true, uppercase: true, default: '' },
      purchaseAmount: { type: Number, min: 0, default: null }, // what we pay the supplier
      currency: { type: String, trim: true, default: 'USD' },
      expectedDeliveryDate: { type: Date, default: null }, // agreed ready / delivery date
      actualDeliveryDate: { type: Date, default: null },
      notes: { type: String, trim: true, default: '' },
      linkedAt: { type: Date, default: null }
    }
  },
  { timestamps: true }
);

// Index for faster queries
orderSchema.index({ userId: 1 });
orderSchema.index({ status: 1 });
orderSchema.index({ supplier: 1, createdAt: -1 });

const Order = mongoose.model('Order', orderSchema);

module.exports = Order;
