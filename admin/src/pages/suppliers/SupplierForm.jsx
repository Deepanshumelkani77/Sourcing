import React, { useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { apiError, checkDuplicateSupplier, createSupplier, getAssignees, getSupplier, getSupplierFilters, updateSupplier } from '../../services/supplierApi'
import {
  ADDRESS_TYPE_OPTIONS,
  CHINA_PROVINCES,
  CURRENCIES,
  FACILITY_TYPE_OPTIONS,
  INCOTERMS,
  LEAD_SOURCE_OPTIONS,
  SUPPLIER_TYPE_OPTIONS,
  userName
} from '../../utils/supplierConstants'
import { Alert, Button, Card, Checkbox, Field, Icon, Input, PageHeader, PageLoader, Select, TagInput, Textarea, cx, toast } from '../../components/suppliers/ui'

const SECTIONS = [
  { key: 'basic', label: 'Basic information', icon: 'building', hint: 'Company name, type and location' },
  { key: 'contacts', label: 'Contacts & addresses', icon: 'users', hint: 'People and business addresses' },
  { key: 'business', label: 'Business details', icon: 'shield', hint: 'Registration and company profile' },
  { key: 'capabilities', label: 'Product capabilities', icon: 'box', hint: 'Categories, products and capacity' },
  { key: 'commercial', label: 'Commercial terms', icon: 'quote', hint: 'Currency, payment and shipping' },
  { key: 'internal', label: 'Internal controls', icon: 'info', hint: 'Owner, lead source and notes' }
]

const PORT_SUGGESTIONS = ['Shanghai', 'Ningbo', 'Shenzhen', 'Yantian', 'Guangzhou', 'Qingdao', 'Xiamen', 'Tianjin', 'Dalian', 'Hong Kong']
const MARKET_SUGGESTIONS = ['India', 'UAE', 'Saudi Arabia', 'USA', 'European Union', 'United Kingdom', 'Southeast Asia', 'Africa', 'Australia', 'Latin America']
const CERT_SUGGESTIONS = ['ISO 9001', 'ISO 14001', 'CE', 'RoHS', 'FCC', 'UL', 'BIS', 'BSCI', 'SGS', 'FDA', 'REACH']

const emptyContact = () => ({ name: '', designation: '', phone: '', whatsapp: '', email: '', wechatId: '', isPrimary: false, notes: '' })
const emptyAddress = () => ({ type: 'factory', label: '', address: '', city: '', province: '', country: 'China', postalCode: '', isPrimary: false })

const EMPTY = {
  companyName: '',
  companyNameChinese: '',
  supplierType: 'manufacturer',
  country: 'China',
  province: '',
  city: '',
  address: '',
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
    oem: false,
    odm: false,
    privateLabel: false,
    customizationNotes: '',
    targetMarkets: []
  },
  commercial: {
    currency: 'USD',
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
    contacts: (s.contacts || []).map((c) => ({ ...emptyContact(), ...c })),
    addresses: (s.addresses || []).map((a) => ({ ...emptyAddress(), ...a })),
    business: strip(s.business, EMPTY.business),
    capabilities: strip(s.capabilities, EMPTY.capabilities),
    commercial: strip(s.commercial, EMPTY.commercial),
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
    const hasAny = Object.entries(c).some(([k, v]) => !['isPrimary', '_id'].includes(k) && String(v || '').trim())
    if (hasAny && !c.name.trim()) errors[`contact.${i}.name`] = 'Contact name is required'
    if (c.email && !EMAIL_RX.test(c.email.trim())) errors[`contact.${i}.email`] = 'Invalid email'
  })
  const uscc = f.business.unifiedSocialCreditCode.trim().toUpperCase()
  if (uscc && !USCC_RX.test(uscc)) errors.uscc = 'A Unified Social Credit Code has 18 characters (digits and capital letters, no I, O, Z, S or V)'
  const year = f.business.yearEstablished
  if (year !== '' && (Number(year) < 1800 || Number(year) > new Date().getFullYear())) errors.year = 'Enter a valid year'
  return errors
}

const sectionOfError = (key) => {
  if (['companyName', 'website'].includes(key)) return 'basic'
  if (key.startsWith('contact.')) return 'contacts'
  if (['uscc', 'year'].includes(key)) return 'business'
  return 'basic'
}

const SupplierForm = () => {
  const { id } = useParams()
  const isEdit = Boolean(id)
  const navigate = useNavigate()
  const { user } = useAuth()

  const [form, setForm] = useState(EMPTY)
  const [initial, setInitial] = useState(EMPTY)
  const [supplierMeta, setSupplierMeta] = useState(null)
  const [section, setSection] = useState('basic')
  const [loading, setLoading] = useState(isEdit)
  const [saving, setSaving] = useState(false)
  const [showErrors, setShowErrors] = useState(false)
  const [assignees, setAssignees] = useState([])
  const [categoryOptions, setCategoryOptions] = useState([])
  const [duplicates, setDuplicates] = useState([])

  useEffect(() => {
    getAssignees().then((r) => setAssignees(r.data || [])).catch(() => {})
    getSupplierFilters().then((r) => setCategoryOptions(r.data?.categories || [])).catch(() => {})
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

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(initial), [form, initial])

  // Warn before leaving with unsaved changes (browser reload / close)
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e) => { e.preventDefault(); e.returnValue = '' }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  // Errors appear after the first save attempt, then update live as the user types
  const errors = useMemo(() => (showErrors ? validate(form) : {}), [form, showErrors])

  const set = (key, value) => setForm((f) => ({ ...f, [key]: value }))
  const setGroup = (group, key, value) => setForm((f) => ({ ...f, [group]: { ...f[group], [key]: value } }))
  const setListItem = (list, index, key, value) =>
    setForm((f) => ({
      ...f,
      [list]: f[list].map((item, i) => {
        if (key === 'isPrimary') return { ...item, isPrimary: i === index }
        return i === index ? { ...item, [key]: value } : item
      })
    }))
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

  const handleCancel = () => {
    if (dirty && !window.confirm('Discard unsaved changes?')) return
    navigate(isEdit ? `/suppliers/${id}` : '/suppliers/directory')
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    const errs = validate(form)
    setShowErrors(true)
    const keys = Object.keys(errs)
    if (keys.length) {
      setSection(sectionOfError(keys[0]))
      toast('Please fix the highlighted fields', 'error')
      return
    }

    const payload = {
      ...form,
      companyName: form.companyName.trim(),
      website: form.website.trim(),
      business: { ...form.business, unifiedSocialCreditCode: form.business.unifiedSocialCreditCode.trim().toUpperCase() },
      contacts: form.contacts.filter((c) => c.name.trim()),
      addresses: form.addresses.filter((a) => a.address.trim() || a.city.trim()),
      assignedTo: form.assignedTo || null
    }

    setSaving(true)
    try {
      const res = isEdit ? await updateSupplier(id, payload) : await createSupplier(payload)
      setInitial(form) // clears dirty flag before navigating
      toast(isEdit ? 'Supplier updated' : `Supplier ${res.data.supplierCode} created`)
      navigate(`/suppliers/${res.data._id}`)
    } catch (err) {
      toast(apiError(err, 'Failed to save supplier'), 'error')
    } finally {
      setSaving(false)
    }
  }

  if (loading) return <PageLoader />

  const sectionErrors = (key) => Object.keys(errors).filter((k) => sectionOfError(k) === key).length
  const sectionIndex = SECTIONS.findIndex((s) => s.key === section)

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-20">
      <PageHeader
        breadcrumb={[
          { label: 'Suppliers', to: '/suppliers' },
          { label: 'Directory', to: '/suppliers/directory' },
          ...(isEdit ? [{ label: supplierMeta?.companyName || 'Supplier', to: `/suppliers/${id}` }, { label: 'Edit' }] : [{ label: 'New supplier' }])
        ]}
        title={isEdit ? `Edit ${supplierMeta?.companyName || 'supplier'}` : 'Add supplier'}
        subtitle={isEdit ? `${supplierMeta?.supplierCode} · Status and verification are managed from the supplier profile` : 'Create a supplier record. Only the company name is required – you can complete the rest later.'}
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

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[260px_1fr]">
        {/* Section navigation */}
        <nav className="flex gap-2 overflow-x-auto lg:flex-col lg:overflow-visible">
          {SECTIONS.map((s, i) => {
            const errCount = sectionErrors(s.key)
            const active = s.key === section
            return (
              <button
                type="button"
                key={s.key}
                onClick={() => setSection(s.key)}
                className={cx(
                  'flex min-w-max items-center gap-3 rounded-xl border px-4 py-3 text-left transition lg:min-w-0',
                  active ? 'border-[#F41703] bg-white shadow-sm' : 'border-transparent hover:bg-white'
                )}
              >
                <span className={cx('flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-lg text-sm font-bold', active ? 'bg-[#F41703] text-white' : 'bg-gray-200 text-gray-600')}>
                  {i + 1}
                </span>
                <span className="min-w-0">
                  <span className={cx('block text-sm font-semibold', active ? 'text-gray-900' : 'text-gray-700')}>{s.label}</span>
                  <span className="hidden text-xs text-gray-500 lg:block">{s.hint}</span>
                </span>
                {errCount > 0 && <span className="ml-auto rounded-full bg-red-100 px-1.5 text-[10px] font-bold text-red-700">{errCount}</span>}
              </button>
            )
          })}
        </nav>

        <div className="min-w-0 space-y-6">
          {section === 'basic' && (
            <Card title="Basic information" subtitle="The supplier ID is generated automatically when the record is saved">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Company name (English)" required error={errors.companyName} className="sm:col-span-2">
                  <Input
                    value={form.companyName}
                    onChange={(e) => set('companyName', e.target.value)}
                    onBlur={(e) => e.target.value.trim().length >= 3 && runDuplicateCheck({ name: e.target.value })}
                    placeholder="e.g. Ningbo Bright Lighting Co., Ltd."
                    autoFocus={!isEdit}
                  />
                </Field>
                <Field label="Company name (Chinese)">
                  <Input value={form.companyNameChinese} onChange={(e) => set('companyNameChinese', e.target.value)} placeholder="宁波明亮照明有限公司" />
                </Field>
                <Field label="Supplier type">
                  <Select value={form.supplierType} onChange={(e) => set('supplierType', e.target.value)} options={SUPPLIER_TYPE_OPTIONS} />
                </Field>
                <Field label="Country">
                  <Input value={form.country} onChange={(e) => set('country', e.target.value)} />
                </Field>
                <Field label="Province / state">
                  <Input value={form.province} onChange={(e) => set('province', e.target.value)} list={form.country === 'China' ? 'province-list' : undefined} placeholder="e.g. Zhejiang" />
                  <datalist id="province-list">{CHINA_PROVINCES.map((p) => <option key={p} value={p} />)}</datalist>
                </Field>
                <Field label="City">
                  <Input value={form.city} onChange={(e) => set('city', e.target.value)} placeholder="e.g. Ningbo" />
                </Field>
                <Field label="Website" error={errors.website}>
                  <Input value={form.website} onChange={(e) => set('website', e.target.value)} placeholder="https://" />
                </Field>
                <Field label="Full business address" className="sm:col-span-2">
                  <Textarea rows={2} value={form.address} onChange={(e) => set('address', e.target.value)} placeholder="Street, district, city, postal code" />
                </Field>
              </div>
            </Card>
          )}

          {section === 'contacts' && (
            <>
              <Card
                title="Contact persons"
                subtitle="Mark one contact as primary – it is shown in the directory"
                actions={<Button size="sm" variant="secondary" icon="plus" onClick={() => addListItem('contacts', emptyContact())}>Add contact</Button>}
              >
                {form.contacts.length === 0 && <p className="text-sm text-gray-500">No contacts added.</p>}
                <div className="space-y-4">
                  {form.contacts.map((c, i) => (
                    <div key={c._id || i} className={cx('rounded-xl border p-4', c.isPrimary ? 'border-red-200 bg-red-50/30' : 'border-gray-200')}>
                      <div className="mb-3 flex items-center justify-between">
                        <label className="flex cursor-pointer items-center gap-2 text-sm font-semibold text-gray-700">
                          <input type="radio" name="primaryContact" checked={c.isPrimary} onChange={() => setListItem('contacts', i, 'isPrimary', true)} className="h-4 w-4 text-[#F41703] focus:ring-[#F41703]" />
                          {c.isPrimary ? 'Primary contact' : 'Set as primary'}
                        </label>
                        <button type="button" onClick={() => removeListItem('contacts', i)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Remove contact">
                          <Icon name="trash" />
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                        <Field label="Name" required error={errors[`contact.${i}.name`]}>
                          <Input value={c.name} onChange={(e) => setListItem('contacts', i, 'name', e.target.value)} />
                        </Field>
                        <Field label="Designation">
                          <Input value={c.designation} onChange={(e) => setListItem('contacts', i, 'designation', e.target.value)} placeholder="Sales Manager" />
                        </Field>
                        <Field label="Email" error={errors[`contact.${i}.email`]}>
                          <Input type="email" value={c.email} onChange={(e) => setListItem('contacts', i, 'email', e.target.value)} />
                        </Field>
                        <Field label="Phone">
                          <Input value={c.phone} onChange={(e) => setListItem('contacts', i, 'phone', e.target.value)} placeholder="+86" />
                        </Field>
                        <Field label="WhatsApp">
                          <Input value={c.whatsapp} onChange={(e) => setListItem('contacts', i, 'whatsapp', e.target.value)} />
                        </Field>
                        <Field label="WeChat ID">
                          <Input value={c.wechatId} onChange={(e) => setListItem('contacts', i, 'wechatId', e.target.value)} />
                        </Field>
                        <Field label="Notes" className="sm:col-span-2 lg:col-span-3">
                          <Input value={c.notes} onChange={(e) => setListItem('contacts', i, 'notes', e.target.value)} placeholder="e.g. Speaks English, best reached after 2 pm IST" />
                        </Field>
                      </div>
                    </div>
                  ))}
                </div>
              </Card>

              <Card
                title="Additional addresses"
                subtitle="Registered office, factory, warehouse or showroom"
                actions={<Button size="sm" variant="secondary" icon="plus" onClick={() => addListItem('addresses', emptyAddress())}>Add address</Button>}
              >
                {form.addresses.length === 0 && <p className="text-sm text-gray-500">No additional addresses. The main business address is on the Basic information step.</p>}
                <div className="space-y-4">
                  {form.addresses.map((a, i) => (
                    <div key={a._id || i} className="rounded-xl border border-gray-200 p-4">
                      <div className="mb-3 flex items-center justify-between">
                        <Select className="w-48" value={a.type} onChange={(e) => setListItem('addresses', i, 'type', e.target.value)} options={ADDRESS_TYPE_OPTIONS} />
                        <button type="button" onClick={() => removeListItem('addresses', i)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Remove address">
                          <Icon name="trash" />
                        </button>
                      </div>
                      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <Field label="Address" className="sm:col-span-2 lg:col-span-4">
                          <Input value={a.address} onChange={(e) => setListItem('addresses', i, 'address', e.target.value)} />
                        </Field>
                        <Field label="City"><Input value={a.city} onChange={(e) => setListItem('addresses', i, 'city', e.target.value)} /></Field>
                        <Field label="Province"><Input value={a.province} list="province-list" onChange={(e) => setListItem('addresses', i, 'province', e.target.value)} /></Field>
                        <Field label="Country"><Input value={a.country} onChange={(e) => setListItem('addresses', i, 'country', e.target.value)} /></Field>
                        <Field label="Postal code"><Input value={a.postalCode} onChange={(e) => setListItem('addresses', i, 'postalCode', e.target.value)} /></Field>
                      </div>
                    </div>
                  ))}
                </div>
                <datalist id="province-list">{CHINA_PROVINCES.map((p) => <option key={p} value={p} />)}</datalist>
              </Card>
            </>
          )}

          {section === 'business' && (
            <Card title="Business details" subtitle="Registration information used during verification">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Registered name (English)">
                  <Input value={form.business.registeredNameEnglish} onChange={(e) => setGroup('business', 'registeredNameEnglish', e.target.value)} />
                </Field>
                <Field label="Registered name (Chinese)">
                  <Input value={form.business.registeredNameChinese} onChange={(e) => setGroup('business', 'registeredNameChinese', e.target.value)} />
                </Field>
                <Field label="Unified Social Credit Code" error={errors.uscc} hint="18-character code on the Chinese business licence (统一社会信用代码)">
                  <Input
                    value={form.business.unifiedSocialCreditCode}
                    onChange={(e) => setGroup('business', 'unifiedSocialCreditCode', e.target.value.toUpperCase())}
                    onBlur={(e) => e.target.value.trim() && runDuplicateCheck({ uscc: e.target.value.trim().toUpperCase() })}
                    maxLength={18}
                    className="font-mono uppercase"
                  />
                </Field>
                <Field label="Other registration number">
                  <Input value={form.business.registrationNumber} onChange={(e) => setGroup('business', 'registrationNumber', e.target.value)} />
                </Field>
                <Field label="Registered capital">
                  <Input value={form.business.registeredCapital} onChange={(e) => setGroup('business', 'registeredCapital', e.target.value)} placeholder="e.g. CNY 5,000,000" />
                </Field>
                <Field label="Year established" error={errors.year}>
                  <Input type="number" value={form.business.yearEstablished} onChange={(e) => setGroup('business', 'yearEstablished', e.target.value)} placeholder="e.g. 2009" />
                </Field>
                <Field label="Factory / office type">
                  <Select value={form.business.facilityType} onChange={(e) => setGroup('business', 'facilityType', e.target.value)} placeholder="Not specified" options={FACILITY_TYPE_OPTIONS} />
                </Field>
                <Field label="Number of employees">
                  <Input value={form.business.employeeCount} onChange={(e) => setGroup('business', 'employeeCount', e.target.value)} placeholder="e.g. 51–200" />
                </Field>
                <Field label="Export experience (years)">
                  <Input type="number" min="0" value={form.business.exportExperienceYears} onChange={(e) => setGroup('business', 'exportExperienceYears', e.target.value)} />
                </Field>
                <Field label="Current export markets">
                  <TagInput value={form.business.exportMarkets} onChange={(v) => setGroup('business', 'exportMarkets', v)} suggestions={MARKET_SUGGESTIONS} />
                </Field>
                <Field label="Certifications held" className="sm:col-span-2" hint="Upload the certificates themselves in the Documents tab of the profile">
                  <TagInput value={form.business.certifications} onChange={(v) => setGroup('business', 'certifications', v)} suggestions={CERT_SUGGESTIONS} />
                </Field>
              </div>
            </Card>
          )}

          {section === 'capabilities' && (
            <Card title="Product capabilities" subtitle="Link specific catalogue products with MOQ and pricing from the Products tab of the profile">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product categories" className="sm:col-span-2" hint="Used for category coverage reporting and directory filters">
                  <TagInput value={form.capabilities.categories} onChange={(v) => setGroup('capabilities', 'categories', v)} suggestions={categoryOptions} placeholder="e.g. LED Lighting" />
                </Field>
                <Field label="Main products supplied" className="sm:col-span-2">
                  <TagInput value={form.capabilities.mainProducts} onChange={(v) => setGroup('capabilities', 'mainProducts', v)} placeholder="e.g. LED panel lights" />
                </Field>
                <Field label="Specifications" className="sm:col-span-2">
                  <Textarea rows={3} value={form.capabilities.specifications} onChange={(e) => setGroup('capabilities', 'specifications', e.target.value)} placeholder="Materials, sizes, standards, technical capabilities..." />
                </Field>
                <Field label="Minimum order quantity">
                  <Input value={form.capabilities.moqNotes} onChange={(e) => setGroup('capabilities', 'moqNotes', e.target.value)} placeholder="e.g. 500 pcs per model" />
                </Field>
                <Field label="Monthly production capacity">
                  <Input value={form.capabilities.monthlyCapacity} onChange={(e) => setGroup('capabilities', 'monthlyCapacity', e.target.value)} placeholder="e.g. 50,000 pcs / month" />
                </Field>
                <div className="space-y-2 sm:col-span-2">
                  <p className="text-xs font-bold uppercase tracking-wide text-gray-500">Customization capability</p>
                  <div className="flex flex-wrap gap-6">
                    <Checkbox label="OEM" checked={form.capabilities.oem} onChange={(v) => setGroup('capabilities', 'oem', v)} />
                    <Checkbox label="ODM" checked={form.capabilities.odm} onChange={(v) => setGroup('capabilities', 'odm', v)} />
                    <Checkbox label="Private label" checked={form.capabilities.privateLabel} onChange={(v) => setGroup('capabilities', 'privateLabel', v)} />
                  </div>
                </div>
                <Field label="Customization notes" className="sm:col-span-2">
                  <Textarea rows={2} value={form.capabilities.customizationNotes} onChange={(e) => setGroup('capabilities', 'customizationNotes', e.target.value)} placeholder="Logo printing, packaging, colour options, tooling..." />
                </Field>
                <Field label="Target markets" className="sm:col-span-2">
                  <TagInput value={form.capabilities.targetMarkets} onChange={(v) => setGroup('capabilities', 'targetMarkets', v)} suggestions={MARKET_SUGGESTIONS} />
                </Field>
              </div>
            </Card>
          )}

          {section === 'commercial' && (
            <Card title="Commercial terms" subtitle="General terms – product-specific offers are recorded as quotations">
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Currency">
                  <Select value={form.commercial.currency} onChange={(e) => setGroup('commercial', 'currency', e.target.value)} options={CURRENCIES} />
                </Field>
                <Field label="Payment terms">
                  <Input value={form.commercial.paymentTerms} onChange={(e) => setGroup('commercial', 'paymentTerms', e.target.value)} placeholder="e.g. 30% deposit, 70% before shipment" />
                </Field>
                <Field label="Typical lead time (days)">
                  <Input type="number" min="0" value={form.commercial.leadTimeDays} onChange={(e) => setGroup('commercial', 'leadTimeDays', e.target.value)} />
                </Field>
                <Field label="Quotation validity (days)">
                  <Input type="number" min="0" value={form.commercial.quotationValidityDays} onChange={(e) => setGroup('commercial', 'quotationValidityDays', e.target.value)} />
                </Field>
                <Field label="Indicative prices" className="sm:col-span-2">
                  <Textarea rows={2} value={form.commercial.priceNotes} onChange={(e) => setGroup('commercial', 'priceNotes', e.target.value)} placeholder="e.g. Panels USD 4–6 / pc FOB Ningbo depending on wattage" />
                </Field>
                <div className="sm:col-span-2">
                  <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Incoterms offered</p>
                  <div className="flex flex-wrap gap-2">
                    {INCOTERMS.map((t) => {
                      const on = form.commercial.incoterms.includes(t)
                      return (
                        <button
                          type="button"
                          key={t}
                          onClick={() => setGroup('commercial', 'incoterms', on ? form.commercial.incoterms.filter((x) => x !== t) : [...form.commercial.incoterms, t])}
                          className={cx('rounded-lg border px-3 py-1.5 text-xs font-bold transition', on ? 'border-[#F41703] bg-[#F41703] text-white' : 'border-gray-300 text-gray-600 hover:border-gray-400')}
                        >
                          {t}
                        </button>
                      )
                    })}
                  </div>
                </div>
                <Field label="Preferred ports of loading" className="sm:col-span-2">
                  <TagInput value={form.commercial.portsOfLoading} onChange={(v) => setGroup('commercial', 'portsOfLoading', v)} suggestions={PORT_SUGGESTIONS} />
                </Field>
                <Field label="Shipping arrangements" className="sm:col-span-2">
                  <Textarea rows={2} value={form.commercial.shippingNotes} onChange={(e) => setGroup('commercial', 'shippingNotes', e.target.value)} placeholder="Preferred forwarders, consolidation, packing standards..." />
                </Field>
              </div>
            </Card>
          )}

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

          <div className="flex justify-between">
            <Button variant="ghost" icon="back" disabled={sectionIndex === 0} onClick={() => setSection(SECTIONS[sectionIndex - 1].key)}>Previous</Button>
            {sectionIndex < SECTIONS.length - 1 && (
              <Button variant="secondary" onClick={() => setSection(SECTIONS[sectionIndex + 1].key)}>
                Next: {SECTIONS[sectionIndex + 1].label}
                <Icon name="chevronRight" />
              </Button>
            )}
          </div>
        </div>
      </div>

      {/* Sticky action bar */}
      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gray-200 bg-white/95 px-6 py-3 backdrop-blur lg:left-[260px]">
        <div className="flex items-center justify-between gap-3">
          <p className="hidden text-sm text-gray-500 sm:block">{dirty ? 'You have unsaved changes' : isEdit ? 'No changes yet' : 'Fill in what you know – everything except the name is optional'}</p>
          <div className="ml-auto flex gap-2">
            <Button variant="secondary" onClick={handleCancel}>Cancel</Button>
            <Button type="submit" icon="check" loading={saving} disabled={isEdit && !dirty}>{isEdit ? 'Save changes' : 'Create supplier'}</Button>
          </div>
        </div>
      </div>
    </form>
  )
}

export default SupplierForm
