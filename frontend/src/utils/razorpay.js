// Razorpay Checkout (https://razorpay.com/docs/payments/payment-gateway/web-integration/standard/)
// The script is loaded only when a supplier starts a payment.

const SCRIPT_URL = 'https://checkout.razorpay.com/v1/checkout.js'
let loading = null

export const loadRazorpay = () => {
  if (typeof window === 'undefined') return Promise.reject(new Error('Payments need a browser'))
  if (window.Razorpay) return Promise.resolve(window.Razorpay)
  if (!loading) {
    loading = new Promise((resolve, reject) => {
      const script = document.createElement('script')
      script.src = SCRIPT_URL
      script.async = true
      script.onload = () => (window.Razorpay ? resolve(window.Razorpay) : reject(new Error('Razorpay did not load')))
      script.onerror = () => {
        loading = null
        script.remove()
        reject(new Error('Could not reach Razorpay. Check your connection or disable any ad blocker, then try again.'))
      }
      document.body.appendChild(script)
    })
  }
  return loading
}

export const PAYMENT_METHOD_LABEL = {
  card: 'Card',
  upi: 'UPI',
  netbanking: 'Net banking',
  wallet: 'Wallet',
  emi: 'EMI',
  paylater: 'Pay later'
}

/**
 * Opens Razorpay Checkout with the options from the server (createCheckout).
 * Resolves with { status: 'success', response } | { status: 'dismissed', lastError }.
 */
export const openRazorpayCheckout = async (checkout) => {
  const Razorpay = await loadRazorpay()
  return new Promise((resolve) => {
    let lastError = null
    let settled = false
    const done = (result) => {
      if (settled) return
      settled = true
      resolve(result)
    }
    const rzp = new Razorpay({
      key: checkout.key,
      order_id: checkout.orderId,
      amount: checkout.amount,
      currency: checkout.currency,
      name: checkout.name,
      description: checkout.description,
      image: `${window.location.origin}/assets/icon.png`,
      prefill: checkout.prefill,
      notes: checkout.notes,
      theme: { color: '#F41703' },
      retry: { enabled: true, max_count: 3 },
      modal: {
        confirm_close: true,
        // Closing the window after a failed attempt still reports the failure reason
        ondismiss: () => done({ status: 'dismissed', lastError })
      },
      handler: (response) => done({ status: 'success', response })
    })
    // Razorpay keeps the window open after a failure so the supplier can retry
    rzp.on('payment.failed', (resp) => {
      lastError = resp?.error?.description || 'The payment did not go through'
    })
    rzp.open()
  })
}
