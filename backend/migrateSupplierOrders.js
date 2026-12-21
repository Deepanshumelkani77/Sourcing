// One-time migration: supplier purchase orders (old "supplierorders" collection)
// -> supplier details on the customer order they belong to (Order.supplier + Order.supplierDetails).
//
// There is now a single order model. A supplier order that was linked to a customer
// order is copied onto that order:
//   supplier                              <- supplier
//   supplierDetails.poNumber              <- poNumber
//   supplierDetails.purchaseAmount        <- totalAmount
//   supplierDetails.currency              <- currency
//   supplierDetails.expectedDeliveryDate  <- expectedDeliveryDate
//   supplierDetails.actualDeliveryDate    <- actualDeliveryDate
//   supplierDetails.notes                 <- notes (+ line items, milestones and issues as text)
// Supplier evaluations that pointed at a supplier order are pointed at the customer order.
//
// Supplier orders with no customer order (or whose customer order is already linked to a
// different supplier) cannot be moved automatically. They are listed at the end so you can
// create or link those orders from the admin Orders page. Nothing is deleted: the old
// collection stays in the database untouched.
//
// Safe to run more than once.
//
// Usage (from the backend folder):
//   node migrateSupplierOrders.js           # dry run: shows what would change
//   node migrateSupplierOrders.js --apply   # writes the changes

const mongoose = require("mongoose");

const fmtDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : "");

const notesFor = (so) => {
  const parts = [];
  if (so.notes) parts.push(String(so.notes).trim());
  if (so.items?.length) {
    parts.push(
      "Items: " +
        so.items.map((i) => `${i.productName} × ${i.quantity || 0} ${i.unit || ""}${i.unitPrice ? ` @ ${i.unitPrice} ${so.currency || ""}` : ""}`.trim()).join("; ")
    );
  }
  if (so.milestones?.length) {
    parts.push(
      "Milestones: " +
        so.milestones.map((m) => `${m.label}${m.dueDate ? ` (due ${fmtDate(m.dueDate)})` : ""}${m.completedDate ? ` done ${fmtDate(m.completedDate)}` : ""}`).join("; ")
    );
  }
  if (so.issues?.length) {
    parts.push("Issues: " + so.issues.map((i) => `${i.title} [${i.severity || "medium"}, ${i.status || "open"}]`).join("; "));
  }
  return parts.filter(Boolean).join("\n").slice(0, 2000);
};

const migrate = async (db, { apply = false, log = console.log } = {}) => {
  const supplierOrders = await db.collection("supplierorders").find({}).toArray();
  const orders = db.collection("orders");
  const evaluations = db.collection("supplierevaluations");
  const suppliers = db.collection("suppliers");

  const supplierName = new Map(
    (await suppliers.find({}, { projection: { supplierCode: 1, companyName: 1 } }).toArray()).map((s) => [String(s._id), `${s.supplierCode || ""} ${s.companyName || ""}`.trim()])
  );

  const moved = [];
  const already = [];
  const skipped = [];

  for (const so of supplierOrders) {
    const label = `${so.poNumber || "(no PO)"} – ${supplierName.get(String(so.supplier)) || so.supplier}`;
    if (!so.customerOrder) {
      skipped.push({ so, label, reason: "not linked to a customer order" });
      continue;
    }
    const order = await orders.findOne({ _id: so.customerOrder }, { projection: { orderNumber: 1, supplier: 1, supplierDetails: 1 } });
    if (!order) {
      skipped.push({ so, label, reason: "its customer order no longer exists" });
      continue;
    }
    if (order.supplier) {
      // Linked already (by an earlier run, or by the team in the new Orders page): never overwrite
      if (String(order.supplier) === String(so.supplier) && order.supplierDetails?.poNumber === String(so.poNumber || "").trim().toUpperCase()) {
        already.push({ so, label, order });
      } else {
        const who = String(order.supplier) === String(so.supplier) ? `this supplier with PO ${order.supplierDetails?.poNumber || "(none)"}` : supplierName.get(String(order.supplier)) || "another supplier";
        skipped.push({ so, label, reason: `customer order ${order.orderNumber} is already linked to ${who}` });
      }
      continue;
    }
    moved.push({ so, label, order });
    if (apply) {
      await orders.updateOne(
        { _id: order._id },
        {
          $set: {
            supplier: so.supplier,
            supplierDetails: {
              poNumber: String(so.poNumber || "").trim().toUpperCase(),
              purchaseAmount: typeof so.totalAmount === "number" ? so.totalAmount : null,
              currency: so.currency || "USD",
              expectedDeliveryDate: so.expectedDeliveryDate || null,
              actualDeliveryDate: so.actualDeliveryDate || null,
              notes: notesFor(so),
              linkedAt: so.createdAt || new Date(),
            },
          },
        }
      );
    }
  }

  // Evaluations: point at the customer order where possible
  const target = new Map([...moved, ...already].map(({ so, order }) => [String(so._id), order._id]));
  const soIds = supplierOrders.map((so) => so._id);
  const evals = soIds.length ? await evaluations.find({ relatedOrder: { $in: soIds } }, { projection: { relatedOrder: 1 } }).toArray() : [];
  let evalsRelinked = 0;
  let evalsCleared = 0;
  for (const e of evals) {
    const orderId = target.get(String(e.relatedOrder));
    if (orderId) evalsRelinked += 1;
    else evalsCleared += 1;
    if (apply) await evaluations.updateOne({ _id: e._id }, orderId ? { $set: { relatedOrder: orderId } } : { $unset: { relatedOrder: 1 } });
  }

  log(`${apply ? "APPLIED" : "DRY RUN (nothing written; add --apply to save)"}`);
  log(`Supplier orders found: ${supplierOrders.length}`);
  log(`  copied onto their customer order: ${moved.length}`);
  moved.forEach(({ label, order }) => log(`    ${label}  ->  ${order.orderNumber}`));
  if (already.length) log(`  already done earlier: ${already.length}`);
  log(`  need your attention: ${skipped.length}`);
  skipped.forEach(({ label, reason, so }) => log(`    ${label}  (${reason}; total ${so.totalAmount || 0} ${so.currency || ""})`));
  if (evals.length) log(`Supplier evaluations: ${evalsRelinked} pointed at the customer order, ${evalsCleared} order link${evalsCleared === 1 ? "" : "s"} removed`);
  if (skipped.length) log(`\nCreate or link the orders listed above from the admin Orders page. The old records stay in the "supplierorders" collection.`);

  return { total: supplierOrders.length, moved: moved.length, already: already.length, skipped: skipped.length, evalsRelinked, evalsCleared };
};

if (require.main === module) {
  (async () => {
    require("dotenv").config();
    const apply = process.argv.includes("--apply");
    try {
      if (!process.env.MONGODB_URI) throw new Error("MONGODB_URI is not set");
      await mongoose.connect(process.env.MONGODB_URI);
      await migrate(mongoose.connection.db, { apply });
      await mongoose.disconnect();
    } catch (error) {
      console.error("Migration failed:", error.message);
      await mongoose.disconnect().catch(() => {});
      process.exit(1);
    }
  })();
}

module.exports = { migrate };
