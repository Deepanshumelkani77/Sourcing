require("dotenv").config();

const { Resend } = require("resend");

const resend = new Resend(process.env.RESEND_API_KEY);

const sendSignupOTPEmail = async (email, otp) => {
  const result = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: [email],
    subject: "Your IndoChinaBridge verification code",
    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;">
          <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:12px;padding:35px;">
            
            <h2 style="margin:0 0 10px;color:#222;">
              Verify your email
            </h2>

            <p style="color:#666;font-size:15px;">
              Thank you for creating an account with IndoChinaBridge.
            </p>

            <p style="color:#666;font-size:15px;">
              Use the following OTP to verify your email address:
            </p>

            <div style="
              margin:30px 0;
              padding:18px;
              background:#fff3f1;
              border-radius:10px;
              text-align:center;
              font-size:32px;
              font-weight:bold;
              letter-spacing:8px;
              color:#F41703;
            ">
              ${otp}
            </div>

            <p style="color:#777;font-size:14px;">
              This OTP will expire in 10 minutes.
            </p>

            <p style="color:#777;font-size:14px;">
              If you did not request this verification code, you can safely ignore this email.
            </p>

            <hr style="border:none;border-top:1px solid #eee;margin:30px 0;">

            <p style="color:#999;font-size:12px;">
              IndoChinaBridge<br>
              Your China sourcing partner
            </p>

          </div>
        </body>
      </html>
    `,
  });

  if (result.error) {
    throw new Error(result.error.message);
  }

  return result;
};

const sendPasswordResetEmail = async (email, resetUrl) => {
  const result = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: [email],
    subject: "Reset your IndoChinaBridge password",
    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;">
          <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:12px;padding:35px;">

            <h2 style="color:#222;">
              Reset your password
            </h2>

            <p style="color:#666;font-size:15px;">
              We received a request to reset your IndoChinaBridge password.
            </p>

            <p style="color:#666;font-size:15px;">
              Click the button below to create a new password.
            </p>

            <div style="text-align:center;margin:30px 0;">
              <a
                href="${resetUrl}"
                style="
                  display:inline-block;
                  background:#F41703;
                  color:#ffffff;
                  padding:14px 28px;
                  border-radius:8px;
                  text-decoration:none;
                  font-weight:bold;
                "
              >
                Reset Password
              </a>
            </div>

            <p style="color:#777;font-size:13px;">
              This link will expire in 30 minutes.
            </p>

            <p style="color:#777;font-size:13px;">
              If you did not request a password reset, please ignore this email.
            </p>

          </div>
        </body>
      </html>
    `,
  });

  if (result.error) {
    throw new Error(result.error.message);
  }

  return result;
};

const sendAgreementEmail = async (email, { agreementNumber, customerName, totalAmount, currency, agreementDate }) => {
  const amount = `${currency || 'USD'} ${Number(totalAmount || 0).toLocaleString()}`;
  const date = agreementDate ? new Date(agreementDate).toLocaleDateString() : 'N/A';

  const result = await resend.emails.send({
    from: process.env.EMAIL_FROM,
    to: [email],
    subject: `Sourcing Agreement ${agreementNumber} — IndoChinaBridge`,
    html: `
      <!DOCTYPE html>
      <html>
        <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;">
          <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:12px;padding:35px;">
            <h2 style="margin:0 0 10px;color:#222;">Sourcing Agreement Ready</h2>
            <p style="color:#666;font-size:15px;">Dear ${customerName || 'Customer'},</p>
            <p style="color:#666;font-size:15px;">
              Your sourcing agreement <strong>${agreementNumber}</strong> dated <strong>${date}</strong>
              for <strong>${amount}</strong> has been prepared by IndoChinaBridge.
            </p>
            <p style="color:#666;font-size:15px;">
              Our team will share the agreement document for your review and signature shortly.
              If you have any questions, please reply to this email or contact your account manager.
            </p>
            <p style="color:#666;font-size:15px;">Thank you,<br/>IndoChinaBridge Team</p>
          </div>
        </body>
      </html>
    `
  });

  if (result.error) {
    throw new Error(result.error.message);
  }

  return result;
};

/* ------------------------------------------------------------------ */
/* Supplier portal emails                                              */
/* ------------------------------------------------------------------ */

const escapeHtml = (v = "") =>
  String(v).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

const supplierEmailLayout = (inner) => `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;">
      <div style="max-width:600px;margin:40px auto;background:#ffffff;border-radius:12px;padding:35px;">
        ${inner}
        <hr style="border:none;border-top:1px solid #eee;margin:30px 0;">
        <p style="color:#999;font-size:12px;">
          IndoChinaBridge Supplier Network<br>
          You are receiving this email because this address was used on the IndoChinaBridge supplier portal.
        </p>
      </div>
    </body>
  </html>
`;

const sendOrThrow = async (payload) => {
  const result = await resend.emails.send({ from: process.env.EMAIL_FROM, ...payload });
  if (result.error) throw new Error(result.error.message);
  return result;
};

const sendSupplierOTPEmail = (email, otp) =>
  sendOrThrow({
    to: [email],
    subject: "Your IndoChinaBridge supplier verification code",
    html: supplierEmailLayout(`
      <h2 style="margin:0 0 10px;color:#222;">Verify your business email</h2>
      <p style="color:#666;font-size:15px;">Thank you for registering as a supplier with IndoChinaBridge.</p>
      <p style="color:#666;font-size:15px;">Enter this code to verify your email address:</p>
      <div style="margin:30px 0;padding:18px;background:#fff3f1;border-radius:10px;text-align:center;font-size:32px;font-weight:bold;letter-spacing:8px;color:#F41703;">
        ${escapeHtml(otp)}
      </div>
      <p style="color:#777;font-size:14px;">This code expires in 10 minutes. If you did not request it, you can ignore this email.</p>
    `),
  });

const sendSupplierPasswordResetEmail = (email, resetUrl) =>
  sendOrThrow({
    to: [email],
    subject: "Reset your IndoChinaBridge supplier portal password",
    html: supplierEmailLayout(`
      <h2 style="color:#222;">Reset your password</h2>
      <p style="color:#666;font-size:15px;">We received a request to reset the password for your IndoChinaBridge supplier account.</p>
      <div style="text-align:center;margin:30px 0;">
        <a href="${escapeHtml(resetUrl)}" style="display:inline-block;background:#F41703;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
          Reset password
        </a>
      </div>
      <p style="color:#777;font-size:13px;">This link expires in 30 minutes. If you did not request a password reset, you can ignore this email.</p>
    `),
  });

const sendSupplierWelcomeEmail = (email, { name, companyName, supplierCode, portalUrl }) =>
  sendOrThrow({
    to: [email],
    subject: "Welcome to the IndoChinaBridge supplier network",
    html: supplierEmailLayout(`
      <h2 style="color:#222;">Welcome, ${escapeHtml(name)}</h2>
      <p style="color:#666;font-size:15px;">
        <b>${escapeHtml(companyName)}</b> is now registered with IndoChinaBridge.
        Your supplier ID is <b>${escapeHtml(supplierCode)}</b>.
      </p>
      <p style="color:#666;font-size:15px;">Next steps:</p>
      <ol style="color:#666;font-size:15px;line-height:1.7;">
        <li>Complete your company, capability and product details.</li>
        <li>Upload your business licence and certificates.</li>
        <li>Submit your profile for verification by our sourcing team.</li>
      </ol>
      <div style="text-align:center;margin:30px 0;">
        <a href="${escapeHtml(portalUrl)}" style="display:inline-block;background:#F41703;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">
          Open supplier portal
        </a>
      </div>
    `),
  });

const sendSampleRequestReceivedEmail = (email, { name, requestNumber, productName, sampleQuantity }) =>
  sendOrThrow({
    to: [email],
    subject: `Sample request ${requestNumber} received`,
    html: `
  <!DOCTYPE html>
  <html>
    <body style="margin:0;padding:0;background:#f5f5f5;font-family:Arial,sans-serif;">
      <div style="max-width:600px;margin:30px auto;background:#ffffff;border-radius:10px;overflow:hidden;box-shadow:0 2px 10px rgba(0,0,0,0.08);">
        <div style="background:#F41703;padding:22px 30px;">
          <h1 style="margin:0;color:#ffffff;font-size:20px;">IndoChinaBridge</h1>
        </div>
        <div style="padding:30px;">
          <h2 style="margin:0 0 10px;color:#222;">We have received your sample request</h2>
          <p style="color:#666;font-size:15px;">Hi ${escapeHtml(name)}, thank you for your interest.</p>
          <table style="width:100%;border-collapse:collapse;margin:20px 0;font-size:14px;">
            <tr><td style="padding:8px 0;color:#888;">Request number</td><td style="padding:8px 0;color:#222;font-weight:bold;text-align:right;">${escapeHtml(requestNumber)}</td></tr>
            <tr><td style="padding:8px 0;color:#888;border-top:1px solid #eee;">Product</td><td style="padding:8px 0;color:#222;text-align:right;border-top:1px solid #eee;">${escapeHtml(productName)}</td></tr>
            <tr><td style="padding:8px 0;color:#888;border-top:1px solid #eee;">Sample quantity</td><td style="padding:8px 0;color:#222;text-align:right;border-top:1px solid #eee;">${escapeHtml(sampleQuantity)}</td></tr>
          </table>
          <p style="color:#666;font-size:15px;">Our sourcing team will check availability and any sample or courier charges, and contact you within 1–2 business days.</p>
          <p style="color:#666;font-size:15px;">Thank you,<br/>IndoChinaBridge Team</p>
        </div>
      </div>
    </body>
  </html>
`,
  });

const METHOD_LABEL = { card: "Card", upi: "UPI", netbanking: "Net banking", wallet: "Wallet", emi: "EMI", paylater: "Pay later" };
const receiptDate = (d) => (d ? new Date(d).toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" }) : "");

const sendSupplierPaymentReceiptEmail = (to, { name, companyName, invoiceNumber, planName, amount, currency, paymentId, method, paidAt, bonusMonths, periodStart, periodEnd, portalUrl }) => {
  const row = (label, value, first) =>
    `<tr><td style="padding:9px 0;color:#888;${first ? "" : "border-top:1px solid #eee;"}">${label}</td><td style="padding:9px 0;color:#222;text-align:right;${first ? "" : "border-top:1px solid #eee;"}">${value}</td></tr>`;
  const money = `${escapeHtml(currency || "CNY")} ${Number(amount || 0).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
  return sendOrThrow({
    to: Array.isArray(to) ? to : [to],
    subject: `Payment received · ${planName} activated (${invoiceNumber})`,
    html: supplierEmailLayout(`
      <h2 style="margin:0 0 10px;color:#222;">Thank you, your payment was successful</h2>
      <p style="color:#666;font-size:15px;">Hi ${escapeHtml(name)}, we have received your payment${companyName ? ` for <b>${escapeHtml(companyName)}</b>` : ""}. Your <b>${escapeHtml(planName)}</b> is now active.</p>
      <table style="width:100%;border-collapse:collapse;margin:22px 0;font-size:14px;">
        ${row("Invoice", `<b>${escapeHtml(invoiceNumber)}</b>`, true)}
        ${row("Plan", escapeHtml(planName))}
        ${row("Amount paid", `<b>${money}</b>`)}
        ${row("Paid on", escapeHtml(receiptDate(paidAt)))}
        ${method ? row("Payment method", escapeHtml(METHOD_LABEL[method] || method)) : ""}
        ${paymentId ? row("Razorpay payment ID", `<span style="font-family:monospace;">${escapeHtml(paymentId)}</span>`) : ""}
        ${bonusMonths > 0 ? row("First-purchase offer", `<b style="color:#047857;">${bonusMonths} month${bonusMonths > 1 ? "s" : ""} free included</b>`) : ""}
        ${periodStart && periodEnd ? row("Plan period", `${escapeHtml(receiptDate(periodStart))} – ${escapeHtml(receiptDate(periodEnd))}`) : ""}
      </table>
      <div style="text-align:center;margin:28px 0;">
        <a href="${escapeHtml(portalUrl)}" style="display:inline-block;background:#F41703;color:#ffffff;padding:14px 28px;border-radius:8px;text-decoration:none;font-weight:bold;">Open supplier portal</a>
      </div>
      <p style="color:#777;font-size:13px;">Keep this email as your payment confirmation. For billing questions, reply to this email or write to info@indochinabridge.com.</p>
    `),
  });
};

module.exports = {
  sendSampleRequestReceivedEmail,
  sendSignupOTPEmail,
  sendPasswordResetEmail,
  sendAgreementEmail,
  sendSupplierOTPEmail,
  sendSupplierPasswordResetEmail,
  sendSupplierWelcomeEmail,
  sendSupplierPaymentReceiptEmail,
};