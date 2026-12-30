// Razorpay webhook for supplier subscription payments.
//
// Dashboard setup (Settings → Webhooks):
//   URL:     https://<api-host>/api/supplier-portal/payments/razorpay/webhook
//   Secret:  same value as RAZORPAY_WEBHOOK_SECRET
//   Events:  payment.authorized, payment.captured, payment.failed, order.paid
//
// Razorpay retries on any non-2xx response, so only genuine processing errors return 500.
// Payments for orders that are not supplier invoices (other uses of the same account) are ignored.

const payments = require("../services/supplierPaymentGateway");

const HANDLED = ["payment.authorized", "payment.captured", "payment.failed", "order.paid"];

exports.razorpayWebhook = async (req, res) => {
  if (!payments.paymentsEnabled()) return res.status(503).json({ success: false, message: "Payments are not configured" });

  const signature = req.get("x-razorpay-signature");
  if (!payments.verifyWebhookSignature(req.rawBody, signature)) {
    console.warn("Razorpay webhook rejected: invalid signature");
    return res.status(400).json({ success: false, message: "Invalid signature" });
  }

  const event = String(req.body?.event || "");
  if (!HANDLED.includes(event)) return res.json({ success: true, ignored: true });

  const payment = req.body?.payload?.payment?.entity;
  const orderId = payment?.order_id || req.body?.payload?.order?.entity?.id;

  try {
    const invoice = await payments.findInvoiceByOrder(orderId);
    if (!invoice || !payment) return res.json({ success: true, ignored: true });

    if (event === "payment.failed") {
      // A late failure event never overrides a payment that already succeeded
      const known = invoice.paymentAttempts.find((a) => a.paymentId === payment.id);
      if (known && ["captured", "refund_required"].includes(known.status)) return res.json({ success: true });
      payments.recordAttempt(invoice, {
        orderId: payment.order_id,
        paymentId: payment.id,
        status: "failed",
        amount: payment.amount,
        currency: payment.currency || "",
        method: payment.method || "",
        errorCode: payment.error_code || "",
        errorDescription: payment.error_description || "",
        source: "webhook",
      });
      await invoice.save();
      return res.json({ success: true });
    }

    const result = await payments.settlePayment(invoice, payment, { source: "webhook" });
    return res.json({ success: true, state: result.state });
  } catch (error) {
    // 4xx-type problems (wrong order, invalid payload) will not fix themselves on retry
    if (error.status && error.status < 500) {
      console.warn(`Razorpay webhook ${event} not applied:`, error.message);
      return res.json({ success: true, ignored: true });
    }
    console.error(`Razorpay webhook ${event} failed:`, error.message);
    return res.status(500).json({ success: false });
  }
};
