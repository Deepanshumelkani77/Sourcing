import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import {
  apiError, checkDuplicateSupplier, createRecord, createSupplier, getAssignees, getCatalogueCategories, getSupplier, updateSupplier
} from '../../services/supplierApi'
import {
  ADDRESS_TYPES,
  ADDRESS_TYPE_OPTIONS,
  addressTypeLabel,
  CHINA_PROVINCES,
  QUOTING_CURRENCY,
  QUOTING_CURRENCY_OPTIONS,
  FACILITY_TYPE_OPTIONS,
  INCOTERMS,
  LEAD_SOURCE_OPTIONS,
  SUPPLIER_TYPE_OPTIONS,
  fmtMoney,
  fmtNumber,
  userName
} from '../../utils/supplierConstants'
import SupplierProductForm from '../../components/suppliers/SupplierProductForm'
import PortSelect from '../../components/suppliers/PortSelect'
import BulkProductUpload from '../../components/suppliers/BulkProductUpload'
import { adminProductColumns } from '../../utils/productImportColumns'
import { cleanPackaging, emptyPackaging, fromPackaging } from '../../utils/packaging'
import AddressMapPicker from '../../components/suppliers/AddressMapPicker'
import PhoneInput, { isValidPhone } from '../../components/suppliers/PhoneInput'
import ContactTimeField from '../../components/suppliers/ContactTimeField'
import VisitingCardField from '../../components/suppliers/VisitingCardField'
import BusinessLicenceField from '../../components/suppliers/BusinessLicenceField'
import SupplierDocUploader, { uploadQueuedDocuments } from '../../components/suppliers/SupplierDocUploader'
import ProductsTab, { CataloguePicker } from './tabs/ProductsTab'
import {
  Alert, Badge, Button, Card, EmptyState, Field, Icon, Input, PageHeader, PageLoader, Select, TagInput, Textarea, cx, toast, useSupplierPerms
} from '../../components/suppliers/ui'

// Same steps and wording as the supplier portal on the website, plus admin-only controls
const SECTIONS = [
  { key: 'company', label: 'Company & contacts', icon: 'building', hint: 'Company, people and locations' },
  { key: 'capabilities', label: 'Capabilities & terms', icon: 'quote', hint: 'What they make and how they sell' },
  { key: 'products', label: 'Product catalogue', icon: 'box', hint: 'Products they can supply' },
  { key: 'internal', label: 'Internal controls', icon: 'info', hint: 'Owner, lead source and notes' }
]

// Company & contacts and Capabilities & terms show one card at a time, like the supplier portal
const STEPS = {
  company: [{ key: 'info', label: 'Company information' }, { key: 'contacts', label: 'Contact person' }, { key: 'locations', label: 'Factory & other locations' }],
  capabilities: [{ key: 'make', label: 'What they make' }, { key: 'capacity', label: 'Production capacity' }, { key: 'terms', label: 'Commercial terms' }]
}
const stepOfError = (key) => {
  if (key.startsWith('contact.')) return 1
  if (key.startsWith('address.')) return 2
  if (['leadTime', 'validity'].includes(key)) return 2
  return 0
}

const COUNTRY_SUGGESTIONS = ['China', 'Hong Kong', 'Taiwan', 'India', 'Vietnam', 'Thailand', 'Malaysia', 'Indonesia', 'South Korea', 'Japan', 'Turkey', 'United Arab Emirates', 'Germany', 'Italy', 'United States']
const CATEGORY_SUGGESTIONS = [
  'Industrial Machinery', 'Packaging Machinery', 'Food Processing Machinery', 'CNC & Machine Tools', 'Construction Machinery',
  'Agricultural Machinery', 'Electrical Equipment', 'Electronics', 'Solar & Renewable Energy', 'Auto Parts', 'Hardware & Tools',
  'Building Materials', 'Furniture', 'Home Appliances', 'Textiles & Garments', 'Chemicals', 'Plastics & Rubber',
  'Medical Equipment', 'Lighting', 'Toys', 'Sports & Outdoor', 'Kitchenware', 'Furniture Hardware', 'Steel & Metals'
]
const PAYMENT_SUGGESTIONS = ['30% deposit, 70% before shipment', '30% deposit, 70% against B/L copy', '100% T/T in advance', 'L/C at sight']
// Same quick picks as the supplier portal
const MARKET_SUGGESTIONS = ['India', 'Middle East', 'Africa', 'Southeast Asia', 'Europe', 'North America', 'South America', 'Australia', 'Russia & CIS']
const CERT_SUGGESTIONS = ['ISO 9001', 'ISO 14001', 'ISO 45001', 'CE', 'RoHS', 'FDA', 'UL', 'BIS', 'SGS', 'BSCI', 'GMP', 'CCC']

const emptyContactTime = () => ({ from: '', to: '', timeZone: 'Asia/Shanghai' })
const emptyContact = () => ({ name: '', nameChinese: '', visitingCard: null, designation: '', phone: '', whatsapp: '', email: '', wechatId: '', isPrimary: false, notes: '', preferredContactTime: emptyContactTime() })
const emptyAddress = () => ({ type: 'factory', typeOther: '', label: '', address: '', city: '', province: '', country: 'China', postalCode: '', latitude: null, longitude: null, isPrimary: false })

// Fields filled from the map: only the ones the lookup found, so nothing typed is blanked
const fromMap = (picked, keys) => {
  const out = {}
  keys.forEach((k) => {
    if (picked[k] !== undefined && picked[k] !== null && picked[k] !== '') out[k] = picked[k]
  })
  return out
}
const MAIN_MAP_KEYS = ['address', 'city', 'province', 'country', 'latitude', 'longitude']
const LOCATION_MAP_KEYS = [...MAIN_MAP_KEYS, 'postalCode']

const EMPTY = {
  companyName: '',
  companyNameChinese: '',
  supplierType: 'manufacturer',
  supplierTypeOther: '',
  country: 'China',
  province: '',
  city: '',
  address: '',
  latitude: null,
  longitude: null,
  website: '',
  contacts: [{ ...emptyContact(), isPrimary: true }],
  addresses: [],
  business: {
    registeredNameEnglish: '',
    registeredNameChinese: '',
    unifiedSocialCreditCode: '',
    registrationNumber: '',
    registeredCapital: '',
    yearEstablished: '',
    facilityType: '',
    facilityTypeOther: '',
    employeeCount: '',
    exportExperienceYears: '',
    exportMarkets: [],
    certifications: []
  },
  capabilities: {
    categories: [],
    mainProducts: [],
    specifications: '',
    moqNotes: '',
    monthlyCapacity: '',
    packaging: emptyPackaging(),
    oem: false,
    odm: false,
    privateLabel: false,
    customizationNotes: '',
    targetMarkets: []
  },
  commercial: {
    currency: QUOTING_CURRENCY,
    priceNotes: '',
    paymentTerms: '',
    leadTimeDays: '',
    incoterms: [],
    quotationValidityDays: '',
    portsOfLoading: [],
    shippingNotes: ''
  },
  assignedTo: '',
  leadSource: '',
  leadSourceDetails: '',
  tags: [],
  internalNotes: ''
}

// Merge a loaded supplier onto the empty template so every input is controlled
const fromSupplier = (s) => {
  const strip = (obj, tpl) => Object.fromEntries(Object.keys(tpl).map((k) => [k, obj?.[k] ?? tpl[k]]))
  return {
    ...strip(s, EMPTY),
    contacts: (s.contacts || []).map((c) => ({ ...emptyContact(), ...c, preferredContactTime: { ...emptyContactTime(), ...(c.preferredContactTime || {}) } })),
    addresses: (s.addresses || []).map((a) => ({ ...emptyAddress(), ...a })),
    business: strip(s.business, EMPTY.business),
    capabilities: { ...strip(s.capabilities, EMPTY.capabilities), packaging: fromPackaging(s.capabilities?.packaging) },
    commercial: { ...strip(s.commercial, EMPTY.commercial), currency: QUOTING_CURRENCY },
    assignedTo: s.assignedTo?._id || s.assignedTo || ''
  }
}

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
const USCC_RX = /^[0-9A-HJ-NPQRTUWXY]{2}\d{6}[0-9A-HJ-NPQRTUWXY]{10}$/

const validate = (f) => {
  const errors = {}
  if (!f.companyName.trim()) errors.companyName = 'Company name is required'
  if (f.website && !/^(https?:\/\/)?[\w.-]+\.[a-z]{2,}/i.test(f.website.trim())) errors.website = 'Enter a valid website address'
  f.contacts.forEach((c, i) => {
    const hasAny = Object.entries(c).some(([k, v]) => !['isPrimary', '_id', 'preferredContactTime'].includes(k) && String(v || '').trim()) ||
      !!(c.preferredContactTime?.from || c.preferredContactTime?.to)
    if (hasAny && !c.name.trim()) errors[`contact.${i}.name`] = 'Contact name is required'
    if (c.email && !EMAIL_RX.test(c.email.trim())) errors[`contact.${i}.email`] = 'Invalid email'
    if (!isValidPhone(c.phone)) errors[`contact.${i}.phone`] = 'Enter 6–15 digits'
    if (!isValidPhone(c.whatsapp)) errors[`contact.${i}.whatsapp`] = 'Enter 6–15 digits'
    const pt = c.preferredContactTime || {}
    if (!!pt.from !== !!pt.to) errors[`contact.${i}.time`] = 'Choose both the start and end time'
    else if (pt.from && pt.from === pt.to) errors[`contact.${i}.time`] = 'Start and end time must be different'
  })
  f.addresses.forEach((a, i) => {
    if (a.type === 'other' && (a.address.trim() || a.city.trim()) && !String(a.typeOther || '').trim()) errors[`address.${i}.typeOther`] = 'Specify the location type'
  })
  if (f.business.facilityType === 'other' && !String(f.business.facilityTypeOther || '').trim()) errors.facilityOther = 'Describe the facility type'
  const uscc = f.business.unifiedSocialCreditCode.trim().toUpperCase()
  if (uscc && !USCC_RX.test(uscc)) errors.uscc = 'A Unified Social Credit Code has 18 characters (digits and capital letters, no I, O, Z, S or V)'
  const exp = f.business.exportExperienceYears
  if (exp !== '' && (Number(exp) < 0 || Number(exp) > 100)) errors.exportYears = 'Enter between 0 and 100 years'
  const badDays = (d) => d !== '' && Number(d) < 0
  if (badDays(f.commercial.leadTimeDays)) errors.leadTime = 'Enter a valid number of days'
  if (badDays(f.commercial.quotationValidityDays)) errors.validity = 'Enter a valid number of days'
  return errors
}

const sectionOfError = (key) => {
  if (['leadTime', 'validity', 'packaging'].includes(key)) return 'capabilities'
  return 'company'
}

/* ---------- small pieces matching the portal ---------- */
const Toggle = ({ checked, onChange, label, hint }) => (
  <div className={cx('flex items-start gap-3 rounded-xl border p-4 transition', checked ? 'border-red-200 bg-red-50/40' : 'border-gray-200 bg-white')}>
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={cx('relative mt-0.5 inline-flex h-5 w-9 flex-shrink-0 rounded-full transition', checked ? 'bg-[#F41703]' : 'bg-gray-300')}
    >
      <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition-all', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
    <button type="button" onClick={() => onChange(!checked)} className="text-left">
      <span className="block text-sm font-semibold text-gray-800">{label}</span>
      {hint && <span className="block text-xs text-gray-500">{hint}</span>}
    </button>
  </div>
)

const ProvinceField = ({ country, value, onChange }) =>
  country === 'China' ? (
    <Select value={value} onChange={(e) => onChange(e.target.value)} placeholder="Select province" options={CHINA_PROVINCES.includes(value) || !value ? CHINA_PROVINCES : [value, ...CHINA_PROVINCES]} />
  ) : (
    <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder="State / province" />
  )

// Keeps an older free-text value selectable

const SupplierForm = () => {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { user } = useAuth()
  const perms = useSupplierPerms(user, can)

  const [form, setForm] = useState(EMPTY)
  const [initial, setInitial] = useState(EMPTY)
  const [supplierMeta, setSupplierMeta] = useState(null)
  const [section, setSection] = useState('company')
  // Card shown inside a stepped section; any other section change starts at its first card
  const [stepState, setStepState] = useState({ section: 'company', index: 0 })
  const step = stepState.section === section ? stepState.index : 0
  const steps = STEPS[section] || null
  const stepKey = steps ? steps[step].key : null
  const goStep = (index, sec = section) => {
    setSection(sec)
    setStepState({ section: sec, index })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  // New supplier: licence and certificate files are kept here and uploaded right after the supplier is created
  const [licenceQueue, setLicenceQueue] = useState([])
  const [certQueue, setCertQueue] = useState([])
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [assignees, setAssignees] = useState([])
  const [taxonomy, setTaxonomy] = useState({ categories: [], subCategories: [], tree: {} })
  const [duplicates, setDuplicates] = useState([])
  // New supplier: products are kept here and saved right after the supplier is created
  const [products, setProducts] = useState([])
  const [bulkOpen, setBulkOpen] = useState(false)
  const bulkColumns = useMemo(() => adminProductColumns(taxonomy), [taxonomy])
  const [editingProduct, setEditingProduct] = useState(null) // null | { index (null = new), body, link (catalogue product) }

  useEffect(() => {
    getAssignees().then((r) => setAssignees(r.data || [])).catch(() => {})
    getCatalogueCategories().then((r) => setTaxonomy({ categories: [], subCategories: [], tree: {}, ...(r.data || {}) })).catch(() => {})
  }, [])

  useEffect(() => {
    if (!isEdit) {
      const start = { ...EMPTY, assignedTo: user?.id || user?._id || '' }
      setForm(start)
      setInitial(start)
      return
    }
    setLoading(true)
    getSupplier(id)
      .then((res) => {
        if (res.data.isArchived) {
          toast('Archived suppliers are read-only. Restore it first.', 'error')
          navigate(`/suppliers/${id}`, { replace: true })
          return
        }
        const f = fromSupplier(res.data)
        if (!f.contacts.length) f.contacts = [{ ...emptyContact(), isPrimary: true }]
        setForm(f)
        setInitial(f)
        setSupplierMeta(res.data)
      })
      .catch((e) => {
        toast(apiError(e, 'Supplier not found'), 'error')
        navigate('/suppliers/directory', { replace: true })
      })
      .finally(() => setLoading(false))
  }, [id, isEdit, navigate, user?.id, user?._id])

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initial) || products.length > 0 || licenceQueue.length > 0 || certQueue.length > 0, [form, initial, products, licenceQueue, certQueue])

  // Warn before leaving with unsaved changes (browser reload / close)
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  // Errors appear after the first save attempt, then update live as the user types
  const errors = useMemo(() => (showErrors ? validate(form) : {}), [form, showErrors])

  const productTaxonomy = useMemo(
    () => ({ ...taxonomy, categories: [...new Set([...taxonomy.categories, ...form.capabilities.categories, ...CATEGORY_SUGGESTIONS])] }),
    [taxonomy, form.capabilities.categories]
  )

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  // Map picks use the latest form state (the map may stay open while other fields change)
  const pickMain = (picked) => setForm((f) => ({ ...f, ...fromMap(picked, MAIN_MAP_KEYS) }))
  const pickLocation = (index, picked) =>
    setForm((f) => ({ ...f, addresses: f.addresses.map((a, i) => (i === index ? { ...a, ...fromMap(picked, LOCATION_MAP_KEYS) } : a)) }))
  // WhatsApp ticked as "same as phone" keeps following the phone number
  const setContactPhone = (index, phone) =>
    setForm((f) => ({
      ...f,
      contacts: f.contacts.map((c, i) => (i === index ? { ...c, phone, ...(c.whatsapp && c.whatsapp === c.phone ? { whatsapp: phone } : {}) } : c))
    }))
  const clearLocationPin = (index) =>
    setForm((f) => ({ ...f, addresses: f.addresses.map((a, i) => (i === index ? { ...a, latitude: null, longitude: null } : a)) }))
  const setGroup = (group, key, value) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } }))
  const setListItem = (list, index, patch) =>
    setForm((f) => ({ ...f, [list]: f[list].map((item, i) => (i === index ? { ...item, ...patch } : item)) }))
  const setPrimary = (list, index) => setForm((f) => ({ ...f, [list]: f[list].map((item, i) => ({ ...item, isPrimary: i === index })) }))
  const addListItem = (list, item) => setForm((f) => ({ ...f, [list]: [...f[list], { ...item, isPrimary: f[list].length === 0 }] }))
  const removeListItem = (list, index) =>
    setForm((f) => {
      const next = f[list].filter((_, i) => i !== index)
      if (next.length && !next.some((x) => x.isPrimary)) next[0] = { ...next[0], isPrimary: true }
      return { ...f, [list]: next }
    })

  const runDuplicateCheck = async (params) => {
    try {
      const res = await checkDuplicateSupplier({ ...params, excludeId: id })
      setDuplicates((prev) => {
        const map = new Map(prev.map((d) => [d._id, d]))
        res.data.forEach((d) => map.set(d._id, d))
        return [...map.values()]
      })
    } catch {
      /* non-blocking */
    }
  }

  // The body holds only the catalogue product id; keep the whole linked product so the list can show its name
  const saveProduct = (body, certificates = []) => {
    const item = { ...body, certificates, product: body.product ? editingProduct.link || null : null }
    setProducts((list) => (editingProduct.index === null ? [...list, item] : list.map((p, i) => (i === editingProduct.index ? item : p))))
    toast(editingProduct.index === null ? 'Product added to the list' : 'Product updated')
    setEditingProduct(null)
  }

  const handleCancel = () => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return
    navigate(isEdit ? `/suppliers/${id}` : '/suppliers/directory')
  }

  const handleSubmit = async (e) => {
    e?.preventDefault()
    const errs = validate(form)
    setShowErrors(true)
    const keys = Object.keys(errs)
    if (keys.length) {
      goStep(stepOfError(keys[0]), sectionOfError(keys[0]))
      toast('Please fix the highlighted fields', 'error')
      return
    }

    const payload = {
      ...form,
      companyName: form.companyName.trim(),
      supplierTypeOther: form.supplierType === 'other' ? form.supplierTypeOther.trim() : '',
      website: form.website.trim(),
      business: { ...form.business, unifiedSocialCreditCode: form.business.unifiedSocialCreditCode.trim().toUpperCase() },
      capabilities: { ...form.capabilities, packaging: cleanPackaging(form.capabilities.packaging) },
      contacts: form.contacts.filter((c) => c.name.trim()),
      addresses: form.addresses.filter((a) => a.address.trim() || a.city.trim()),
      assignedTo: form.assignedTo || null
    }

    setSaving(true)
    try {
      const res = isEdit ? await updateSupplier(id, payload) : await createSupplier(payload)
      const newId = res.data._id
      let failed = 0
      let docFailed = 0
      if (!isEdit) {
        for (const p of products) {
          const { certificates = [], ...rest } = p
          const body = { ...rest, product: rest.product?._id || '' }
          try {
            const created = await createRecord(newId, 'products', body)
            docFailed += await uploadQueuedDocuments(newId, certificates, created.data?._id)
          } catch {
            failed += 1
          }
        }
        docFailed += await uploadQueuedDocuments(newId, [...licenceQueue, ...certQueue])
      }
      setInitial(form) // clears dirty flag before navigating
      setProducts([])
      setLicenceQueue([])
      setCertQueue([])
      if (docFailed) toast(`${docFailed} document${docFailed > 1 ? 's' : ''} could not be uploaded. Upload ${docFailed > 1 ? 'them' : 'it'} again from the Documents tab.`, 'error')
      if (failed) toast(`Supplier ${res.data.supplierCode} created, but ${failed} product${failed > 1 ? 's' : ''} could not be saved. Add ${failed > 1 ? 'them' : 'it'} again from the Products tab.`, 'error')
      else if (isEdit) toast('Supplier updated')
      else toast(`Supplier ${res.data.supplierCode} created${products.length ? ` with ${products.length} product${products.length > 1 ? 's' : ''}` : ''}`)
      navigate(`/suppliers/${newId}${!isEdit && products.length ? '?tab=products' : ''}`)
    } catch (err) {
      toast(apiError(err, 'Failed to save supplier'), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <PageLoader />

  const sectionErrors = (key) => Object.keys(errors).filter((k) => sectionOfError(k) === key).length
  const sectionIndex = SECTIONS.findIndex((s) => s.key === section)
  const cap = form.capabilities
  const com = form.commercial
  const biz = form.business

  // A light "filled in" check per step, shown as a tick in the step list
  const filled = {
    company: !!(form.companyName.trim() && form.city.trim() && form.contacts.some((c) => c.name.trim())),
    capabilities: !!(cap.categories.length && cap.mainProducts.length),
    products: isEdit ? false : products.length > 0,
    internal: !!(form.assignedTo && form.leadSource)
  }

  return (
    // Not a <form>: the product dialogs open inside this page and have forms of their own,
    // and a form inside a form is ignored by the browser
    <div className="space-y-6 pb-20">
      <PageHeader
        breadcrumb={[
          { label: 'Suppliers', to: '/suppliers' },
          { label: 'Directory', to: '/suppliers/directory' },
          ...(isEdit ? [{ label: supplierMeta?.companyName || 'Supplier', to: `/suppliers/${id}` }, { label: 'Edit' }] : [{ label: 'New supplier' }])
        ]}
        title={isEdit ? `Edit ${supplierMeta?.companyName || 'supplier'}` : 'Add new supplier'}
        subtitle={isEdit ? `${supplierMeta?.supplierCode} · Status and verification are managed from the supplier profile` : 'The same details a supplier fills in on the website portal. Only the company name is required – you can complete the rest later.'}
      />

      {duplicates.length > 0 && (
        <Alert level="warning">
          <span className="font-semibold">Possible duplicate:</span> a supplier with the same name or registration code already exists —{' '}
          {duplicates.map((d, i) => (
            <span key={d._id}>
              {i > 0 && ', '}
              <Link to={`/suppliers/${d._id}`} target="_blank" className="font-semibold underline">
                {d.supplierCode} {d.companyName}{d.isArchived ? ' (archived)' : ''}
              </Link>
            </span>
          ))}
        </Alert>
      )}

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 lg:grid-cols-[250px_minmax(0,1fr)]">
        {/* Step navigation (same layout as the portal) */}
        <nav className="lg:sticky lg:top-6 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-2 shadow-sm lg:flex-col">
            {SECTIONS.map((s) => {
              const errCount = sectionErrors(s.key)
              const active = s.key === section
              return (
                <li key={s.key} className="flex-shrink-0">
                  <button
                    type="button"
                    onClick={() => goStep(0, s.key)}
                    aria-current={active ? 'step' : undefined}
                    className={cx(
                      'flex w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-left transition',
                      active ? 'bg-red-50 text-[#F41703]' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    )}
                  >
                    <Icon name={s.icon} className="h-[18px] w-[18px] flex-shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-sm font-semibold">{s.label}</span>
                      <span className={cx('hidden text-xs lg:block', active ? 'text-red-400' : 'text-gray-400')}>{s.hint}</span>
                    </span>
                    {errCount > 0 ? (
                      <span className="rounded-full bg-red-100 px-1.5 text-[10px] font-bold text-red-700">{errCount}</span>
                    ) : filled[s.key] ? (
                      <span className="flex h-4 w-4 items-center justify-center rounded-full bg-emerald-500 text-white" title="Filled in"><Icon name="check" className="h-2.5 w-2.5" strokeWidth={3} /></span>
                    ) : null}
                    {s.key === 'products' && !isEdit && products.length > 0 && <span className="rounded-full bg-gray-100 px-1.5 text-[10px] font-bold text-gray-600">{products.length}</span>}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <div className="min-w-0 space-y-6">
          {/* ---------------- 1. Company & contacts ---------------- */}
          {section === 'company' && (
            <>
              {stepKey === 'info' && (
              <Card title="Company information" subtitle="Legal company name and main business location. The supplier ID is created automatically on save.">
                <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label="Company name (English)" required error={errors.companyName}>
                    <Input
                      value={form.companyName}
                      onChange={(e) => set('companyName', e.target.value)}
                      onBlur={(e) => e.target.value.trim().length >= 3 && runDuplicateCheck({ name: e.target.value })}
                      placeholder="e.g. Ningbo Bright Lighting Co., Ltd."
                      maxLength={200}
                      autoFocus={!isEdit}
                    />
                  </Field>
                  <Field label="Company name (Chinese)" hint="As shown on the business licence, if applicable">
                    <Input value={form.companyNameChinese} onChange={(e) => set('companyNameChinese', e.target.value)} placeholder="例如：宁波明亮照明有限公司" />
                  </Field>
                  <Field label="Business type">
                    <Select value={form.supplierType} onChange={(e) => set('supplierType', e.target.value)} options={SUPPLIER_TYPE_OPTIONS} />
                  </Field>
                  {form.supplierType === 'other' && (
                    <Field label="Describe business type" hint="e.g. OEM assembler, sourcing office, distributor">
                      <Input value={form.supplierTypeOther} onChange={(e) => set('supplierTypeOther', e.target.value)} maxLength={100} placeholder="What kind of business is this?" />
                    </Field>
                  )}
                  <Field label="Unified Social Credit Code" error={errors.uscc} hint="18-character code on Chinese business licences (统一社会信用代码)">
                    <Input
                      value={biz.unifiedSocialCreditCode}
                      onChange={(e) => setGroup('business', 'unifiedSocialCreditCode', e.target.value.toUpperCase().replace(/\s/g, ''))}
                      onBlur={(e) => e.target.value.trim() && runDuplicateCheck({ uscc: e.target.value.trim().toUpperCase() })}
                      maxLength={18}
                      className="font-mono uppercase"
                    />
                  </Field>
                  <Field label="Company registration number" hint="Business licence or company registration number">
                    <Input value={biz.registrationNumber} onChange={(e) => setGroup('business', 'registrationNumber', e.target.value)} maxLength={60} />
                  </Field>
                  <Field label="Business licence">
                    <BusinessLicenceField
                      key={`lic-${id || 'new'}`}
                      supplierId={id}
                      documentNumber={biz.unifiedSocialCreditCode || biz.registrationNumber}
                      canDelete={perms.remove}
                      {...(isEdit ? {} : { queue: licenceQueue, onQueueChange: setLicenceQueue })}
                    />
                  </Field>
                  <Field label="Facility type">
                    <Select value={biz.facilityType} onChange={(e) => { setGroup('business', 'facilityType', e.target.value); if (e.target.value !== 'other') setGroup('business', 'facilityTypeOther', '') }} placeholder="Select" options={FACILITY_TYPE_OPTIONS} />
                  </Field>
                  {biz.facilityType === 'other' && (
                    <Field label="Specify facility type" required error={errors.facilityOther}>
                      <Input value={biz.facilityTypeOther || ''} onChange={(e) => setGroup('business', 'facilityTypeOther', e.target.value)} maxLength={100} placeholder="e.g. Shared workshop, home workshop" />
                    </Field>
                  )}
                  <Field label="Years of export experience" error={errors.exportYears}>
                    <Input type="number" inputMode="numeric" min={0} max={100} value={biz.exportExperienceYears} onChange={(e) => setGroup('business', 'exportExperienceYears', e.target.value)} />
                  </Field>
                  <Field label="Website" error={errors.website}>
                    <Input value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="www.example.com" inputMode="url" />
                  </Field>
                  <Field label="Markets they export to" className="sm:col-span-2 lg:col-span-3">
                    <TagInput value={biz.exportMarkets} onChange={(v) => setGroup('business', 'exportMarkets', v)} suggestions={MARKET_SUGGESTIONS} chips placeholder="Add a country or region" />
                  </Field>
                  <Field label="Company certifications" className="sm:col-span-2 lg:col-span-3" hint="List them here, then upload the certificate files below.">
                    <TagInput value={biz.certifications} onChange={(v) => setGroup('business', 'certifications', v)} suggestions={CERT_SUGGESTIONS} chips placeholder="e.g. ISO 9001" />
                  </Field>
                  <div className="sm:col-span-2 lg:col-span-3">
                    <p className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Company certificates & licences</p>
                    <p className="mb-3 text-xs text-gray-500">ISO certificates, factory audit reports and export licences. Product certificates go in each product.</p>
                    <SupplierDocUploader
                      key={`cert-${id || 'new'}`}
                      supplierId={id}
                      types={['iso_certificate', 'factory_audit', 'export_licence']}
                      canDelete={perms.remove}
                      text={{ namePlaceholder: 'e.g. ISO 9001:2015 certificate', saveLabel: 'Create supplier' }}
                      {...(isEdit ? {} : { queue: certQueue, onQueueChange: setCertQueue })}
                    />
                  </div>
                  <Field label="Country">
                    <Input value={form.country} list="sf-countries" onChange={(e) => setForm((f) => ({ ...f, country: e.target.value, province: f.country === e.target.value ? f.province : '' }))} />
                  </Field>
                  <Field label="Province / state">
                    <ProvinceField country={form.country} value={form.province} onChange={(v) => set('province', v)} />
                  </Field>
                  <Field label="City">
                    <Input value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="e.g. Ningbo" />
                  </Field>
                  <Field label="Company registered address" className="sm:col-span-2 lg:col-span-3">
                    <Input value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Type the address, or search / click on the map below" />
                    <div className="mt-2">
                      <AddressMapPicker inline latitude={form.latitude} longitude={form.longitude} country={form.country} onPick={pickMain}
                        onClear={() => setForm((f) => ({ ...f, latitude: null, longitude: null }))} />
                    </div>
                  </Field>
                </div>
                <datalist id="sf-countries">{COUNTRY_SUGGESTIONS.map((c) => <option key={c} value={c} />)}</datalist>
              </Card>
              )}

              {stepKey === 'contacts' && (
              <Card
                title="Contact person"
                subtitle="Who our sourcing team talks to. The primary contact is shown in the directory and receives all requests."
                actions={<Button size="sm" variant="secondary" icon="plus" onClick={() => addListItem('contacts', emptyContact())}>Add contact</Button>}
              >
                {form.contacts.length === 0 && <p className="text-sm text-gray-500">No contacts yet.</p>}
                <div className="space-y-4">
                  {form.contacts.map((c, i) => (
                    <div key={c._id || `new-${i}`} className={cx('rounded-xl border p-4', c.isPrimary ? 'border-red-200 bg-red-50/40' : 'border-gray-200')}>
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <p className="text-sm font-semibold text-gray-800">
                          {c.name || `Contact ${i + 1}`}
                          {c.isPrimary && <span className="ml-2 rounded bg-[#F41703] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">Primary</span>}
                        </p>
                        <div className="flex gap-1">
                          {!c.isPrimary && <Button variant="ghost" size="sm" onClick={() => setPrimary('contacts', i)}>Make primary</Button>}
                          {form.contacts.length > 1 && (
                            <button type="button" onClick={() => removeListItem('contacts', i)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Remove contact" aria-label={`Remove ${c.name || 'contact'}`}>
                              <Icon name="trash" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label="Full name" required error={errors[`contact.${i}.name`]}>
                          <Input value={c.name} onChange={(e) => setListItem('contacts', i, { name: e.target.value })} />
                        </Field>
                        <Field label="Full name (Chinese)">
                          <Input value={c.nameChinese || ''} onChange={(e) => setListItem('contacts', i, { nameChinese: e.target.value })} placeholder="例如：李伟" maxLength={100} />
                        </Field>
                        <Field label="Job title">
                          <Input value={c.designation} onChange={(e) => setListItem('contacts', i, { designation: e.target.value })} placeholder="e.g. Sales Manager" />
                        </Field>
                        <Field label="Email" error={errors[`contact.${i}.email`]}>
                          <Input type="email" value={c.email} onChange={(e) => setListItem('contacts', i, { email: e.target.value })} />
                        </Field>
                        <Field label="Phone" error={errors[`contact.${i}.phone`]}>
                          <PhoneInput value={c.phone} onChange={(val) => setContactPhone(i, val)} placeholder="Phone number" ariaLabel="Phone" />
                        </Field>
                        <Field label="WeChat ID">
                          <Input value={c.wechatId} onChange={(e) => setListItem('contacts', i, { wechatId: e.target.value })} />
                        </Field>
                        <Field label="WhatsApp" error={errors[`contact.${i}.whatsapp`]}>
                          <PhoneInput key={c.phone && c.whatsapp === c.phone ? 'same' : 'own'} value={c.whatsapp} disabled={!!c.phone && c.whatsapp === c.phone}
                            onChange={(val) => setListItem('contacts', i, { whatsapp: val })} placeholder="WhatsApp number" ariaLabel="WhatsApp" />
                          <label className={cx('mt-1.5 inline-flex items-center gap-2 text-xs', c.phone ? 'cursor-pointer text-gray-600' : 'cursor-not-allowed text-gray-400')}>
                            <input type="checkbox" className="h-3.5 w-3.5 rounded border-gray-300 accent-[#F41703]" checked={!!c.phone && c.whatsapp === c.phone} disabled={!c.phone}
                              onChange={(e) => setListItem('contacts', i, { whatsapp: e.target.checked ? c.phone : '' })} />
                            Same as phone number
                          </label>
                        </Field>
                        <Field label="Visiting card" className="sm:col-span-2">
                          <VisitingCardField value={c.visitingCard} onChange={(card) => setListItem('contacts', i, { visitingCard: card })} />
                        </Field>
                        <Field label="Preferred time to contact" error={errors[`contact.${i}.time`]} className="sm:col-span-2 lg:col-span-3">
                          <ContactTimeField value={c.preferredContactTime} onChange={(t) => setListItem('contacts', i, { preferredContactTime: t })} />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>
              )}

              {stepKey === 'locations' && (
              <Card
                title="Factory & other locations"
                subtitle="Factory, warehouse or showroom if they differ from the company address."
                actions={<Button size="sm" variant="secondary" icon="plus" onClick={() => addListItem('addresses', emptyAddress())}>Add location</Button>}
              >
                {form.addresses.length === 0 ? (
                  <p className="text-sm text-gray-500">No additional locations added.</p>
                ) : (
                  <div className="space-y-4">
                    {form.addresses.map((a, i) => (
                      <div key={a._id || `new-${i}`} className="rounded-xl border border-gray-200 p-4">
                        <div className="mb-3 flex items-center justify-between">
                          <p className="text-sm font-semibold text-gray-800">{addressTypeLabel(a)}{a.label ? ` – ${a.label}` : ''}</p>
                          <button type="button" onClick={() => removeListItem('addresses', i)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Remove location" aria-label="Remove location">
                            <Icon name="trash" />
                          </button>
                        </div>
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                          <Field label="Type"><Select value={a.type} onChange={(e) => setListItem('addresses', i, { type: e.target.value, ...(e.target.value !== 'other' && { typeOther: '' }) })} options={ADDRESS_TYPE_OPTIONS} /></Field>
                          {a.type === 'other' && (
                            <Field label="Specify location type" required error={errors[`address.${i}.typeOther`]}>
                              <Input value={a.typeOther || ''} onChange={(e) => setListItem('addresses', i, { typeOther: e.target.value })} maxLength={100} placeholder="e.g. R&D centre, sample room" />
                            </Field>
                          )}
                          <Field label="Label"><Input value={a.label} onChange={(e) => setListItem('addresses', i, { label: e.target.value })} placeholder="e.g. Plant 2" /></Field>
                          <Field label="Country"><Input value={a.country} list="sf-countries" onChange={(e) => setListItem('addresses', i, { country: e.target.value, province: '' })} /></Field>
                          <Field label="Province / state"><ProvinceField country={a.country} value={a.province} onChange={(v) => setListItem('addresses', i, { province: v })} /></Field>
                          <Field label="City"><Input value={a.city} onChange={(e) => setListItem('addresses', i, { city: e.target.value })} /></Field>
                          <Field label="Postal code"><Input value={a.postalCode} onChange={(e) => setListItem('addresses', i, { postalCode: e.target.value })} /></Field>
                          <Field label="Address" className="sm:col-span-2 lg:col-span-3">
                            <Input value={a.address} onChange={(e) => setListItem('addresses', i, { address: e.target.value })} placeholder="Type the address, or search / click on the map below" />
                            <div className="mt-2">
                              <AddressMapPicker inline latitude={a.latitude} longitude={a.longitude} country={a.country} onPick={(picked) => pickLocation(i, picked)} onClear={() => clearLocationPin(i)} />
                            </div>
                          </Field>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </Card>
              )}
            </>
          )}

          {/* ---------------- 3. Capabilities & terms ---------------- */}
          {section === 'capabilities' && (
            <>
              {stepKey === 'make' && (
              <Card title="What they make" subtitle="Product categories and main products are used to match the supplier with sourcing requests.">
                <div className="space-y-5">
                  <Field label="Product categories">
                    <TagInput value={cap.categories} onChange={(v) => setGroup('capabilities', 'categories', v)} suggestions={CATEGORY_SUGGESTIONS} chips placeholder="e.g. Packaging Machinery" />
                  </Field>
                  <Field label="Main products" hint="Press Enter after each product">
                    <TagInput value={cap.mainProducts} onChange={(v) => setGroup('capabilities', 'mainProducts', v)} placeholder="e.g. Automatic filling machine" />
                  </Field>
                </div>
              </Card>
              )}

              {stepKey === 'capacity' && (
              <Card title="Production capacity">
                <div className="grid gap-3 sm:grid-cols-3">
                  <Toggle checked={cap.oem} onChange={(v) => setGroup('capabilities', 'oem', v)} label="OEM" hint="Build to the buyer's design" />
                  <Toggle checked={cap.odm} onChange={(v) => setGroup('capabilities', 'odm', v)} label="ODM" hint="Their design, buyer's brand" />
                  <Toggle checked={cap.privateLabel} onChange={(v) => setGroup('capabilities', 'privateLabel', v)} label="Private label" hint="Custom logo and packaging" />
                </div>
                <Field label="Customization notes" className="mt-5">
                  <Textarea value={cap.customizationNotes} onChange={(e) => setGroup('capabilities', 'customizationNotes', e.target.value)} placeholder="Voltage, colours, packaging, branding options..." />
                </Field>
                <Field label="Target markets" className="mt-5">
                  <TagInput value={cap.targetMarkets} onChange={(v) => setGroup('capabilities', 'targetMarkets', v)} suggestions={MARKET_SUGGESTIONS} placeholder="Where would they like to sell?" />
                </Field>
              </Card>
              )}

              {stepKey === 'terms' && (
              <Card title="Commercial terms" subtitle="Indicative terms. Product-specific offers are recorded as quotations.">
                <div className="grid gap-5 sm:grid-cols-3">
                  <Field label="Quoting currency">
                    <Select value={com.currency} onChange={(e) => setGroup('commercial', 'currency', e.target.value)} options={QUOTING_CURRENCY_OPTIONS} />
                  </Field>
                  <Field label="Typical lead time (days)" error={errors.leadTime} hint="From deposit to ready for shipment">
                    <Input type="number" inputMode="numeric" min={0} value={com.leadTimeDays} onChange={(e) => setGroup('commercial', 'leadTimeDays', e.target.value)} />
                  </Field>
                  <Field label="Quotation validity (days)" error={errors.validity}>
                    <Input type="number" inputMode="numeric" min={0} value={com.quotationValidityDays} onChange={(e) => setGroup('commercial', 'quotationValidityDays', e.target.value)} />
                  </Field>
                  <Field label="Payment terms" className="sm:col-span-3">
                    <Input value={com.paymentTerms} onChange={(e) => setGroup('commercial', 'paymentTerms', e.target.value)} list="sf-payment-terms" placeholder="e.g. 30% deposit, 70% before shipment" />
                  </Field>
                  <datalist id="sf-payment-terms">{PAYMENT_SUGGESTIONS.map((p) => <option key={p} value={p} />)}</datalist>
                </div>
                <Field label="Incoterms they can offer" className="mt-5">
                  <div className="flex flex-wrap gap-2">
                    {INCOTERMS.map((t) => {
                      const on = com.incoterms.includes(t)
                      return (
                        <button
                          type="button"
                          key={t}
                          aria-pressed={on}
                          onClick={() => setGroup('commercial', 'incoterms', on ? com.incoterms.filter((x) => x !== t) : [...com.incoterms, t])}
                          className={cx('rounded-lg border px-3 py-1.5 text-xs font-bold transition', on ? 'border-[#F41703] bg-[#F41703] text-white' : 'border-gray-300 text-gray-600 hover:border-gray-400')}
                        >
                          {t}
                        </button>
                      )
                    })}
                  </div>
                </Field>
                <Field label="Ports of loading" className="mt-5">
                  <PortSelect value={com.portsOfLoading} onChange={(v) => setGroup('commercial', 'portsOfLoading', v)} />
                </Field>
                <div className="mt-5 grid gap-5 sm:grid-cols-2">
                  <Field label="Pricing notes">
                    <Textarea value={com.priceNotes} onChange={(e) => setGroup('commercial', 'priceNotes', e.target.value)} placeholder="Volume discounts, price validity, what's included..." />
                  </Field>
                  <Field label="Packing & shipping notes">
                    <Textarea value={com.shippingNotes} onChange={(e) => setGroup('commercial', 'shippingNotes', e.target.value)} placeholder="Export packing, container loading, sea / air options..." />
                  </Field>
                </div>
              </Card>
              )}
            </>
          )}

          {/* ---------------- 4. Product catalogue ---------------- */}
          {section === 'products' && isEdit && supplierMeta && (
            <>
              <Alert level="info">Products are saved as soon as you add or change them here – they don't wait for "Save changes".</Alert>
              <ProductsTab supplier={supplierMeta} perms={perms} readOnly={false} />
            </>
          )}

          {section === 'products' && !isEdit && (
            <Card
              title="Product catalogue"
              subtitle="Add the products this supplier can supply, with the same details a supplier enters on the website. They are saved together with the supplier."
              actions={(
                <div className="flex flex-wrap gap-2">
                  <Button size="sm" variant="secondary" icon="upload" onClick={() => setBulkOpen(true)}>Bulk upload</Button>
                  <Button size="sm" icon="plus" onClick={() => setEditingProduct({ index: null, body: null, link: null })}>Add product</Button>
                </div>
              )}
              noBody
            >
              {products.length === 0 ? (
                <EmptyState
                  icon="box"
                  title="No products yet"
                  message="Optional. You can also add products later from the supplier's Products tab."
                  action={<Button size="sm" icon="plus" onClick={() => setEditingProduct({ index: null, body: null, link: null })}>Add first product</Button>}
                />
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                      <tr>
                        <th className="px-5 py-3">Product</th>
                        <th className="px-4 py-3">MOQ</th>
                        <th className="px-4 py-3">Capacity</th>
                        <th className="px-4 py-3">Lead time</th>
                        <th className="px-4 py-3">Indicative price</th>
                        <th className="px-5 py-3 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {products.map((p, i) => (
                        <tr key={i} className="align-top hover:bg-gray-50">
                          <td className="px-5 py-3">
                            <div className="flex gap-3">
                              <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                                {p.images?.[0]?.url ? <img src={p.images[0].url} alt="" className="h-full w-full object-cover" /> : <Icon name="box" className="h-5 w-5 text-gray-300" />}
                              </div>
                              <div className="min-w-0">
                                <p className="font-semibold text-gray-900">{p.productName}</p>
                                <div className="mt-1 flex flex-wrap gap-1.5">
                                  {p.category && <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700">{[p.category, p.subCategory].filter(Boolean).join(' › ')}</span>}
                                  {p.customization && <span className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">Customizable</span>}
                                  {p.product?.productName && <Badge className="bg-emerald-50 text-emerald-700"><Icon name="link" className="h-3 w-3" /> {p.product.productName}</Badge>}
                                </div>
                                {p.shortDescription && <p className="mt-1 max-w-md text-xs text-gray-500 line-clamp-2">{p.shortDescription}</p>}
                              </div>
                            </div>
                          </td>
                          <td className="whitespace-nowrap px-4 py-3 text-gray-700">{p.moq !== null && p.moq !== '' && p.moq !== undefined ? `${fmtNumber(p.moq)} ${p.moqUnit || ''}` : '—'}</td>
                          <td className="px-4 py-3 text-gray-700">{p.monthlyCapacity || '—'}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-gray-700">{p.leadTimeDays !== null && p.leadTimeDays !== '' && p.leadTimeDays !== undefined ? `${p.leadTimeDays} days` : '—'}</td>
                          <td className="whitespace-nowrap px-4 py-3 text-gray-700">{p.indicativePrice !== null && p.indicativePrice !== '' && p.indicativePrice !== undefined ? fmtMoney(p.indicativePrice, p.currency) : '—'}</td>
                          <td className="whitespace-nowrap px-5 py-3 text-right font-medium">
                            <button type="button" onClick={() => setEditingProduct({ index: i, body: p, link: p.product || null })} className="mr-3 text-blue-600 hover:text-blue-900">Edit</button>
                            <button type="button" onClick={() => window.confirm(`Remove ${p.productName}?`) && setProducts((list) => list.filter((_, j) => j !== i))} className="text-red-600 hover:text-red-800">Remove</button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}
          {!isEdit && (
            <BulkProductUpload
              open={bulkOpen}
              onClose={() => setBulkOpen(false)}
              columns={bulkColumns}
              existing={products}
              categories={taxonomy.categories}
              maxRows={500}
              submit={async (rows) => {
                setProducts((list) => [...list, ...rows.map((r) => ({ ...r.body, product: null }))])
                return { created: rows.length, skipped: 0, errors: [] }
              }}
              templateName="new-supplier-product-upload"
            />
          )}

          {/* ---------------- 5. Internal controls ---------------- */}
          {section === 'internal' && (
            <Card title="Internal controls" subtitle="Visible only inside the admin panel">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Assigned employee" hint="Owner responsible for this supplier relationship">
                  <Select value={form.assignedTo} onChange={(e) => set('assignedTo', e.target.value)} placeholder="Unassigned">
                    {assignees.map((a) => <option key={a._id} value={a._id}>{userName(a)}{a.department ? ` · ${a.department}` : ''}</option>)}
                  </Select>
                </Field>
                <Field label="Source of lead">
                  <Select value={form.leadSource} onChange={(e) => set('leadSource', e.target.value)} placeholder="Not specified" options={LEAD_SOURCE_OPTIONS} />
                </Field>
                <Field label="Lead source details" className="sm:col-span-2">
                  <Input value={form.leadSourceDetails} onChange={(e) => set('leadSourceDetails', e.target.value)} placeholder="e.g. Canton Fair 2026 Phase 1, booth 11.2 C15" />
                </Field>
                <Field label="Tags" className="sm:col-span-2">
                  <TagInput value={form.tags} onChange={(v) => set('tags', v)} placeholder="e.g. priority, backup supplier" />
                </Field>
                <Field label="Internal notes" className="sm:col-span-2">
                  <Textarea rows={4} value={form.internalNotes} onChange={(e) => set('internalNotes', e.target.value)} placeholder="Anything the team should know about this supplier" />
                </Field>
              </div>
              <div className="mt-4">
                <Alert level="info">
                  New suppliers start as <b>New</b>. Status changes, verification checks, documents, quotations and follow-ups are managed from the supplier profile after saving, so every decision is recorded in the audit history.
                </Alert>
              </div>
            </Card>
          )}

          {/* Back / next: through the cards of a stepped section, then on to the next section */}
          <div className="flex items-center justify-between gap-3">
            <Button
              variant="ghost"
              icon="back"
              disabled={sectionIndex === 0 && step === 0}
              onClick={() => {
                if (steps && step > 0) return goStep(step - 1)
                const prev = SECTIONS[sectionIndex - 1].key
                goStep(STEPS[prev] ? STEPS[prev].length - 1 : 0, prev)
              }}
            >
              Back
            </Button>
            {steps && <span className="text-xs font-medium text-gray-500">Step {step + 1} of {steps.length} · {steps[step].label}</span>}
            {steps && step < steps.length - 1 ? (
              <Button variant="secondary" onClick={() => goStep(step + 1)}>
                Next: {steps[step + 1].label}
                <Icon name="chevronRight" />
              </Button>
            ) : sectionIndex < SECTIONS.length - 1 ? (
              <Button variant="secondary" onClick={() => goStep(0, SECTIONS[sectionIndex + 1].key)}>
                Next: {SECTIONS[sectionIndex + 1].label}
                <Icon name="chevronRight" />
              </Button>
            ) : <span />}
          </div>
        </div>
      </div>

      {!isEdit && (
        <SupplierProductForm
          open={editingProduct !== null}
          initial={editingProduct?.body ? { ...editingProduct.body, _id: `draft-${editingProduct.index}` } : null}
          supplierName={form.companyName || 'New supplier'}
          taxonomy={productTaxonomy}
          saving={false}
          onSave={saveProduct}
          onClose={() => setEditingProduct(null)}
          renderLink={(value, onChange) => (
            <CataloguePicker
              value={value}
              onChange={(p) => { setEditingProduct((e) => (e ? { ...e, link: p } : e)); onChange(p) }}
            />
          )}
        />
      )}

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 px-6 py-3 backdrop-blur lg:left-[260px]">
        <div className="flex items-center justify-between gap-3">
          <p className="hidden text-sm text-gray-500 sm:block">
            {dirty ? 'You have unsaved changes' : isEdit ? 'No changes yet' : 'Fill in what you know – everything except the name is optional'}
            {!isEdit && products.length > 0 && ` · ${products.length} product${products.length > 1 ? 's' : ''} will be added`}
          </p>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={handleCancel}>Cancel</Button>
            <Button icon="check" onClick={handleSubmit} loading={saving} disabled={isEdit && JSON.stringify(form) === JSON.stringify(initial)}>{isEdit ? 'Save changes' : 'Create supplier'}</Button>
          </div>
        </div>
      </div>
    </div>
  )
}

export default SupplierForm
