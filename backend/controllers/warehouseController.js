// Warehouse add-on: supplier portal and admin endpoints.
// Rules live in services/warehouseService.js.

const mongoose = require("mongoose");
const Supplier = require("../models/Supplier");
const SupplierProduct = require("../models/SupplierProduct");
const WarehouseShipment = require("../models/WarehouseShipment");
const { WAREHOUSE_SHIPMENT_STATUSES } = require("../models/WarehouseShipment");
const warehouse = require("../services/warehouseService");
const { HttpError, handle, escapeRegex, adminName, logAudit } = require("../utils/supplierHelpers");

const accountName = (a) => (a ? `${a.firstName || ""} ${a.lastName || ""}`.trim() || a.email || "Supplier" : "Supplier");
const clip = (v, n) => String(v ?? "").trim().slice(0, n);
const optionalDate = (v, label) => {
  if (!v) return undefined;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, `Please enter a valid ${label}`);
  return d;
};
const optionalNumber = (v, label, { min = 0, max = 1e6, integer = false } = {}) => {
  if (v === "" || v === null || v === undefined) return undefined;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max || (integer && !Number.isInteger(n))) throw new HttpError(400, `Please enter a valid ${label}`);
  return n;
};

const shipmentView = (s, { admin = false } = {}) => {
  const o = typeof s.toObject === "function" ? s.toObject() : s;
  const view = {
    _id: o._id,
    shipmentNumber: o.shipmentNumber,
    items: (o.items || []).map((i) => ({ _id: i._id, supplierProduct: i.supplierProduct, productName: i.productName, quantity: i.quantity, receivedQuantity: i.receivedQuantity ?? null, notes: i.notes || "" })),
    cartons: o.cartons ?? null,
    grossWeightKg: o.grossWeightKg ?? null,
    courier: o.courier || "",
    trackingNumber: o.trackingNumber || "",
    dispatchDate: o.dispatchDate || null,
    expectedArrival: o.expectedArrival || null,
    notes: o.notes || "",
    status: o.status,
    receivedAt: o.receivedAt || null,
    supplierMessage: o.supplierMessage || "",
    history: (o.history || []).map((h) => ({ status: h.status, note: admin || h.via !== "admin" ? h.note : "", at: h.at, via: h.via, byName: admin ? h.byName : undefined })),
    createdAt: o.createdAt,
    updatedAt: o.updatedAt,
  };
  if (admin) {
    view.supplier = o.supplier;
    view.storageLocation = o.storageLocation || "";
    view.adminNotes = o.adminNotes || "";
  }
  return view;
};

/* ------------------------------------------------------------------ */
/* Supplier portal                                                     */
/* ------------------------------------------------------------------ */

exports.portalOverview = handle(async (req, res) => {
  const [info, shipments] = await Promise.all([
    warehouse.supplierView(req.supplier),
    WarehouseShipment.find({ supplier: req.supplier._id }).sort({ createdAt: -1 }).limit(100).lean(),
  ]);
  res.json({ success: true, data: { ...info, paymentCharge: await require("../services/paymentCurrency").publicInfo(), shipments: shipments.map((s) => shipmentView(s)) } });
});

exports.portalSubscribe = handle(async (req, res) => {
  const invoice = await warehouse.requestSubscription(req.supplier, req.body.months, { req, byName: accountName(req.supplierAccount) });
  const supplier = await Supplier.findById(req.supplier._id);
  res.status(201).json({
    success: true,
    message: `Invoice ${invoice.invoiceNumber} created. Pay it to start the warehouse service.`,
    data: { invoice: { _id: invoice._id, invoiceNumber: invoice.invoiceNumber, amount: invoice.amount, currency: invoice.currency, months: invoice.months, planName: invoice.planName, product: "warehouse" }, warehouse: await warehouse.supplierView(supplier) },
  });
});

// Shipment details shared by create (supplier) and update (admin)
const readShipment = async (body, supplierId) => {
  const rawItems = Array.isArray(body.items) ? body.items : [];
  if (!rawItems.length) throw new HttpError(400, "Add at least one product to the shipment");
  if (rawItems.length > 50) throw new HttpError(400, "A shipment can have up to 50 products");
  const ids = rawItems.map((i) => i.supplierProduct).filter((id) => id && mongoose.isValidObjectId(id));
  const own = ids.length ? await SupplierProduct.find({ _id: { $in: ids }, supplier: supplierId }).select("productName").lean() : [];
  const byId = new Map(own.map((p) => [String(p._id), p]));
  const items = rawItems.map((i, n) => {
    const product = i.supplierProduct ? byId.get(String(i.supplierProduct)) : null;
    if (i.supplierProduct && !product) throw new HttpError(400, `Product ${n + 1} is not in your catalogue`);
    const productName = clip(product?.productName || i.productName, 200);
    if (!productName) throw new HttpError(400, `Enter the name of product ${n + 1}`);
    const quantity = optionalNumber(i.quantity, `quantity for ${productName}`, { min: 1, max: 100000, integer: true });
    if (!quantity) throw new HttpError(400, `Enter the quantity for ${productName}`);
    return { supplierProduct: product?._id, productName, quantity, notes: clip(i.notes, 300) };
  });
  const dispatchDate = optionalDate(body.dispatchDate, "dispatch date");
  const expectedArrival = optionalDate(body.expectedArrival, "expected arrival date");
  if (dispatchDate && expectedArrival && expectedArrival < dispatchDate) throw new HttpError(400, "The expected arrival can't be before the dispatch date");
  return {
    items,
    cartons: optionalNumber(body.cartons, "number of cartons", { min: 1, max: 1000, integer: true }),
    grossWeightKg: optionalNumber(body.grossWeightKg, "weight", { min: 0, max: 100000 }),
    courier: clip(body.courier, 100),
    trackingNumber: clip(body.trackingNumber, 100),
    dispatchDate,
    expectedArrival,
    notes: clip(body.notes, 1000),
  };
};

exports.portalCreateShipment = handle(async (req, res) => {
  const supplier = req.supplier;
  const settings = await warehouse.getSettings();
  const state = warehouse.warehouseState(supplier);
  if (!state.active) throw new HttpError(403, "Start the warehouse service to send samples to our warehouse");

  const data = await readShipment(req.body, supplier._id);
  const usage = await warehouse.usageFor(supplier._id);
  if (settings.shipmentsPerMonth > 0 && usage.shipmentsThisMonth >= settings.shipmentsPerMonth) {
    throw new HttpError(400, `Your warehouse service includes ${settings.shipmentsPerMonth} shipment${settings.shipmentsPerMonth > 1 ? "s" : ""} a month. Please contact us if you need more.`);
  }
  const qty = data.items.reduce((s, i) => s + i.quantity, 0);
  if (settings.maxStoredSamples > 0 && usage.storedSamples + qty > settings.maxStoredSamples) {
    throw new HttpError(400, `Your warehouse service stores up to ${settings.maxStoredSamples} samples. ${usage.storedSamples} are stored now, so this shipment is too large. Please contact us if you need more space.`);
  }

  const status = data.trackingNumber || data.dispatchDate ? "in_transit" : "submitted";
  const name = accountName(req.supplierAccount);
  const shipment = await WarehouseShipment.create({
    supplier: supplier._id,
    ...data,
    status,
    history: [{ status, note: "Shipment recorded by the supplier", byName: name, via: "supplier_portal" }],
  });
  await logAudit(req, { supplier: supplier._id, action: "warehouse_shipment_created", entityId: supplier._id, summary: `Warehouse shipment ${shipment.shipmentNumber}: ${data.items.length} product${data.items.length > 1 ? "s" : ""}, ${qty} sample${qty > 1 ? "s" : ""}`, actorName: name });
  res.status(201).json({ success: true, message: `Shipment ${shipment.shipmentNumber} recorded`, data: shipmentView(shipment) });
});

const loadOwnShipment = async (req) => {
  if (!mongoose.isValidObjectId(req.params.shipmentId)) throw new HttpError(404, "Shipment not found");
  const s = await WarehouseShipment.findOne({ _id: req.params.shipmentId, supplier: req.supplier._id });
  if (!s) throw new HttpError(404, "Shipment not found");
  return s;
};

// Supplier adds courier / tracking after recording the shipment
exports.portalUpdateTracking = handle(async (req, res) => {
  const s = await loadOwnShipment(req);
  if (!["submitted", "in_transit"].includes(s.status)) throw new HttpError(400, "This shipment has already reached the warehouse");
  s.courier = clip(req.body.courier, 100);
  s.trackingNumber = clip(req.body.trackingNumber, 100);
  const dispatchDate = optionalDate(req.body.dispatchDate, "dispatch date");
  if (dispatchDate !== undefined) s.dispatchDate = dispatchDate;
  const expectedArrival = optionalDate(req.body.expectedArrival, "expected arrival date");
  if (expectedArrival !== undefined) s.expectedArrival = expectedArrival;
  if (s.status === "submitted" && (s.trackingNumber || s.dispatchDate)) {
    s.status = "in_transit";
    s.history.push({ status: "in_transit", note: "Dispatched by the supplier", byName: accountName(req.supplierAccount), via: "supplier_portal" });
  }
  await s.save();
  res.json({ success: true, message: "Shipping details updated", data: shipmentView(s) });
});

exports.portalCancelShipment = handle(async (req, res) => {
  const s = await loadOwnShipment(req);
  if (s.status !== "submitted") throw new HttpError(400, "Only shipments that haven't been dispatched can be cancelled");
  s.status = "cancelled";
  s.history.push({ status: "cancelled", note: "Cancelled by the supplier", byName: accountName(req.supplierAccount), via: "supplier_portal" });
  await s.save();
  res.json({ success: true, message: `Shipment ${s.shipmentNumber} cancelled`, data: shipmentView(s) });
});

/* ------------------------------------------------------------------ */
/* Admin                                                               */
/* ------------------------------------------------------------------ */

exports.adminGetSettings = handle(async (req, res) => {
  res.json({ success: true, data: await warehouse.adminView() });
});

exports.adminUpdateSettings = handle(async (req, res) => {
  res.json({ success: true, message: "Warehouse service settings saved", data: await warehouse.updateSettings(req.body, req) });
});

exports.adminListShipments = handle(async (req, res) => {
  const { status, search, supplier } = req.query;
  const page = Math.max(parseInt(req.query.page, 10) || 1, 1);
  const limit = Math.min(parseInt(req.query.limit, 10) || 25, 100);
  const filter = {};
  if (status === "open") filter.status = { $in: ["submitted", "in_transit", "received", "issue"] };
  else if (WAREHOUSE_SHIPMENT_STATUSES.includes(status)) filter.status = status;
  if (supplier && mongoose.isValidObjectId(supplier)) filter.supplier = supplier;
  if (search && String(search).trim()) {
    const rx = { $regex: escapeRegex(String(search).trim()), $options: "i" };
    const ids = await Supplier.distinct("_id", { $or: [{ companyName: rx }, { supplierCode: rx }] });
    filter.$or = [{ shipmentNumber: rx }, { trackingNumber: rx }, { "items.productName": rx }, { supplier: { $in: ids } }];
  }
  const [items, total, counts] = await Promise.all([
    WarehouseShipment.find(filter).populate("supplier", "supplierCode companyName warehouse").sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    WarehouseShipment.countDocuments(filter),
    WarehouseShipment.aggregate([{ $group: { _id: "$status", count: { $sum: 1 } } }]),
  ]);
  res.json({
    success: true,
    data: items.map((s) => shipmentView(s, { admin: true })),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.count])),
    pagination: { page, limit, total, pages: Math.max(Math.ceil(total / limit), 1) },
  });
});

// Team updates a shipment: status, quantities received, storage location, notes
exports.adminUpdateShipment = handle(async (req, res) => {
  if (!mongoose.isValidObjectId(req.params.shipmentId)) throw new HttpError(404, "Shipment not found");
  const s = await WarehouseShipment.findById(req.params.shipmentId);
  if (!s) throw new HttpError(404, "Shipment not found");
  const b = req.body || {};
  const name = adminName(req.user);
  const before = s.status;

  if (b.status !== undefined) {
    if (!WAREHOUSE_SHIPMENT_STATUSES.includes(b.status)) throw new HttpError(400, "Please choose a valid status");
    if (b.status !== s.status) {
      s.status = b.status;
      if (["received", "stored", "issue"].includes(b.status) && !s.receivedAt) s.receivedAt = new Date();
    }
  }
  if (Array.isArray(b.receivedQuantities)) {
    b.receivedQuantities.forEach(({ itemId, receivedQuantity }) => {
      const item = s.items.id(itemId);
      if (!item) return;
      const n = optionalNumber(receivedQuantity, `received quantity for ${item.productName}`, { min: 0, max: 100000, integer: true });
      item.receivedQuantity = n;
    });
  }
  if (b.storageLocation !== undefined) s.storageLocation = clip(b.storageLocation, 100);
  if (b.adminNotes !== undefined) s.adminNotes = clip(b.adminNotes, 2000);
  if (b.supplierMessage !== undefined) s.supplierMessage = clip(b.supplierMessage, 1000);
  if (b.courier !== undefined) s.courier = clip(b.courier, 100);
  if (b.trackingNumber !== undefined) s.trackingNumber = clip(b.trackingNumber, 100);

  const note = clip(b.note, 500);
  if (s.status !== before || note) s.history.push({ status: s.status, note, byName: name, via: "admin" });
  await s.save();
  if (s.status !== before) {
    await logAudit(req, { supplier: s.supplier, action: "warehouse_shipment_updated", entityId: s.supplier, summary: `Warehouse shipment ${s.shipmentNumber}: ${before} → ${s.status}`, changes: [{ field: "status", from: before, to: s.status }] });
  }
  await s.populate("supplier", "supplierCode companyName warehouse");
  res.json({ success: true, message: "Shipment updated", data: shipmentView(s, { admin: true }) });
});

exports.WAREHOUSE_SHIPMENT_STATUSES = WAREHOUSE_SHIPMENT_STATUSES;
