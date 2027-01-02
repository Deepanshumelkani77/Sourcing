// Labels, colours and option lists for the Supplier Management System.
// Values mirror backend/utils/supplierConstants.js

const toOptions = (map) => Object.entries(map).map(([value, label]) => ({ value, label }))

export const SUPPLIER_STATUS = {
  new: { label: 'New', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500', hint: 'Record created; not yet reviewed' },
  under_review: { label: 'Under Review', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500', hint: 'Team is checking company information and documents' },
  verified: { label: 'Verified', badge: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500', hint: 'Required checks completed and recorded by an authorized reviewer' },
  rejected: { label: 'Rejected', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500', hint: 'Did not pass review; reason recorded' },
  inactive: { label: 'Inactive', badge: 'bg-gray-200 text-gray-600', dot: 'bg-gray-400', hint: 'Not currently used; kept for history' }
}
export const SUPPLIER_STATUS_ORDER = ['new', 'under_review', 'verified', 'rejected', 'inactive']

export const SUPPLIER_TYPES = {
  manufacturer: 'Manufacturer',
  trading_company: 'Trading Company',
  wholesaler: 'Wholesaler',
  agent: 'Agent',
  other: 'Other'
}

// Business type label, using the supplier's own description when the type is "Other"
export const supplierTypeLabel = (s) =>
  s?.supplierType === 'other' && s?.supplierTypeOther ? `Other – ${s.supplierTypeOther}` : SUPPLIER_TYPES[s?.supplierType] || s?.supplierType || '—'

export const facilityTypeLabel = (b) =>
  b?.facilityType === 'other' && b?.facilityTypeOther ? `Other – ${b.facilityTypeOther}` : FACILITY_TYPES[b?.facilityType] || b?.facilityType || ''

export const addressTypeLabel = (a) =>
  a?.type === 'other' && a?.typeOther ? a.typeOther : ADDRESS_TYPES[a?.type] || a?.type || 'Location'

// Time zones offered for a contact's preferred contact time
export const CONTACT_TIME_ZONES = [
  { value: 'Asia/Shanghai', label: 'China (UTC+8)' },
  { value: 'Asia/Hong_Kong', label: 'Hong Kong (UTC+8)' },
  { value: 'Asia/Taipei', label: 'Taiwan (UTC+8)' },
  { value: 'Asia/Kolkata', label: 'India (UTC+5:30)' },
  { value: 'Asia/Ho_Chi_Minh', label: 'Vietnam (UTC+7)' },
  { value: 'Asia/Bangkok', label: 'Thailand (UTC+7)' },
  { value: 'Asia/Kuala_Lumpur', label: 'Malaysia (UTC+8)' },
  { value: 'Asia/Singapore', label: 'Singapore (UTC+8)' },
  { value: 'Asia/Jakarta', label: 'Indonesia – Jakarta (UTC+7)' },
  { value: 'Asia/Seoul', label: 'South Korea (UTC+9)' },
  { value: 'Asia/Tokyo', label: 'Japan (UTC+9)' },
  { value: 'Asia/Dubai', label: 'UAE (UTC+4)' },
  { value: 'Europe/Istanbul', label: 'Turkey (UTC+3)' },
  { value: 'Europe/Berlin', label: 'Central Europe (CET)' },
  { value: 'Europe/London', label: 'United Kingdom (GMT/BST)' },
  { value: 'America/New_York', label: 'US Eastern' },
  { value: 'America/Los_Angeles', label: 'US Pacific' }
]
const TZ_LABEL = Object.fromEntries(CONTACT_TIME_ZONES.map((z) => [z.value, z.label]))

const to12h = (hhmm) => {
  const [h, m] = String(hhmm).split(':').map(Number)
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')} ${h < 12 ? 'am' : 'pm'}`
}

// "9:00 am – 12:00 pm, China (UTC+8)"
export const formatContactTime = (t) =>
  t?.from && t?.to ? `${to12h(t.from)} – ${to12h(t.to)}, ${TZ_LABEL[t.timeZone] || t.timeZone || 'China (UTC+8)'}` : ''

// The contact's local time now, and whether it falls inside their preferred window
export const contactTimeNow = (t, now = new Date()) => {
  if (!t?.from || !t?.to) return null
  try {
    const parts = new Intl.DateTimeFormat('en-GB', { timeZone: t.timeZone || 'Asia/Shanghai', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(now)
    const hh = parts.find((p) => p.type === 'hour').value
    const mm = parts.find((p) => p.type === 'minute').value
    const local = `${hh}:${mm}`
    const inWindow = t.from <= t.to ? local >= t.from && local < t.to : local >= t.from || local < t.to
    return { local: to12h(local), inWindow }
  } catch {
    return null
  }
}

export const LEAD_SOURCES = {
  alibaba: 'Alibaba',
  1688: '1688',
  made_in_china: 'Made-in-China',
  global_sources: 'Global Sources',
  canton_fair: 'Canton Fair',
  trade_show: 'Trade Show',
  referral: 'Referral',
  existing_network: 'Existing Network',
  website: 'Website / Inbound',
  cold_outreach: 'Cold Outreach',
  other: 'Other'
}

export const FACILITY_TYPES = {
  own_factory: 'Own factory',
  leased_factory: 'Leased factory',
  office_only: 'Office only',
  warehouse: 'Warehouse',
  other: 'Other'
}

export const ADDRESS_TYPES = {
  registered_office: 'Registered office',
  factory: 'Factory',
  warehouse: 'Warehouse',
  showroom: 'Showroom',
  other: 'Other'
}

export const CHECK_STATUS = {
  pending: { label: 'Pending', badge: 'bg-gray-100 text-gray-600' },
  passed: { label: 'Passed', badge: 'bg-emerald-100 text-emerald-700' },
  failed: { label: 'Failed', badge: 'bg-red-100 text-red-700' },
  not_applicable: { label: 'N/A', badge: 'bg-slate-100 text-slate-500' }
}

export const DOCUMENT_TYPES = {
  business_licence: 'Business Licence',
  product_certificate: 'Product Certificate',
  test_report: 'Test Report',
  factory_audit: 'Factory Audit',
  inspection_report: 'Inspection Report',
  iso_certificate: 'ISO Certificate',
  export_licence: 'Export Licence',
  agreement: 'Agreement / Contract',
  catalogue: 'Catalogue',
  price_list: 'Price List',
  other: 'Other'
}

export const DOCUMENT_REVIEW = {
  pending: { label: 'Pending review', badge: 'bg-amber-100 text-amber-700' },
  approved: { label: 'Approved', badge: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', badge: 'bg-red-100 text-red-700' }
}

export const CURRENCIES = ['USD', 'CNY', 'INR', 'EUR', 'GBP', 'AED', 'HKD']

// Suppliers quote in Chinese yuan only; the other currencies are listed but not selectable
export const QUOTING_CURRENCY = 'CNY'
export const QUOTING_CURRENCY_OPTIONS = [
  { value: 'CNY', label: 'CNY – Chinese yuan (¥)' },
  ...['USD', 'INR', 'EUR', 'GBP', 'AED', 'HKD'].map((c) => ({ value: c, label: `${c} – not available`, disabled: true }))
]

// Indicative defaults only – staff should confirm the rate used for each quotation.
export const DEFAULT_USD_RATES = { USD: 1, CNY: 0.14, INR: 0.012, EUR: 1.08, GBP: 1.27, AED: 0.272, HKD: 0.128 }

export const INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP']

export const QUOTATION_STATUS = {
  received: { label: 'Received', badge: 'bg-blue-100 text-blue-700' },
  under_review: { label: 'Under Review', badge: 'bg-amber-100 text-amber-700' },
  shortlisted: { label: 'Shortlisted', badge: 'bg-purple-100 text-purple-700' },
  accepted: { label: 'Accepted', badge: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', badge: 'bg-red-100 text-red-700' },
  expired: { label: 'Expired', badge: 'bg-gray-200 text-gray-600' }
}

export const SAMPLE_STATUS = {
  requested: { label: 'Requested', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
  in_transit: { label: 'In Transit', badge: 'bg-amber-100 text-amber-700', dot: 'bg-amber-500' },
  received: { label: 'Received', badge: 'bg-purple-100 text-purple-700', dot: 'bg-purple-500' },
  approved: { label: 'Approved', badge: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' },
  rejected: { label: 'Rejected', badge: 'bg-red-100 text-red-700', dot: 'bg-red-500' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-200 text-gray-600', dot: 'bg-gray-400' }
}

export const INSPECTION_RESULT = {
  pending: { label: 'Pending', badge: 'bg-gray-100 text-gray-600' },
  pass: { label: 'Pass', badge: 'bg-emerald-100 text-emerald-700' },
  conditional: { label: 'Conditional', badge: 'bg-amber-100 text-amber-700' },
  fail: { label: 'Fail', badge: 'bg-red-100 text-red-700' }
}

// Order statuses (the single Order model, shared with the Orders page)
export const ORDER_STATUS = {
  Pending: { label: 'Pending', badge: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  'Order Placed': { label: 'Order Placed', badge: 'bg-gray-100 text-gray-700', dot: 'bg-gray-500' },
  'Under Agreement Signing': { label: 'Agreement Signing', badge: 'bg-indigo-100 text-indigo-700', dot: 'bg-indigo-500' },
  'Under Sample Approval': { label: 'Sample Approval', badge: 'bg-cyan-100 text-cyan-700', dot: 'bg-cyan-500' },
  'Under Production': { label: 'Production', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-500' },
  'Under Manufacturing': { label: 'Manufacturing', badge: 'bg-blue-100 text-blue-700', dot: 'bg-blue-600' },
  'Under Inspection': { label: 'Inspection', badge: 'bg-yellow-100 text-yellow-700', dot: 'bg-yellow-500' },
  'Under Packing': { label: 'Packing', badge: 'bg-orange-100 text-orange-700', dot: 'bg-orange-500' },
  'Transportation to Shipping Port/Airport': { label: 'To Port / Airport', badge: 'bg-purple-100 text-purple-700', dot: 'bg-purple-500' },
  'Under Delivery': { label: 'Under Delivery', badge: 'bg-teal-100 text-teal-700', dot: 'bg-teal-500' },
  Delivered: { label: 'Delivered', badge: 'bg-emerald-100 text-emerald-700', dot: 'bg-emerald-500' }
}

export const ACTIVITY_TYPES = {
  call: { label: 'Call', icon: '📞' },
  email: { label: 'Email', icon: '✉️' },
  meeting: { label: 'Meeting', icon: '👥' },
  wechat: { label: 'WeChat', icon: '💬' },
  whatsapp: { label: 'WhatsApp', icon: '📱' },
  visit: { label: 'Factory Visit', icon: '🏭' },
  note: { label: 'Note', icon: '📝' },
  follow_up: { label: 'Follow-up Task', icon: '⏰' }
}

export const EVALUATION_MEASURES = {
  quality: { label: 'Product quality', hint: 'Sample and inspection results, defect rate, resolution of quality issues' },
  pricing: { label: 'Pricing', hint: 'Competitiveness, price consistency, transparency of additional charges' },
  delivery: { label: 'Delivery', hint: 'On-time delivery against agreed milestones and lead times' },
  communication: { label: 'Communication', hint: 'Response time, clarity and willingness to resolve issues' },
  documentation: { label: 'Documentation', hint: 'Completeness, accuracy and validity of required documents' }
}

// What each 1–5 score means, shown while rating
export const SCORE_LABELS = {
  1: { label: 'Poor', hint: 'Repeated failures; not acceptable' },
  2: { label: 'Below expectations', hint: 'Frequent issues that need follow-up' },
  3: { label: 'Meets expectations', hint: 'Acceptable, with minor issues' },
  4: { label: 'Good', hint: 'Reliable; issues are rare and resolved quickly' },
  5: { label: 'Excellent', hint: 'Consistently outstanding' }
}

// Overall grade for an average score
export const ratingGrade = (v) => {
  if (v === null || v === undefined) return null
  if (v >= 4.5) return { label: 'Excellent', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
  if (v >= 3.5) return { label: 'Good', tone: 'bg-emerald-50 text-emerald-700 ring-emerald-200' }
  if (v >= 2.5) return { label: 'Satisfactory', tone: 'bg-amber-50 text-amber-700 ring-amber-200' }
  if (v >= 1.5) return { label: 'Needs improvement', tone: 'bg-orange-50 text-orange-700 ring-orange-200' }
  return { label: 'Poor', tone: 'bg-red-50 text-red-700 ring-red-200' }
}

export const EVALUATION_RECOMMENDATIONS = {
  preferred: { label: 'Preferred supplier', short: 'Preferred', hint: 'First choice for new orders', badge: 'bg-emerald-100 text-emerald-800', active: 'border-emerald-500 bg-emerald-50 ring-1 ring-emerald-500', dot: 'bg-emerald-500' },
  approved: { label: 'Approved', short: 'Approved', hint: 'Fine to keep ordering from', badge: 'bg-blue-100 text-blue-800', active: 'border-blue-500 bg-blue-50 ring-1 ring-blue-500', dot: 'bg-blue-500' },
  conditional: { label: 'Use with conditions', short: 'Conditional', hint: 'Only with extra checks or an improvement plan', badge: 'bg-amber-100 text-amber-800', active: 'border-amber-500 bg-amber-50 ring-1 ring-amber-500', dot: 'bg-amber-500' },
  not_recommended: { label: 'Not recommended', short: 'Not recommended', hint: 'Avoid for new orders', badge: 'bg-red-100 text-red-800', active: 'border-red-500 bg-red-50 ring-1 ring-red-500', dot: 'bg-red-500' }
}

export const AUDIT_ACTIONS = {
  created: { label: 'Created', color: 'bg-emerald-500' },
  updated: { label: 'Updated', color: 'bg-blue-500' },
  status_changed: { label: 'Status changed', color: 'bg-amber-500' },
  verified: { label: 'Verified', color: 'bg-emerald-600' },
  rejected: { label: 'Rejected', color: 'bg-red-500' },
  verification_updated: { label: 'Verification', color: 'bg-teal-500' },
  archived: { label: 'Archived', color: 'bg-gray-500' },
  restored: { label: 'Restored', color: 'bg-emerald-500' },
  deleted: { label: 'Deleted', color: 'bg-red-600' },
  exported: { label: 'Exported', color: 'bg-slate-500' },
  portal_registered: { label: 'Registered on website', color: 'bg-indigo-500' },
  portal_linked: { label: 'Portal account linked', color: 'bg-indigo-500' },
  submitted_for_review: { label: 'Submitted for review', color: 'bg-amber-500' },
  portal_access_changed: { label: 'Portal access', color: 'bg-slate-500' },
  portal_password_reset: { label: 'Portal password reset', color: 'bg-slate-400' },
  subscription_requested: { label: 'Plan requested', color: 'bg-indigo-400' },
  subscription_activated: { label: 'Plan activated', color: 'bg-indigo-600' },
  subscription_changed: { label: 'Plan changed', color: 'bg-indigo-500' },
  subscription_downgrade_scheduled: { label: 'Downgrade scheduled', color: 'bg-amber-500' },
  subscription_resumed: { label: 'Plan resumed', color: 'bg-indigo-400' },
  subscription_expired: { label: 'Plan ended', color: 'bg-gray-500' },
  subscription_invoice_cancelled: { label: 'Invoice cancelled', color: 'bg-gray-400' },
  subscription_offer_updated: { label: 'Offer changed', color: 'bg-indigo-400' },
  branding_updated: { label: 'Branding updated', color: 'bg-purple-400' },
  product_verified: { label: 'Product verified', color: 'bg-emerald-500' },
  product_rejected: { label: 'Product rejected', color: 'bg-red-500' }
}

export const PRODUCT_VERIFICATION = {
  pending: { label: 'Awaiting verification', badge: 'bg-amber-100 text-amber-800' },
  verified: { label: 'Verified', badge: 'bg-emerald-100 text-emerald-700' },
  rejected: { label: 'Rejected', badge: 'bg-red-100 text-red-700' }
}

/* ---------- subscription plans (prices and features come from the API) ---------- */
export const SUBSCRIPTION_PLANS = {
  free: { label: 'Free', badge: 'bg-gray-100 text-gray-700' },
  basic: { label: 'Basic', badge: 'bg-sky-100 text-sky-800' },
  professional: { label: 'Professional', badge: 'bg-indigo-100 text-indigo-800' },
  enterprise: { label: 'Enterprise', badge: 'bg-amber-100 text-amber-900' }
}

export const PLAN_FILTER_OPTIONS = [
  { value: 'paid', label: 'Any paid plan' },
  { value: 'free', label: 'Free plan' },
  { value: 'basic', label: 'Basic' },
  { value: 'professional', label: 'Professional' },
  { value: 'enterprise', label: 'Enterprise' }
]

export const INVOICE_STATUS = {
  pending: { label: 'Awaiting payment', badge: 'bg-amber-100 text-amber-800' },
  paid: { label: 'Paid', badge: 'bg-emerald-100 text-emerald-700' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-500' }
}

export const INVOICE_KIND = { subscribe: 'New plan', upgrade: 'Upgrade', renewal: 'Renewal', admin: 'Set by team', setup: 'Setup fee' }

export const PAYMENT_METHODS = {
  bank_transfer: 'Bank transfer',
  upi: 'UPI',
  card: 'Card',
  cheque: 'Cheque',
  cash: 'Cash',
  online_gateway: 'Online payment',
  waived: 'Complimentary (no charge)',
  other: 'Other'
}

// The plan a supplier is on right now: a paid plan past its end date counts as Free
export const effectivePlan = (supplier) => {
  const sub = supplier?.subscription || {}
  const paid = ['basic', 'professional', 'enterprise'].includes(sub.plan)
  return paid && sub.currentPeriodEnd && new Date(sub.currentPeriodEnd) > new Date() ? sub.plan : 'free'
}

// Formats supplier plan / invoice amounts. Plans are charged in CNY; older invoices keep their own currency.
const MONEY_LOCALE = { CNY: 'zh-CN', INR: 'en-IN' }
export const fmtINR = (amount, currency = 'CNY') => {
  try {
    return new Intl.NumberFormat(MONEY_LOCALE[currency] || 'en-US', { style: 'currency', currency, maximumFractionDigits: 0 }).format(amount || 0)
  } catch {
    return `${currency} ${Number(amount || 0).toLocaleString()}`
  }
}

// Where a supplier record came from
export const REGISTRATION_CHANNELS = {
  supplier_portal: 'Self-registered (website)',
  admin: 'Added by team',
  portal_access: 'Has portal account'
}

// Label for records (products, documents) a supplier added through the website portal
export const PORTAL_SOURCE_LABEL = 'Supplier (website portal)'

export const SUPPLIER_TYPE_OPTIONS = toOptions(SUPPLIER_TYPES)
export const LEAD_SOURCE_OPTIONS = toOptions(LEAD_SOURCES)
export const FACILITY_TYPE_OPTIONS = toOptions(FACILITY_TYPES)
export const ADDRESS_TYPE_OPTIONS = toOptions(ADDRESS_TYPES)
export const DOCUMENT_TYPE_OPTIONS = toOptions(DOCUMENT_TYPES)

export const CHINA_PROVINCES = [
  'Anhui', 'Beijing', 'Chongqing', 'Fujian', 'Gansu', 'Guangdong', 'Guangxi', 'Guizhou', 'Hainan', 'Hebei',
  'Heilongjiang', 'Henan', 'Hong Kong', 'Hubei', 'Hunan', 'Inner Mongolia', 'Jiangsu', 'Jiangxi', 'Jilin',
  'Liaoning', 'Macau', 'Ningxia', 'Qinghai', 'Shaanxi', 'Shandong', 'Shanghai', 'Shanxi', 'Sichuan', 'Taiwan',
  'Tianjin', 'Tibet', 'Xinjiang', 'Yunnan', 'Zhejiang'
]

/* ---------------- formatting helpers ---------------- */

export const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

export const fmtDateTime = (d) =>
  d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'

export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')

export const fmtMoney = (amount, currency = 'USD', digits = 2) => {
  if (amount === null || amount === undefined || amount === '') return '—'
  const n = Number(amount)
  if (Number.isNaN(n)) return '—'
  return `${currency} ${n.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: Math.max(digits, 4) })}`
}

export const fmtNumber = (n) => (n === null || n === undefined || n === '' ? '—' : Number(n).toLocaleString('en-US'))

export const userName = (u) => (u ? `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || '—' : '—')

export const daysUntil = (d) => {
  if (!d) return null
  const start = new Date(); start.setHours(0, 0, 0, 0)
  const end = new Date(d); end.setHours(0, 0, 0, 0)
  return Math.round((end - start) / 86400000)
}

export const timeAgo = (d) => {
  if (!d) return ''
  const s = Math.floor((Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 604800) return `${Math.floor(s / 86400)}d ago`
  return fmtDate(d)
}

export const fmtFileSize = (b) => {
  if (!b && b !== 0) return ''
  if (b < 1024) return `${b} B`
  if (b < 1048576) return `${(b / 1024).toFixed(0)} KB`
  return `${(b / 1048576).toFixed(1)} MB`
}

export const humanize = (s = '') => String(s).replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())

// Public website, for "view on website" links
export const WEBSITE_URL = (import.meta.env.VITE_WEBSITE_URL || 'https://www.indochinabridge.com').replace(/\/+$/, '')
