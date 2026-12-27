// Form model for the supplier portal product form. Listing fields mirror the website
// catalogue product; required fields match backend/utils/supplierProductFields.js.

// key -> [label, form section]
export const REQUIRED = {
  productName: ['Product name', 'basic'],
  category: ['Category', 'basic'],
  subCategory: ['Sub category', 'basic'],
  shortDescription: ['Short description', 'basic'],
  moq: ['MOQ', 'supply'],
  moqUnit: ['MOQ unit', 'supply'],
  monthlyCapacity: ['Monthly capacity', 'supply'],
  leadTimeDays: ['Lead time', 'supply']
}

export const BIS_OPTIONS = [
  { value: 'applicable', label: 'Applicable' },
  { value: 'not_applicable', label: 'Not applicable' },
  { value: '', label: 'Not sure / not specified' }
]

const EMPTY_ZH = {
  productName: '',
  category: '',
  subCategory: '',
  shortDescription: '',
  description: '',
  features: [],
  applications: [],
  packageContents: [],
  specs: [],
  customizationDetails: ''
}

export const EMPTY_PRODUCT = {
  productName: '',
  category: '',
  subCategory: '',
  modelNumber: '',
  brandName: '',
  shortDescription: '',
  description: '',
  features: [''],
  applications: [],
  packageContents: [],
  specs: [],
  customization: false,
  customizationDetails: '',
  countryOfOrigin: '',
  bis: { status: '', standard: '', licenseNumber: '', note: '' },
  moq: '',
  moqUnit: 'pcs',
  monthlyCapacity: '',
  leadTimeDays: '',
  indicativePrice: '',
  currency: 'USD',
  incoterm: 'FOB',
  portOfLoading: '',
  hsCode: '',
  sampleAvailable: false,
  bisServiceRequested: false,
  sampleCost: '',
  packagingDetails: '',
  warranty: '',
  isFeatured: false,
  notes: '',
  translationZh: EMPTY_ZH
}

// "Label: value" lines become label/value pairs (same rule as the server)
export const parseSpecs = (text) =>
  String(text || '')
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([^:：]{1,60})[:：]\s*(.+)$/)
      return m ? { label: m[1].trim(), value: m[2].trim() } : { label: 'Specification', value: line }
    })

const str = (v) => (v === null || v === undefined ? '' : String(v))
const arr = (v) => (Array.isArray(v) ? [...v] : [])
const specList = (v) => arr(v).map((s) => ({ label: s?.label || '', value: s?.value || '' }))

export const toProductForm = (p, defaults = {}) => {
  if (!p) return { ...EMPTY_PRODUCT, ...defaults }
  return {
    ...EMPTY_PRODUCT,
    productName: str(p.productName),
    category: str(p.category),
    subCategory: str(p.subCategory),
    modelNumber: str(p.modelNumber),
    brandName: str(p.brandName),
    shortDescription: str(p.shortDescription),
    description: str(p.description),
    features: arr(p.features),
    applications: arr(p.applications),
    packageContents: arr(p.packageContents),
    specs: p.specs?.length ? specList(p.specs) : parseSpecs(p.specifications),
    customization: !!p.customization,
    customizationDetails: str(p.customizationDetails),
    countryOfOrigin: str(p.countryOfOrigin),
    bis: { ...EMPTY_PRODUCT.bis, ...(p.bis || {}) },
    moq: str(p.moq),
    moqUnit: p.moqUnit || 'pcs',
    monthlyCapacity: str(p.monthlyCapacity),
    leadTimeDays: str(p.leadTimeDays),
    indicativePrice: str(p.indicativePrice),
    currency: p.currency || 'USD',
    incoterm: str(p.incoterm),
    portOfLoading: str(p.portOfLoading),
    hsCode: str(p.hsCode),
    sampleAvailable: !!p.sampleAvailable,
    bisServiceRequested: !!p.bisServiceRequested,
    sampleCost: str(p.sampleCost),
    packagingDetails: str(p.packagingDetails),
    warranty: str(p.warranty),
    isFeatured: !!p.isFeatured,
    notes: str(p.notes),
    translationZh: {
      ...EMPTY_ZH,
      ...(p.translationZh || {}),
      features: arr(p.translationZh?.features),
      applications: arr(p.translationZh?.applications),
      packageContents: arr(p.translationZh?.packageContents),
      specs: specList(p.translationZh?.specs)
    }
  }
}

const cleanList = (l) => l.map((x) => x.trim()).filter(Boolean)
const cleanSpecs = (l) => l.map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label && s.value)

export const toProductBody = (f) => ({
  ...f,
  features: cleanList(f.features),
  applications: cleanList(f.applications),
  packageContents: cleanList(f.packageContents),
  specs: cleanSpecs(f.specs),
  translationZh: {
    ...f.translationZh,
    features: cleanList(f.translationZh.features),
    applications: cleanList(f.translationZh.applications),
    packageContents: cleanList(f.translationZh.packageContents),
    specs: cleanSpecs(f.translationZh.specs)
  }
})

export const validateProduct = (f) => {
  const errors = {}
  Object.entries(REQUIRED).forEach(([k, [label]]) => {
    if (!String(f[k] ?? '').trim()) errors[k] = `${label} is required`
  })
  ;[['moq', 'MOQ'], ['leadTimeDays', 'Lead time'], ['indicativePrice', 'Price'], ['sampleCost', 'Sample cost']].forEach(([k, label]) => {
    const v = String(f[k] ?? '').trim()
    if (v && (Number.isNaN(Number(v)) || Number(v) < 0)) errors[k] = `${label} must be a positive number`
  })
  // The IS number can be left for our team when the supplier asks for the BIS service
  if (f.bis?.status === 'applicable' && !f.bisServiceRequested && !f.bis.standard.trim()) errors.bisStandard = 'Enter the Indian Standard (IS) number'
  return errors
}

export const sectionOf = (field) => (REQUIRED[field] ? REQUIRED[field][1] : field === 'bisStandard' ? 'compliance' : 'supply')
