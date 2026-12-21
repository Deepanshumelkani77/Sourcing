// Orders linked to suppliers (Order.supplier): shared filters and delivery statistics
const mongoose = require("mongoose");

const DELIVERED = "Delivered";

// Linked orders still open whose agreed delivery date has passed
const overdueFilter = (now = new Date(), supplierId = null) => ({
  supplier: supplierId ? new mongoose.Types.ObjectId(String(supplierId)) : { $ne: null },
  status: { $ne: DELIVERED },
  "supplierDetails.expectedDeliveryDate": { $ne: null, $lt: now },
});

// { total, active, delivered, onTimeRate } from orders selected with status + supplierDetails
const deliveryStats = (orders) => {
  const measured = orders.filter((o) => o.status === DELIVERED && o.supplierDetails?.actualDeliveryDate && o.supplierDetails?.expectedDeliveryDate);
  const onTime = measured.filter((o) => new Date(o.supplierDetails.actualDeliveryDate) <= new Date(o.supplierDetails.expectedDeliveryDate)).length;
  return {
    total: orders.length,
    active: orders.filter((o) => o.status !== DELIVERED).length,
    delivered: measured.length,
    onTimeRate: measured.length ? Math.round((onTime / measured.length) * 100) : null,
  };
};

const STATS_FIELDS = "status supplierDetails.expectedDeliveryDate supplierDetails.actualDeliveryDate";

module.exports = { DELIVERED, overdueFilter, deliveryStats, STATS_FIELDS };
