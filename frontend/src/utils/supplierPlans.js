// Display helpers for supplier subscription plans. Prices, limits and features
// come from the API (backend/utils/supplierPlans.js); this file only styles them.

// Plans are charged in Chinese yuan; older invoices keep the currency they were raised in
const MONEY_LOCALE = { CNY: 'zh-CN', INR: 'en-IN' }

export const formatMoney = (amount, currency = 'CNY') => {
  try {
    return new Intl.NumberFormat(MONEY_LOCALE[currency] || 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount || 0)
  } catch {
    return `${currency} ${Number(amount || 0).toLocaleString()}`
  }
}

export const INVOICE_STATUS = {
  pending: { label: 'Awaiting payment', badge: 'bg-amber-50 text-amber-700 ring-amber-200' },
  paid: { label: 'Paid', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-500 ring-gray-200' }
}

export const INVOICE_KIND = {
  subscribe: 'New plan',
  upgrade: 'Upgrade',
  renewal: 'Renewal',
  admin: 'Set by IndoChinaBridge'
}

export const PAYMENT_METHOD = {
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  card: 'Card',
  cheque: 'Cheque',
  cash: 'Cash',
  online_gateway: 'Online payment',
  waived: 'Complimentary',
  other: 'Other'
}

// Used when the server response has no plan details (e.g. an older backend):
// the portal then behaves as the Free plan instead of failing.
export const FREE_SUBSCRIPTION = {
  plan: 'free',
  planName: 'Free Plan',
  rank: 0,
  price: 0,
  currency: 'CNY',
  status: 'active',
  currentPeriodEnd: null,
  daysLeft: null,
  cancelAtPeriodEnd: false,
  scheduledPlan: null,
  canRenew: false,
  pendingInvoice: null,
  offer: null,
  verifiedBadge: false,
  limits: { products: 1, imagesPerProduct: 0, featuredProducts: 0, brochures: 0, highlights: 0 },
  features: {
    companyLogo: false, productImages: false, productSpecifications: false, verificationBadge: false,
    analytics: 'none', brandPresentation: false, featuredPlacement: false, promotionalMedia: false,
    categoryInsights: false, customStorefront: false, bulkUpload: false, accountManager: false,
    priorityOnboarding: false, performanceReview: false, placementPriority: 0, support: 'standard'
  }
}
