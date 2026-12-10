// Online payment hook for supplier subscription invoices.
//
// No gateway is connected yet: invoices are settled offline and the team
// records the payment in the admin panel (Supplier → Subscription → Mark as paid).
//
// To connect a gateway (Razorpay, Stripe, PayU, ...):
//   1. Set SUPPLIER_PAYMENTS_ENABLED=true and the gateway keys in the environment.
//   2. Implement createCheckout() below: create an order for invoice.amount
//      (in invoice.currency) with invoice.invoiceNumber as the receipt, store the
//      gateway order id on invoice.gateway.orderId, and return what the website
//      needs to open the checkout (e.g. { provider, orderId, key, amount }).
//   3. Add a webhook route that verifies the gateway signature, finds the invoice
//      by gateway.orderId, and calls
//        markInvoicePaid(invoice, { method: "online_gateway", reference: paymentId,
//          gateway: { provider, orderId, paymentId }, actorName: "Online payment" })
//      from services/supplierSubscriptionService.js. That activates the plan.
//
// The website already shows a "Pay now" button whenever paymentsEnabled() is true.

const paymentsEnabled = () => String(process.env.SUPPLIER_PAYMENTS_ENABLED || "").toLowerCase() === "true";

// eslint-disable-next-line no-unused-vars
const createCheckout = async (invoice, supplier) => {
  return null;
};

module.exports = { paymentsEnabled, createCheckout };
