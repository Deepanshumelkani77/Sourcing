// Form model for supplier products (Supplier → Products tab and product verification).
// Listing fields mirror the catalogue Product (components/ProductForm.jsx); required fields
// match the server rule in backend/utils/supplierProductFields.js.

export const MOQ_UNITS = ['pcs', 'sets', 'units', 'pairs', 'kg', 'tons', 'meters', 'sq. meters', 'liters', 'rolls', 'boxes', 'cartons', 'pallets', 'containers']

export const BIS_OPTIONS = [
  { value: 'applicable', label: 'Applicable' },
  { value: 'not_applicable', label: 'Not applicable' },
  { value: '', label: 'Not specified' }
]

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
  product: null,
  productName: '',
  category: '',
  subCategory: '',
  modelNumber: '',
  brandName: '',
  shortDescription: '',
  description: '',
  features: [],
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
  incoterm: '',
  portOfLoading: '',
  hsCode: '',
  sampleAvailable: false,
  bisServiceRequested: false,
  sampleCost: '',
  packagingDetails: '',
  warranty: '',
  images: [],
  isPreferred: false,
  notes: '',
  translationZh: EMPTY_ZH
}

// Same rule as the server: "Label: value" lines become label/value pairs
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

// SupplierProduct record -> form state
export const toProductForm = (p = {}) => ({
  ...EMPTY_PRODUCT,
  product: p.product && typeof p.product === 'object' ? p.product : null,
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
  images: arr(p.images).map((i) => ({ url: i.url, publicId: i.publicId })),
  isPreferred: !!p.isPreferred,
  notes: str(p.notes),
  translationZh: {
    ...EMPTY_ZH,
    ...(p.translationZh || {}),
    features: arr(p.translationZh?.features),
    applications: arr(p.translationZh?.applications),
    packageContents: arr(p.translationZh?.packageContents),
    specs: specList(p.translationZh?.specs)
  }
})

const cleanList = (l) => l.map((x) => x.trim()).filter(Boolean)
const cleanSpecs = (l) => l.map((s) => ({ label: s.label.trim(), value: s.value.trim() })).filter((s) => s.label && s.value)

// Form state -> API body
export const toProductBody = (f) => ({
  ...f,
  product: f.product?._id || '',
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

// { field: message } for empty required fields and invalid numbers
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

const slugify = (s) =>
  String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)

/**
 * Supplier product -> catalogue product draft for the admin ProductForm, so the reviewer
 * starts from everything the supplier entered and only polishes the listing.
 */
export const toCatalogueDraft = (item = {}, supplier = {}) => {
  const f = toProductForm(item)
  const moq = f.moq !== '' ? `${f.moq} ${f.moqUnit || ''}`.trim() : ''
  const features = cleanList(f.features)
  const zh = f.translationZh
  const keywords = [...new Set([f.category, f.subCategory, f.brandName, f.modelNumber].map((x) => x.trim()).filter(Boolean))]
  return {
    productName: f.productName,
    slug: slugify(f.productName),
    category: f.category,
    subCategory: f.subCategory,
    shortDescription: f.shortDescription,
    description: f.description,
    images: f.images.map((i) => i.url),
    features,
    specifications: cleanSpecs(f.specs),
    applications: cleanList(f.applications),
    packageContents: cleanList(f.packageContents),
    customization: { available: f.customization, details: f.customizationDetails },
    sourcing: { country: f.countryOfOrigin || supplier.country || 'China', destination: 'India', moq },
    landingPage: { heroTitle: f.productName, heroSubtitle: f.shortDescription, keyBenefits: features.slice(0, 6) },
    enquiry: { enabled: true, buttonText: 'Request a Product' },
    bis: f.bis,
    seo: { metaTitle: f.productName, metaDescription: f.shortDescription.slice(0, 160), keywords },
    status: 'active',
    translations: zh.productName.trim()
      ? [{
          language: 'zh',
          productName: zh.productName,
          category: zh.category,
          subCategory: zh.subCategory,
          shortDescription: zh.shortDescription,
          description: zh.description,
          features: cleanList(zh.features),
          specifications: cleanSpecs(zh.specs),
          applications: cleanList(zh.applications),
          packageContents: cleanList(zh.packageContents),
          customization: { details: zh.customizationDetails },
          sourcing: { country: '中国', destination: '印度', moq },
          landingPage: { heroTitle: zh.productName, heroSubtitle: zh.shortDescription, keyBenefits: cleanList(zh.features).slice(0, 6) },
          enquiry: { buttonText: '' },
          seo: { metaTitle: zh.productName, metaDescription: zh.shortDescription.slice(0, 160), keywords: [] }
        }]
      : []
  }
}
