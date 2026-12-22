// Option lists and labels for the supplier portal.
// Values mirror backend/utils/supplierConstants.js

import { dateText } from './portalText'

export const SUPPLIER_TYPES = {
  manufacturer: 'Manufacturer',
  trading_company: 'Trading company',
  wholesaler: 'Wholesaler',
  agent: 'Agent',
  other: 'Other'
}

// Business type label, using the supplier's own words when they chose "Other"
export const supplierTypeLabel = (s, translate = (x) => x) =>
  s?.supplierType === 'other' && s?.supplierTypeOther ? s.supplierTypeOther : translate(SUPPLIER_TYPES[s?.supplierType] || 'Supplier')

export const addressTypeLabel = (a, translate = (x) => x) =>
  a?.type === 'other' && a?.typeOther ? a.typeOther : translate(ADDRESS_TYPES[a?.type] || 'Location')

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

export const DOCUMENT_TYPES = {
  business_licence: 'Business licence',
  product_certificate: 'Product certificate',
  test_report: 'Test report',
  factory_audit: 'Factory audit',
  iso_certificate: 'ISO certificate',
  export_licence: 'Export licence',
  catalogue: 'Product catalogue',
  price_list: 'Price list',
  inspection_report: 'Inspection report',
  agreement: 'Agreement / contract',
  other: 'Other'
}

// Document type label, using the supplier's own words when they chose "Other"
export const documentTypeLabel = (d, translate = (x) => x) =>
  d?.documentType === 'other' && d?.documentTypeOther ? d.documentTypeOther : translate(DOCUMENT_TYPES[d?.documentType] || 'Document')

export const DOCUMENT_REVIEW = {
  pending: { label: 'Awaiting review', badge: 'bg-amber-50 text-amber-700 ring-amber-200' },
  approved: { label: 'Approved', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  rejected: { label: 'Not accepted', badge: 'bg-red-50 text-red-700 ring-red-200' }
}

// Supplier-facing wording for the verification status
export const PORTAL_STATUS = {
  new: {
    label: 'Registered',
    badge: 'bg-blue-50 text-blue-700 ring-blue-200',
    dot: 'bg-blue-500',
    message: 'Complete your profile and submit it for verification to start receiving sourcing requests.'
  },
  under_review: {
    label: 'Under review',
    badge: 'bg-amber-50 text-amber-700 ring-amber-200',
    dot: 'bg-amber-500',
    message: 'Our sourcing team is reviewing your company details and documents. We may contact you for more information.'
  },
  verified: {
    label: 'Verified supplier',
    badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
    dot: 'bg-emerald-500',
    message: 'Your company is verified. Keep your products, capacity and documents up to date.'
  },
  rejected: {
    label: 'Not approved',
    badge: 'bg-red-50 text-red-700 ring-red-200',
    dot: 'bg-red-500',
    message: 'Your profile was not approved at this time. Update your details and resubmit, or contact our sourcing team.'
  },
  inactive: {
    label: 'Inactive',
    badge: 'bg-gray-100 text-gray-600 ring-gray-200',
    dot: 'bg-gray-400',
    message: 'Your supplier profile is currently inactive. Please contact our sourcing team to reactivate it.'
  }
}

export const CURRENCIES = ['USD', 'CNY', 'INR', 'EUR', 'GBP', 'AED', 'HKD']
// Suppliers quote in Chinese yuan only; the other currencies are listed but not selectable
export const QUOTING_CURRENCY = 'CNY'
export const QUOTING_CURRENCY_OPTIONS = [
  { value: 'CNY', label: 'CNY – Chinese yuan (¥)' },
  ...['USD', 'INR', 'EUR', 'GBP', 'AED', 'HKD'].map((c) => ({ value: c, label: `${c} – not available`, disabled: true }))
]
export const INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP']
export const EMPLOYEE_RANGES = ['1-10', '11-50', '51-200', '201-500', '501-1000', '1000+']
export const MOQ_UNITS = ['pcs', 'sets', 'units', 'kg', 'tons', 'meters', 'rolls', 'cartons', 'containers']

export const CATEGORY_SUGGESTIONS = [
  'Industrial Machinery', 'Packaging Machinery', 'Food Processing Machinery', 'CNC & Machine Tools', 'Construction Machinery',
  'Agricultural Machinery', 'Electrical Equipment', 'Electronics', 'Solar & Renewable Energy', 'Auto Parts', 'Hardware & Tools',
  'Building Materials', 'Furniture', 'Home Appliances', 'Textiles & Garments', 'Chemicals', 'Plastics & Rubber',
  'Medical Equipment', 'Lighting', 'Toys', 'Sports & Outdoor', 'Kitchenware', 'Furniture Hardware', 'Steel & Metals'
]

export const MARKET_SUGGESTIONS = [
  'India', 'Middle East', 'Africa', 'Southeast Asia', 'Europe', 'North America', 'South America', 'Australia', 'Russia & CIS'
]

export const CERTIFICATION_SUGGESTIONS = ['ISO 9001', 'ISO 14001', 'ISO 45001', 'CE', 'RoHS', 'FDA', 'UL', 'BIS', 'SGS', 'BSCI', 'GMP', 'CCC']

export const CHINA_PROVINCES = [
  'Anhui', 'Beijing', 'Chongqing', 'Fujian', 'Gansu', 'Guangdong', 'Guangxi', 'Guizhou', 'Hainan', 'Hebei',
  'Heilongjiang', 'Henan', 'Hong Kong', 'Hubei', 'Hunan', 'Inner Mongolia', 'Jiangsu', 'Jiangxi', 'Jilin',
  'Liaoning', 'Macau', 'Ningxia', 'Qinghai', 'Shaanxi', 'Shandong', 'Shanghai', 'Shanxi', 'Sichuan', 'Taiwan',
  'Tianjin', 'Tibet', 'Xinjiang', 'Yunnan', 'Zhejiang'
]

export const toOptions = (map) => Object.entries(map).map(([value, label]) => ({ value, label }))

export const fmtDate = (d) => (d ? dateText(d) : '—')
export const toInputDate = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
export const fmtFileSize = (b) => {
  if (!b && b !== 0) return ''
  if (b < 1024) return `${b} B`
  if (b < 1048576) return `${Math.round(b / 1024)} KB`
  return `${(b / 1048576).toFixed(1)} MB`
}

export const PASSWORD_RULE = 'At least 8 characters with letters and numbers'
export const passwordError = (pw) => {
  if (!pw || pw.length < 8) return 'Password must be at least 8 characters'
  if (!/[A-Za-z]/.test(pw) || !/[0-9]/.test(pw)) return 'Password must contain letters and numbers'
  return ''
}
