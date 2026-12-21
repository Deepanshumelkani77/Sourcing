const mongoose = require('mongoose');
const Order = require('../models/Order');
const Product = require('../models/Product');
const Supplier = require('../models/Supplier');
const { logAudit, escapeRegex } = require('../utils/supplierHelpers');

const SUPPLIER_FIELDS = 'supplierCode companyName status country city isArchived';

class InputError extends Error {}

// Linked supplier + purchase details from the admin form
const readSupplierLink = async (supplierId, details = {}, previous = {}) => {
  if (!supplierId) return { supplier: null, supplierDetails: undefined };
  if (!mongoose.isValidObjectId(supplierId)) throw new InputError('Invalid supplier');
  const supplier = await Supplier.findById(supplierId).select(SUPPLIER_FIELDS);
  if (!supplier) throw new InputError('Supplier not found');
  if (supplier.isArchived && String(previous.supplier || '') !== String(supplier._id)) {
    throw new InputError('This supplier is archived. Restore it before linking orders.');
  }
  const date = (v, label) => {
    if (v === '' || v === null || v === undefined) return null;
    const d = new Date(v);
    if (Number.isNaN(d.getTime())) throw new InputError(`Invalid ${label}`);
    return d;
  };
  let purchaseAmount = null;
  if (details.purchaseAmount !== '' && details.purchaseAmount !== null && details.purchaseAmount !== undefined) {
    purchaseAmount = Number(details.purchaseAmount);
    if (!Number.isFinite(purchaseAmount) || purchaseAmount < 0) throw new InputError('Purchase amount must be a positive number');
  }
  const sameSupplier = String(previous.supplier || '') === String(supplier._id);
  return {
    supplier,
    supplierDetails: {
      poNumber: String(details.poNumber || '').trim().toUpperCase().slice(0, 60),
      purchaseAmount,
      currency: String(details.currency || 'USD').trim().toUpperCase().slice(0, 5) || 'USD',
      expectedDeliveryDate: date(details.expectedDeliveryDate, 'agreed delivery date'),
      actualDeliveryDate: date(details.actualDeliveryDate, 'actual delivery date'),
      notes: String(details.notes || '').trim().slice(0, 2000),
      linkedAt: (sameSupplier && previous.supplierDetails?.linkedAt) || new Date()
    }
  };
};

// Create order
const createOrder = async (req, res) => {
  try {
    const { userId, items, shippingAddress, billingAddress, notes, shipperInfo, registrationDocuments, supplier: supplierId, supplierDetails } = req.body;

    if (!userId || !items || !Array.isArray(items) || items.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'User ID and items are required'
      });
    }

    // Validate user exists
    const User = require('../models/User');
    const user = await User.findById(userId);
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found'
      });
    }

    // Calculate totals
    let totalQuantity = 0;
    let totalAmount = 0;

    for (const item of items) {
      if (!item.productId || !item.quantity || !item.price) {
        return res.status(400).json({
          success: false,
          message: 'Each item must have productId, quantity, and price'
        });
      }

      // Validate product exists
      const product = await Product.findById(item.productId);
      if (!product) {
        return res.status(404).json({
          success: false,
          message: `Product with ID ${item.productId} not found`
        });
      }

      totalQuantity += item.quantity;
      totalAmount += item.quantity * item.price;
    }

    const link = await readSupplierLink(supplierId, supplierDetails);

    // Generate order number
    const orderNumber = 'ORD' + Date.now().toString().slice(-8);

    const order = await Order.create({
      orderNumber,
      userId,
      items,
      totalQuantity,
      totalAmount,
      status: 'Pending',
      shipperInfo: shipperInfo ? {
        ...shipperInfo,
        name: [shipperInfo.firstName, shipperInfo.middleName, shipperInfo.lastName].filter(Boolean).join(' ').trim() || shipperInfo.name || ''
      } : {
        name: '',
        firstName: '',
        middleName: '',
        lastName: '',
        address: '',
        city: '',
        state: '',
        country: '',
        pinCode: '',
        contactPerson: '',
        contactNo: ''
      },
      shippingAddress: shippingAddress || '',
      billingAddress: billingAddress || '',
      notes: notes || '',
      registrationDocuments: Array.isArray(registrationDocuments) ? registrationDocuments : [],
      supplier: link.supplier?._id || null,
      ...(link.supplierDetails ? { supplierDetails: link.supplierDetails } : {})
    });

    if (link.supplier) {
      await logAudit(req, {
        supplier: link.supplier._id,
        action: 'order_linked',
        entityType: 'order',
        entityId: order._id,
        summary: `New order ${orderNumber} assigned to this supplier${link.supplierDetails.poNumber ? ` (PO ${link.supplierDetails.poNumber})` : ''}`
      });
    }

    return res.status(201).json({
      success: true,
      message: 'Order created successfully',
      order
    });
  } catch (error) {
    if (error instanceof InputError) return res.status(400).json({ success: false, message: error.message });
    console.error('createOrder:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to create order'
    });
  }
};

// Get all orders
const getAllOrders = async (req, res) => {
  try {
    const { status, search, year, supplier, unlinked } = req.query;
    const query = {};

    if (supplier && mongoose.isValidObjectId(supplier)) query.supplier = supplier;
    if (unlinked === 'true' || unlinked === '1') query.supplier = null;

    if (status) {
      query.status = status;
    }

    // Filter by year (based on creation date)
    if (year) {
      const startDate = new Date(year, 0, 1); // January 1st of the year
      const endDate = new Date(parseInt(year) + 1, 0, 1); // January 1st of next year
      query.createdAt = {
        $gte: startDate,
        $lt: endDate
      };
    }

    if (search) {
      const rx = { $regex: escapeRegex(String(search).trim()), $options: 'i' };
      const supplierIds = await Supplier.distinct('_id', { $or: [{ companyName: rx }, { supplierCode: rx }] });
      query.$or = [
        { orderNumber: rx },
        { 'shipperInfo.name': rx },
        { 'shipperInfo.contactNo': rx },
        { 'supplierDetails.poNumber': rx },
        { supplier: { $in: supplierIds } }
      ];
    }

    const orders = await Order.find(query)
      .populate('userId', 'firstName lastName email')
      .populate('items.productId', 'productName')
      .populate('supplier', SUPPLIER_FIELDS)
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      orders
    });
  } catch (error) {
    console.error('getAllOrders:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch orders'
    });
  }
};

// Get order by ID
const getOrderById = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findById(id)
      .populate('userId', 'firstName lastName email phone')
      .populate('items.productId', 'productName')
      .populate('supplier', SUPPLIER_FIELDS);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    return res.status(200).json({
      success: true,
      order
    });
  } catch (error) {
    console.error('getOrderById:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch order'
    });
  }
};

// Update order status
const updateOrderStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;

    if (!status) {
      return res.status(400).json({
        success: false,
        message: 'Status is required'
      });
    }

    const order = await Order.findById(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    // Prevent status update for delivered orders
    if (order.status === 'Delivered') {
      return res.status(400).json({
        success: false,
        message: 'Cannot update status of delivered orders'
      });
    }

    order.status = status;
    // Record when a supplier order was delivered (for on-time delivery figures)
    if (status === 'Delivered' && order.supplier && !order.supplierDetails?.actualDeliveryDate) {
      order.supplierDetails.actualDeliveryDate = new Date();
    }
    await order.save();

    // If order is delivered, update user's totalSpent and totalOrders
    if (status === 'Delivered') {
      const User = require('../models/User');
      const orderTotal = order.items.reduce((sum, item) => sum + (item.price * item.quantity), 0);

      await User.findByIdAndUpdate(
        order.userId,
        {
          $inc: {
            totalOrders: 1,
            totalSpent: orderTotal
          }
        }
      );

      // Check if all orders in its container are delivered
      const Container = require('../models/Container');
      const container = await Container.findOne({ 'goods.orderId': id });

      console.log('Order delivered, checking container:', container?._id);

      if (container && container.currentStatus !== 'Completed') {
        const orderIds = container.goods.map(good => good.orderId);
        console.log('Container order IDs:', orderIds);

        const deliveredOrders = await Order.find({
          _id: { $in: orderIds },
          status: 'Delivered'
        });

        console.log('Delivered orders count:', deliveredOrders.length, 'Total orders:', orderIds.length);

        // If all orders in container are delivered, update container to Completed
        if (deliveredOrders.length === orderIds.length) {
          console.log('All orders delivered, setting container to Completed');
          container.currentStatus = 'Completed';
          container.statusHistory.push({
            status: 'Completed',
            notes: 'All orders delivered',
            location: '',
            updatedBy: req.user._id
          });
          await container.save();
          console.log('Container saved with Completed status');
        }
      }
    }

    return res.status(200).json({
      success: true,
      message: 'Order status updated successfully',
      order
    });
  } catch (error) {
    console.error('updateOrderStatus:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to update order status'
    });
  }
};

// Link, change or unlink the supplier of an order
const updateOrderSupplier = async (req, res) => {
  try {
    const order = await Order.findById(req.params.id);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });

    const previousSupplier = order.supplier ? String(order.supplier) : '';
    const link = await readSupplierLink(req.body.supplier, req.body.supplierDetails, order);

    if (!link.supplier) {
      order.supplier = null;
      order.supplierDetails = undefined;
    } else {
      order.supplier = link.supplier._id;
      order.supplierDetails = link.supplierDetails;
    }
    await order.save();

    const nextSupplier = link.supplier ? String(link.supplier._id) : '';
    const po = order.supplierDetails?.poNumber ? ` (PO ${order.supplierDetails.poNumber})` : '';
    if (previousSupplier && previousSupplier !== nextSupplier) {
      await logAudit(req, { supplier: previousSupplier, action: 'order_unlinked', entityType: 'order', entityId: order._id, summary: `Order ${order.orderNumber} removed from this supplier` });
    }
    if (nextSupplier) {
      await logAudit(req, {
        supplier: nextSupplier,
        action: previousSupplier === nextSupplier ? 'order_updated' : 'order_linked',
        entityType: 'order',
        entityId: order._id,
        summary: previousSupplier === nextSupplier ? `Updated supplier details of order ${order.orderNumber}${po}` : `Order ${order.orderNumber} assigned to this supplier${po}`
      });
    }

    await order.populate([
      { path: 'userId', select: 'firstName lastName email' },
      { path: 'items.productId', select: 'productName' },
      { path: 'supplier', select: SUPPLIER_FIELDS }
    ]);
    return res.status(200).json({ success: true, message: link.supplier ? 'Supplier details saved' : 'Supplier removed from order', order });
  } catch (error) {
    if (error instanceof InputError) return res.status(400).json({ success: false, message: error.message });
    console.error('updateOrderSupplier:', error);
    return res.status(500).json({ success: false, message: 'Unable to update the order supplier' });
  }
};

// Delete order
const deleteOrder = async (req, res) => {
  try {
    const { id } = req.params;

    const order = await Order.findByIdAndDelete(id);

    if (!order) {
      return res.status(404).json({
        success: false,
        message: 'Order not found'
      });
    }

    return res.status(200).json({
      success: true,
      message: 'Order deleted successfully'
    });
  } catch (error) {
    console.error('deleteOrder:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to delete order'
    });
  }
};

// Get user's orders
const getUserOrders = async (req, res) => {
  try {
    const userId = req.user._id;

    // Supplier and purchase details are internal: never sent to customers
    const orders = await Order.find({ userId })
      .select('-supplier -supplierDetails')
      .populate('userId', 'firstName lastName email')
      .populate('items.productId', 'productName slug images')
      .sort({ createdAt: -1 });

    return res.status(200).json({
      success: true,
      orders
    });
  } catch (error) {
    console.error('getUserOrders:', error);
    return res.status(500).json({
      success: false,
      message: 'Unable to fetch orders'
    });
  }
};

module.exports = {
  createOrder,
  getAllOrders,
  getOrderById,
  updateOrderStatus,
  deleteOrder,
  getUserOrders,
  updateOrderSupplier
};
