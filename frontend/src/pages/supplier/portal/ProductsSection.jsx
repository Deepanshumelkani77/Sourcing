import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addSupplierProductImage,
  apiError,
  bulkCreateSupplierProducts,
  createSupplierProduct,
  uploadSupplierDocument,
  deleteSupplierProduct,
  deleteSupplierProductImage,
  getProductCategories,
  listSupplierProducts,
  updateSupplierProduct
} from '../../../services/supplierPortalApi'
import { CATEGORY_SUGGESTIONS, CURRENCIES, INCOTERMS, MOQ_UNITS } from '../../../utils/supplierOptions'
import { BIS_OPTIONS, EMPTY_PRODUCT, sectionOf, toProductBody, toProductForm, validateProduct } from '../../../utils/supplierProductForm'
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, ICONS, Icon, Input, LockedFeature, Modal, Select,
  Spinner, Textarea, TipTitle, Toggle, UsageMeter, cx, toast
} from './ui'
import { tx, msg, Rich, plural, isZh } from '../../../utils/portalText'
import BulkProductUpload from './BulkProductUpload'
import ProductCertificates from './ProductCertificates'
import { makeColumns } from '../../../utils/productImport'
import { ALL_PORTS } from '../../../utils/portsOfLoading'
import { formatMoney } from '../../../utils/supplierPlans'

const fmtPrice = (p) =>
  p.indicativePrice === null || p.indicativePrice === undefined
    ? '—'
    : `${p.currency || 'USD'} ${Number(p.indicativePrice).toLocaleString('en-US', { maximumFractionDigits: 4 })}`

// Older products may predate the required listing fields
const missingKeys = (p) => Object.keys(validateProduct(toProductForm(p)))
const missingCount = (p) => missingKeys(p).length
const firstMissing = (p) => missingKeys(p)[0]

const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp']

const REVIEW_STATUS = {
  pending: { label: 'In review', badge: 'bg-amber-50 text-amber-700 ring-amber-200', icon: 'info' },
  verified: { label: 'Verified', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', icon: 'shield' },
  rejected: { label: 'Changes needed', badge: 'bg-red-50 text-red-700 ring-red-200', icon: 'info' }
}

/* ---------------- product images ---------------- */
const ProductImages = ({ product, limit, onChange }) => {
  const ref = useRef(null)
  const [busy, setBusy] = useState('')
  const images = product.images || []

  const upload = async (file) => {
    if (!file) return
    if (!IMAGE_TYPES.includes(file.type)) return toast('Only JPG, PNG and WEBP images are allowed', 'error')
    if (file.size > 5 * 1024 * 1024) return toast('Image is too large (maximum 5 MB)', 'error')
    setBusy('upload')
    try {
      const res = await addSupplierProductImage(product._id, file)
      onChange(res.data)
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setBusy('')
      if (ref.current) ref.current.value = ''
    }
  }

  const remove = async (img) => {
    setBusy(img._id)
    try {
      const res = await deleteSupplierProductImage(product._id, img._id)
      onChange(res.data)
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy('')
    }
  }

  return (
    <div>
      <div className="flex flex-wrap gap-3">
        {images.map((img) => (
          <div key={img._id} className="group relative h-20 w-20 overflow-hidden rounded-lg border border-gray-200">
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            <button
              type="button"
              onClick={() => remove(img)}
              disabled={!!busy}
              aria-label={tx('Remove image')}
              className="absolute right-1 top-1 rounded-md bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100"
            >
              {busy === img._id ? <span className="block h-3 w-3 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon d={ICONS.trash} className="h-3 w-3" strokeWidth={2.2} />}
            </button>
          </div>
        ))}
        {images.length < limit && (
          <button
            type="button"
            onClick={() => ref.current?.click()}
            disabled={!!busy}
            className="flex h-20 w-20 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-200 text-xs text-gray-500 transition hover:border-[#F41703] hover:text-[#F41703]"
          >
            {busy === 'upload' ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon d={ICONS.plus} className="h-5 w-5" />}
            {tx('Add')}
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-gray-400">{tx('{{n}} of {{max}} images · JPG, PNG or WEBP · up to 5 MB each', { n: images.length, max: limit })}</p>
      <input ref={ref} type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={(e) => upload(e.target.files?.[0])} aria-label={tx('Add product image')} />
    </div>
  )
}

/* ---------------- add / edit form ---------------- */
const SECTIONS = [
  { key: 'basic', label: 'Product details' },
  { key: 'supply', label: 'Supply & pricing' },
  { key: 'specs', label: 'Features & specs' },
  { key: 'compliance', label: 'Customization & BIS' },
  { key: 'images', label: 'Images' },
  { key: 'zh', label: '中文 Chinese' }
]

const RemoveButton = ({ onClick, label = tx('Remove') }) => (
  <button type="button" onClick={onClick} aria-label={label} className="flex-shrink-0 rounded-lg px-2 text-gray-400 transition hover:bg-gray-100 hover:text-red-600">
    <Icon d={ICONS.trash} className="h-4 w-4" />
  </button>
)

const ListEditor = ({ value, onChange, placeholder, addLabel, max = 30 }) => (
  <div className="space-y-2">
    {value.map((item, i) => (
      <div key={i} className="flex gap-2">
        <Input value={item} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} placeholder={placeholder} maxLength={300} />
        <RemoveButton onClick={() => onChange(value.filter((_, j) => j !== i))} />
      </div>
    ))}
    {value.length < max && <Button size="sm" variant="secondary" icon="plus" onClick={() => onChange([...value, ''])}>{addLabel}</Button>}
  </div>
)

const SpecEditor = ({ value, onChange, disabled, labelPlaceholder = tx('e.g. Power'), valuePlaceholder = tx('e.g. 2 kW') }) => (
  <div className="space-y-2">
    {value.map((s, i) => (
      <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2">
        <Input value={s.label} disabled={disabled} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder={labelPlaceholder} maxLength={80} aria-label={tx('Specification name')} />
        <Input value={s.value} disabled={disabled} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder={valuePlaceholder} maxLength={500} aria-label={tx('Specification value')} />
        {!disabled && <RemoveButton label={tx('Remove specification')} onClick={() => onChange(value.filter((_, j) => j !== i))} />}
      </div>
    ))}
    {!disabled && value.length < 40 && <Button size="sm" variant="secondary" icon="plus" onClick={() => onChange([...value, { label: '', value: '' }])}>{tx('Add specification')}</Button>}
  </div>
)

// Hover help for the list fields in the product form
const CERT_TIP = {
  title: 'Certificates & test reports',
  text: 'Proof that this product meets quality and safety standards. Buyers in India often ask for these before ordering, and verified certificates help your product get approved faster.',
  listTitle: 'What you can upload',
  examples: ['Product certificates such as CE, RoHS, FDA, UL or BIS', 'Lab test reports from SGS, TÜV, Intertek or similar', 'Material or safety reports, such as food-grade or MSDS'],
  avoid: 'Company-level documents like your business licence or ISO 9001. Upload your business licence in Company information and ISO certificates in Company certificates.'
}
const FIELD_TIPS = {
  features: {
    title: 'Key features',
    text: 'Short selling points that make this product stand out. Buyers see these first, so lead with your strongest advantages. Add one feature per line and keep each under about 10 words.',
    examples: ['4 filling heads, up to 40 bottles per minute', '±0.5% filling accuracy', 'SUS304 stainless steel contact parts', 'PLC control with touch screen'],
    avoid: 'Long paragraphs, prices, or general claims like "best quality".'
  },
  specs: {
    title: 'Technical specifications',
    text: 'Measurable technical data buyers use to compare products, as name and value pairs. Include the unit with every number, and list the most important figures first.',
    examples: ['Power: 2.2 kW', 'Voltage: 380 V, 50 Hz, 3-phase', 'Capacity: 40 bottles per minute', 'Machine size: 2000 × 1200 × 1800 mm', 'Net weight: 650 kg'],
    avoid: 'Marketing phrases, prices, or values without units.'
  },
  applications: {
    title: 'Applications',
    text: 'Industries, products or jobs this product is used for. This helps buyers in those industries find you in search.',
    examples: ['Edible oil bottling', 'Pharmaceutical syrup filling', 'Cosmetics and personal care', 'Chemical and lubricant packaging'],
    avoid: 'Repeating the product name or listing features here.'
  },
  packageContents: {
    title: 'Package contents',
    text: 'Everything the buyer receives in the shipment, with quantities. This sets clear expectations and avoids disputes after delivery.',
    examples: ['1 × main machine', '1 × spare parts kit', '1 × English user manual', 'Wooden export case'],
    avoid: 'Optional extras that cost more, unless clearly marked as optional.'
  }
}

const ProductForm = ({ open, initial, initialSection, saving, onSave, onClose, taxonomy, supplierCountry, features, limits, featuredFull, onImagesChange, onUpgrade }) => {
  const [v, setV] = useState(EMPTY_PRODUCT)
  const [section, setSection] = useState('basic')
  const [errors, setErrors] = useState({})
  const [pendingCerts, setPendingCerts] = useState([])
  // Reset only when a different product opens, so adding images doesn't wipe unsaved edits
  useEffect(() => {
    if (open) {
      setV(toProductForm(initial, { countryOfOrigin: supplierCountry || '' }))
      setSection(initialSection || 'basic')
      setErrors({})
      setPendingCerts([])
    }
  }, [open, initial?._id]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, val) => {
    setV((s) => ({ ...s, [k]: val }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
  }
  const setGroup = (g, k, val) => setV((s) => ({ ...s, [g]: { ...s[g], [k]: val } }))
  const setZh = (k, val) => setGroup('translationZh', k, val)
  const subOptions = (v.category && taxonomy.tree?.[v.category]) || taxonomy.subCategories || []
  const errorSections = new Set(Object.keys(errors).filter((k) => errors[k]).map(sectionOf))

  const submit = (e) => {
    e?.preventDefault()
    const errs = validateProduct(v)
    setErrors(errs)
    const first = Object.keys(errs)[0]
    if (first) {
      setSection(sectionOf(first))
      return toast(`Please complete the required fields (${Object.keys(errs).length} missing)`, 'error')
    }
    const body = toProductBody(v)
    if (!features.featuredPlacement) delete body.isFeatured
    onSave(body, initial?._id ? [] : pendingCerts)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? tx('Edit product') : tx('Add product')}
      subtitle={tx('Complete listings are verified faster and match more buyer requests.')}
      size="lg"
      footer={
        <>
          <span className="mr-auto hidden text-xs text-gray-500 sm:block"><span className="text-[#F41703]">*</span> {' '}{tx('Required')}</span>
          <Button variant="secondary" onClick={onClose} disabled={saving}>{tx('Cancel')}</Button>
          <Button icon="check" loading={saving} onClick={submit}>{initial ? tx('Save product') : tx('Add product')}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-5" noValidate>
        {initial?.verification?.status === 'rejected' && initial.verification.notes && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
            <p className="font-semibold">{tx('Our team asked for changes')}</p>
            <p className="mt-0.5">{initial.verification.notes}</p>
            <p className="mt-1 text-xs text-red-700">{tx('Saving your changes sends the product back for review.')}</p>
          </div>
        )}
        {initial?.verification?.status === 'verified' && (
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">
            {tx('Changing listing details (name, categories, descriptions, features, specifications, MOQ, customization, BIS or images) sends this product back for review.')}
            {initial.listing?.live ? tx(' Your website listing stays online meanwhile.') : ''}
          </p>
        )}

        <div className="-mx-1 overflow-x-auto border-b border-gray-200 px-1">
          <nav className="-mb-px flex min-w-max gap-1" role="tablist" aria-label={tx('Product form sections')}>
            {SECTIONS.map((s) => (
              <button
                key={s.key}
                type="button"
                role="tab"
                aria-selected={section === s.key}
                onClick={() => setSection(s.key)}
                className={cx(
                  'flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-2 text-sm font-semibold transition-colors',
                  section === s.key ? 'border-[#F41703] text-[#F41703]' : 'border-transparent text-gray-500 hover:text-gray-800'
                )}
              >
                {tx(s.label)}
                {errorSections.has(s.key) && <span className="h-1.5 w-1.5 rounded-full bg-red-500" title={tx('Missing required fields')} />}
              </button>
            ))}
          </nav>
        </div>

        {section === 'basic' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('Product name')} required error={errors.productName} className="sm:col-span-2">
              <Input value={v.productName} onChange={(e) => set('productName', e.target.value)} placeholder={tx('e.g. Automatic liquid filling machine')} maxLength={200} autoFocus />
            </Field>
            <Field label={tx('Category')} required error={errors.category} hint={tx('Choose from the list or type your own')}>
              <Input value={v.category} onChange={(e) => set('category', e.target.value)} list="portal-product-categories" placeholder={tx('e.g. Packaging Machinery')} maxLength={120} autoComplete="off" />
            </Field>
            <Field label={tx('Sub category')} required error={errors.subCategory} hint={tx('The product type within the category')}>
              <Input value={v.subCategory} onChange={(e) => set('subCategory', e.target.value)} list="portal-product-sub-categories" placeholder={tx('e.g. Filling Machines')} maxLength={120} autoComplete="off" />
            </Field>
            <Field label={tx('Short description')} required error={errors.shortDescription} hint={tx('{{n}}/500 · one or two sentences about what it is and who it is for', { n: v.shortDescription.length })} className="sm:col-span-2">
              <Textarea rows={2} value={v.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} maxLength={500} />
            </Field>
            <Field label={tx('Detailed description')} hint={tx('Materials, how it works, quality standards, what makes it better')} className="sm:col-span-2">
              <Textarea rows={5} value={v.description} onChange={(e) => set('description', e.target.value)} maxLength={5000} />
            </Field>
            <datalist id="portal-product-categories">{taxonomy.categories.map((c) => <option key={c} value={c} label={isZh() ? tx(c) : undefined} />)}</datalist>
            <datalist id="portal-product-sub-categories">{subOptions.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
        )}

        {section === 'supply' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid grid-cols-[1fr_130px] gap-2">
              <Field label={tx('MOQ')} required error={errors.moq} hint={tx('Minimum order quantity')}>
                <Input type="number" min={0} inputMode="numeric" value={v.moq} onChange={(e) => set('moq', e.target.value)} />
              </Field>
              <Field label={tx('MOQ unit')} required error={errors.moqUnit}>
                <Select value={v.moqUnit} onChange={(e) => set('moqUnit', e.target.value)} options={MOQ_UNITS.includes(v.moqUnit) ? MOQ_UNITS : [v.moqUnit, ...MOQ_UNITS]} />
              </Field>
            </div>
            <Field label={tx('Monthly capacity')} required error={errors.monthlyCapacity} hint={tx('How much you can produce per month')}>
              <Input value={v.monthlyCapacity} onChange={(e) => set('monthlyCapacity', e.target.value)} placeholder={tx('e.g. 30 sets / month')} maxLength={120} />
            </Field>
            <Field label={tx('Lead time (days)')} required error={errors.leadTimeDays} hint={tx('From order confirmation to ready for shipment')}>
              <Input type="number" min={0} inputMode="numeric" value={v.leadTimeDays} onChange={(e) => set('leadTimeDays', e.target.value)} />
            </Field>
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <Field label={tx('Currency')}><Select value={v.currency} onChange={(e) => set('currency', e.target.value)} options={CURRENCIES} /></Field>
              <Field label={tx('Indicative unit price')} error={errors.indicativePrice} hint={tx('Optional')}><Input type="number" min={0} step="any" inputMode="decimal" value={v.indicativePrice} onChange={(e) => set('indicativePrice', e.target.value)} /></Field>
            </div>
            <Field label={tx('Price terms (Incoterm)')}>
              <Select value={v.incoterm} onChange={(e) => set('incoterm', e.target.value)} options={INCOTERMS} placeholder={tx('Not specified')} />
            </Field>
            <Field label={tx('Port of loading')}>
              <Input value={v.portOfLoading} onChange={(e) => set('portOfLoading', e.target.value)} placeholder={tx('e.g. Ningbo, Shenzhen')} maxLength={120} />
            </Field>
            <Field label={tx('HS code')} hint={tx('Customs tariff code, if known')}>
              <Input value={v.hsCode} onChange={(e) => set('hsCode', e.target.value)} placeholder="e.g. 8422.30" maxLength={20} />
            </Field>
            <Field label={tx('Warranty')}>
              <Input value={v.warranty} onChange={(e) => set('warranty', e.target.value)} placeholder={tx('e.g. 12 months, spare parts included')} maxLength={300} />
            </Field>
            <div className="space-y-3">
              <Toggle checked={v.sampleAvailable} onChange={(val) => set('sampleAvailable', val)} label={tx('Samples available')} hint={tx('Buyers can order a sample before bulk production')} />
              {v.sampleAvailable && (
                <Field label={tx('Sample cost ({{currency}})', { currency: v.currency })} error={errors.sampleCost} hint={tx('Leave empty if samples are free')}>
                  <Input type="number" min={0} step="any" value={v.sampleCost} onChange={(e) => set('sampleCost', e.target.value)} />
                </Field>
              )}
            </div>
            <Field label={tx('Packaging details')}>
              <Textarea rows={2} value={v.packagingDetails} onChange={(e) => set('packagingDetails', e.target.value)} placeholder={tx('e.g. Wooden case, 1 set per case, 180 × 90 × 160 cm')} maxLength={1000} />
            </Field>
            {features.featuredPlacement && (
              <div className="sm:col-span-2">
                <Toggle
                  checked={v.isFeatured}
                  onChange={(val) => set('isFeatured', val)}
                  disabled={!v.isFeatured && featuredFull && !initial?.isFeatured}
                  label={tx('Feature this product')}
                  hint={!v.isFeatured && featuredFull && !initial?.isFeatured ? tx("You've used all {{n}} featured slots. Unfeature another product first.", { n: limits.featuredProducts }) : tx('Featured products get priority placement ({{n}} slots on your plan).', { n: limits.featuredProducts })}
                />
              </div>
            )}
            <Field label={tx('Notes for our sourcing team')} className="sm:col-span-2">
              <Textarea value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder={tx('Anything else we should know (not shown on the website)')} maxLength={2000} />
            </Field>
          </div>
        )}

        {section === 'specs' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label={tx('Key features')} hint={tx('Short selling points, one per line')} tip={FIELD_TIPS.features} className="sm:col-span-2">
              <ListEditor value={v.features} onChange={(val) => set('features', val)} placeholder={tx('e.g. 4 filling heads, ±0.5% accuracy')} addLabel={tx('Add feature')} />
            </Field>
            <Field label={tx('Technical specifications')} tip={FIELD_TIPS.specs} className="sm:col-span-2">
              <SpecEditor value={v.specs} onChange={(val) => set('specs', val)} />
            </Field>
            <Field label={tx('Applications')} hint={tx('Industries or uses')} tip={FIELD_TIPS.applications}>
              <ListEditor value={v.applications} onChange={(val) => set('applications', val)} placeholder={tx('e.g. Edible oil bottling')} addLabel={tx('Add application')} />
            </Field>
            <Field label={tx('Package contents')} hint={tx('What the buyer receives')} tip={FIELD_TIPS.packageContents}>
              <ListEditor value={v.packageContents} onChange={(val) => set('packageContents', val)} placeholder={tx('e.g. Main machine, spare parts kit')} addLabel={tx('Add item')} />
            </Field>
          </div>
        )}

        {section === 'compliance' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <Toggle checked={v.customization} onChange={(val) => set('customization', val)} label={tx('Customization available (OEM / ODM)')} hint={tx('Size, voltage, logo, colour, packaging')} />
            </div>
            {v.customization && (
              <Field label={tx('Customization details')} className="sm:col-span-2">
                <Input value={v.customizationDetails} onChange={(e) => set('customizationDetails', e.target.value)} placeholder={tx('e.g. Logo printing, custom voltage (110/220/380 V), colour on request')} maxLength={500} />
              </Field>
            )}
            <Field label={tx('Country of origin')}>
              <Input value={v.countryOfOrigin} onChange={(e) => set('countryOfOrigin', e.target.value)} placeholder={tx('e.g. China')} maxLength={80} />
            </Field>
            <div className="border-t border-gray-100 pt-4 sm:col-span-2">
              <p className="text-sm font-semibold text-gray-900">{tx('BIS certification (India)')}</p>
              <p className="text-xs text-gray-500">{tx('Many products sold in India need a Bureau of Indian Standards licence. Tell us if yours is covered.')}</p>
              <div className="mt-3 inline-flex flex-wrap rounded-lg border border-gray-200 bg-gray-50 p-1" role="radiogroup" aria-label={tx('BIS certification')}>
                {BIS_OPTIONS.map((o) => (
                  <button
                    key={o.value || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={v.bis.status === o.value}
                    onClick={() => setGroup('bis', 'status', o.value)}
                    className={cx('rounded-md px-3 py-1.5 text-sm font-medium transition', v.bis.status === o.value ? 'bg-white text-gray-900 shadow-sm ring-1 ring-gray-200' : 'text-gray-600 hover:text-gray-900')}
                  >
                    {tx(o.label)}
                  </button>
                ))}
              </div>
            </div>
            {v.bis.status === 'applicable' && (
              <>
                <Field label={tx('Indian Standard (IS) number')} required={!v.bisServiceRequested} hint={v.bisServiceRequested ? tx('Optional. Our team can find it for you.') : undefined} error={errors.bisStandard}>
                  <Input value={v.bis.standard} onChange={(e) => { setGroup('bis', 'standard', e.target.value); setErrors((x) => ({ ...x, bisStandard: undefined })) }} placeholder={tx('e.g. IS 13252 (Part 1):2010')} maxLength={120} />
                </Field>
                <Field label={tx('BIS licence number')} hint={tx('If you already hold one')}>
                  <Input value={v.bis.licenseNumber} onChange={(e) => setGroup('bis', 'licenseNumber', e.target.value)} placeholder="e.g. R-41001234" maxLength={80} />
                </Field>
              </>
            )}
            {v.bis.status && (
              <Field label={tx('BIS note')} className="sm:col-span-2">
                <Input value={v.bis.note} onChange={(e) => setGroup('bis', 'note', e.target.value)} maxLength={500} />
              </Field>
            )}
            {v.bis.status !== 'not_applicable' && (
              <label className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-4 transition-colors sm:col-span-2', v.bisServiceRequested ? 'border-[#F41703]/40 bg-[#F41703]/5' : 'border-gray-200 bg-gray-50 hover:border-gray-300')}>
                <input
                  type="checkbox"
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#F41703]"
                  checked={v.bisServiceRequested}
                  onChange={(e) => set('bisServiceRequested', e.target.checked)}
                />
                <span>
                  <span className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900">
                    {tx('I want help with BIS registration for this product')}
                    {v.bisServiceRequested && <span className="rounded-full bg-[#F41703] px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">{tx('Requested')}</span>}
                  </span>
                  <span className="mt-1 block text-xs leading-relaxed text-gray-600">
                    {tx('Our India compliance team checks whether BIS applies, then guides you through testing, documents and the licence application. We will contact you with the requirements, timeline and fees. There is no obligation.')}
                  </span>
                </span>
              </label>
            )}
            <div className="border-t border-gray-100 pt-4 sm:col-span-2">
              <p className="text-sm font-semibold text-gray-900"><TipTitle tip={CERT_TIP}>{tx('Certificates & test reports')}</TipTitle></p>
              <p className="mb-3 text-xs text-gray-500">{tx('Upload product certificates (CE, RoHS, FDA, UL...) and lab test reports for this product.')}</p>
              {initial?._id ? (
                <ProductCertificates productId={initial._id} />
              ) : (
                <ProductCertificates queue={pendingCerts} onQueueChange={setPendingCerts} />
              )}
            </div>
          </div>
        )}

        {section === 'images' && (
          <div>
            {!features.productImages ? (
              <LockedFeature compact title={tx('Product images')} message={tx('Show buyers what you make.')} plan="Basic" onUpgrade={onUpgrade} />
            ) : initial ? (
              <>
                <p className="mb-3 text-sm text-gray-600">{tx('Clear photos of the actual product on a plain background are verified fastest. The first image is the cover.')}</p>
                <ProductImages product={initial} limit={limits.imagesPerProduct} onChange={onImagesChange} />
              </>
            ) : (
              <p className="rounded-lg bg-gray-50 px-3 py-3 text-sm text-gray-600">{tx('Add the product first. The images step opens right after, so you can upload up to {{n}} photos.', { n: limits.imagesPerProduct })}</p>
            )}
          </div>
        )}

        {section === 'zh' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 sm:col-span-2">{tx('Optional. 填写中文信息，网站中文版将使用这些内容。')}</p>
            <Field label={tx('产品名称 Product name')} className="sm:col-span-2">
              <Input value={v.translationZh.productName} onChange={(e) => setZh('productName', e.target.value)} maxLength={200} />
            </Field>
            <Field label={tx('类别 Category')}><Input value={v.translationZh.category} onChange={(e) => setZh('category', e.target.value)} maxLength={120} /></Field>
            <Field label={tx('子类别 Sub category')}><Input value={v.translationZh.subCategory} onChange={(e) => setZh('subCategory', e.target.value)} maxLength={120} /></Field>
            <Field label={tx('简短描述 Short description')} className="sm:col-span-2">
              <Textarea rows={2} value={v.translationZh.shortDescription} onChange={(e) => setZh('shortDescription', e.target.value)} maxLength={500} />
            </Field>
            <Field label={tx('详细描述 Description')} className="sm:col-span-2">
              <Textarea rows={4} value={v.translationZh.description} onChange={(e) => setZh('description', e.target.value)} maxLength={5000} />
            </Field>
            <Field label={tx('产品特点 Key features')} tip={FIELD_TIPS.features} className="sm:col-span-2">
              <ListEditor value={v.translationZh.features} onChange={(val) => setZh('features', val)} addLabel={tx('添加 Add feature')} />
            </Field>
            <Field label={tx('技术规格 Specifications')} tip={FIELD_TIPS.specs} className="sm:col-span-2">
              <SpecEditor value={v.translationZh.specs} onChange={(val) => setZh('specs', val)} labelPlaceholder="例如 功率" valuePlaceholder={tx('例如 2 kW')} />
            </Field>
            <Field label={tx('应用 Applications')} tip={FIELD_TIPS.applications}><ListEditor value={v.translationZh.applications} onChange={(val) => setZh('applications', val)} addLabel={tx('添加 Add')} /></Field>
            <Field label={tx('包装内容 Package contents')} tip={FIELD_TIPS.packageContents}><ListEditor value={v.translationZh.packageContents} onChange={(val) => setZh('packageContents', val)} addLabel={tx('添加 Add')} /></Field>
            {v.customization && (
              <Field label={tx('定制说明 Customization details')} className="sm:col-span-2">
                <Input value={v.translationZh.customizationDetails} onChange={(e) => setZh('customizationDetails', e.target.value)} maxLength={500} />
              </Field>
            )}
          </div>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}

/* ---------------- section ---------------- */
const ProductsSection = ({ profile, reload, goTo }) => {
  const { features, limits } = profile.subscription
  const [items, setItems] = useState([])
  const [usage, setUsage] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null | 'new' | product
  const [openSection, setOpenSection] = useState('basic')
  const [catalogue, setCatalogue] = useState({ categories: [], subCategories: [], tree: {} })
  const [saving, setSaving] = useState(false)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [query, setQuery] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await listSupplierProducts()
      setItems(res.data)
      setUsage(res.usage)
    } catch (err) {
      setError(apiError(err, 'Could not load your products'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])
  useEffect(() => {
    getProductCategories().then((r) => setCatalogue({ categories: [], subCategories: [], tree: {}, ...(r.data || {}) })).catch(() => {})
  }, [])

  // Website catalogue categories first, then the supplier's own and common suggestions
  const taxonomy = useMemo(
    () => ({
      ...catalogue,
      categories: [...new Set([...catalogue.categories, ...(profile.supplier.capabilities?.categories || []), ...CATEGORY_SUGGESTIONS])]
    }),
    [catalogue, profile.supplier.capabilities?.categories]
  )

  // Columns of the bulk upload sheet (same rules as this product form)
  const bulkColumns = useMemo(
    () => makeColumns({ moqUnits: MOQ_UNITS, currencies: CURRENCIES, ports: ALL_PORTS.map((p) => p.name), categories: taxonomy.categories, subCategories: taxonomy.subCategories || [] }),
    [taxonomy]
  )


  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((p) => `${p.productName} ${p.category} ${p.subCategory || ''} ${p.modelNumber || ''} ${p.specifications}`.toLowerCase().includes(q))
  }, [items, query])

  // Suppliers can save any number of products; the plan limits how many are published on the website
  const maxSaved = usage?.maxProducts || 200
  const atLimit = usage ? usage.listed >= maxSaved : false
  const published = usage ? usage.published ?? items.filter((p) => p.listing?.live).length : 0
  // No products are published until the one-time platform setup fee is paid
  const setupDue = usage?.setupDue > 0
  const publishFull = usage ? !setupDue && published >= usage.limit : false
  const waitingCount = publishFull ? items.filter((p) => p.editable && !p.listing?.live && p.verification?.status !== 'rejected').length : 0
  const isEnterprise = profile.subscription.plan === 'enterprise'
  const featuredFull = usage ? usage.featured >= usage.featuredLimit : true
  const upgrade = () => goTo('subscription')

  const replaceItem = (p) => {
    setItems((list) => list.map((x) => (x._id === p._id ? p : x)))
    setEditing((e) => (e && e !== 'new' && e._id === p._id ? p : e))
  }

  // Certificates chosen before the product existed: upload them now
  const uploadPendingCerts = async (productId, certs) => {
    let failed = 0
    for (const c of certs) {
      try {
        await uploadSupplierDocument(c.file, { ...c.meta, product: productId })
      } catch {
        failed += 1
      }
    }
    if (failed) toast(tx('{{n}} certificate file(s) could not be uploaded. Open the product and upload them again.', { n: failed }), 'error')
    else if (certs.length) toast(tx('{{n}} certificate file(s) uploaded for review.', { n: certs.length }))
  }

  const save = async (values, pendingCerts = []) => {
    setSaving(true)
    try {
      if (editing === 'new') {
        const res = await createSupplierProduct(values)
        setItems((list) => [res.data, ...list])
        if (pendingCerts.length) await uploadPendingCerts(res.data._id, pendingCerts)
        // Straight on to photos, which need a saved product
        if (features.productImages) {
          toast('Product added. Now add some photos.')
          setOpenSection('images')
          setEditing(res.data)
        } else {
          toast('Product added')
          setEditing(null)
        }
      } else {
        const res = await updateSupplierProduct(editing._id, values)
        replaceItem(res.data)
        toast(res.message || 'Product updated')
        setEditing(null)
      }
      load()
      reload()
    } catch (err) {
      toast(apiError(err, 'Could not save the product'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteSupplierProduct(deleting._id)
      setItems((list) => list.filter((p) => p._id !== deleting._id))
      toast('Product removed')
      setDeleting(null)
      load()
      reload()
    } catch (err) {
      toast(apiError(err, 'Could not remove the product'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const openForm = (p, sectionKey = 'basic') => {
    setOpenSection(sectionKey)
    setEditing(p)
  }

  const addButton = (
    <Button icon="plus" className="whitespace-nowrap" onClick={() => openForm('new')} disabled={atLimit} title={atLimit ? tx('You can save up to {{n}} products', { n: maxSaved }) : undefined}>{tx('Add product')}</Button>
  )

  return (
    <div className="space-y-6">
      {usage && (
        <Card bodyClassName="p-5">
          <div className="grid gap-5 md:grid-cols-3">
            <div>
              <p className="text-sm font-medium text-gray-700">{tx('Products saved')}</p>
              <p className="mt-1 text-2xl font-bold text-gray-900">{usage.listed}</p>
              <p className="text-xs text-gray-400">{tx('Add as many as you supply')}</p>
            </div>
            <UsageMeter
              label={tx('Published on website')}
              used={published}
              limit={setupDue ? usage.planLimit : usage.limit}
              hint={setupDue
                ? tx('Goes live once the setup fee is paid')
                : tx('Your {{plan}} publishes up to {{n}} product{{s}}', { plan: tx(profile.subscription.planName || 'plan'), n: usage.limit, s: plural(usage.limit) })}
            />
            {usage.featuredLimit > 0 && <UsageMeter label={tx('Featured products')} used={usage.featured} limit={usage.featuredLimit} />}
          </div>
          {setupDue ? (
            <div className="mt-5 flex flex-col gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-900 sm:flex-row sm:items-center sm:justify-between">
              <p className="flex items-start gap-2">
                <Icon d={ICONS.lock} className="mt-0.5 h-4 w-4 flex-shrink-0" />
                <span>{tx('Your products are saved but not on the website yet. Pay the one-time platform setup fee of {{amount}} and they go live after our team verifies them.', { amount: formatMoney(usage.setupDue, profile.subscription.currency) })}</span>
              </p>
              <Button size="sm" icon="card" onClick={upgrade} className="sm:flex-shrink-0">{tx('Pay setup fee')}</Button>
            </div>
          ) : (
          <div className={cx('mt-5 flex flex-col gap-3 rounded-xl px-4 py-3 text-sm sm:flex-row sm:items-center sm:justify-between', publishFull ? 'bg-indigo-50 text-indigo-900' : 'bg-gray-50 text-gray-600')}>
            <p className="flex items-start gap-2">
              <Icon d={ICONS.info} className="mt-0.5 h-4 w-4 flex-shrink-0" />
              <span>
                {publishFull
                  ? <>
                      {usage.limit === 1 ? tx('Your plan publishes 1 product on the website, and it is in use.') : tx('All {{n}} publishing slots on your plan are in use.', { n: usage.limit })}{' '}
                      {waitingCount > 0
                        ? (waitingCount === 1 ? tx('1 more product is saved and will be published when you upgrade.') : tx('{{n}} more products are saved and will be published when you upgrade.', { n: waitingCount }))
                        : tx('You can keep adding products: they are saved and go live when you upgrade.')}
                    </>
                    : tx('You can add as many products as you like. Your plan publishes up to {{n}} of them on the IndoChinaBridge website after our team verifies them.', { n: usage.limit })}
              </span>
            </p>
            {!isEnterprise && <Button size="sm" icon="star" variant={publishFull ? 'primary' : 'secondary'} onClick={upgrade} className="sm:flex-shrink-0">{tx('Publish more products')}</Button>}
          </div>
          )}
        </Card>
      )}

      <Card
        title={tx('Product catalogue')}
        subtitle={tx('Add every product you can supply. Our team verifies each one, and your plan decides how many are published in the IndoChinaBridge website catalogue.')}
        actions={
          <>
            {features.bulkUpload && <Button variant="secondary" icon="upload" onClick={() => setBulkOpen(true)} disabled={atLimit}>{tx('Bulk upload')}</Button>}
            {addButton}
          </>
        }
        bodyClassName="p-0"
      >
        {error && <div className="p-5"><ErrorBanner message={error} onRetry={load} /></div>}

        {loading ? (
          <div className="flex h-48 items-center justify-center"><Spinner className="h-8 w-8" /></div>
        ) : items.length === 0 ? (
          <EmptyState
            icon="box"
            title={tx('No products yet')}
            message={tx('Add your main products so our sourcing team can match you with buyer requests.')}
            action={<Button icon="plus" onClick={() => openForm('new')}>{tx('Add your first product')}</Button>}
          />
        ) : (
          <>
            {items.length > 5 && (
              <div className="border-b border-gray-100 px-5 py-3 sm:px-6">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder={tx('Search your products')} aria-label={tx('Search your products')} className="max-w-sm" />
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-6 py-3">{tx('Product')}</th>
                    <th className="px-4 py-3">{tx('MOQ')}</th>
                    <th className="px-4 py-3">{tx('Capacity')}</th>
                    <th className="px-4 py-3">{tx('Lead time')}</th>
                    <th className="px-4 py-3">{tx('Indicative price')}</th>
                    <th className="px-6 py-3 text-right"><span className="sr-only">{tx('Actions')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((p) => (
                    <tr key={p._id} className="align-top hover:bg-gray-50/60">
                      <td className="px-6 py-4">
                        <div className="flex gap-3">
                          {features.productImages && (
                            <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                              {p.images?.[0] ? <img src={p.images[0].url} alt="" className="h-full w-full object-cover" /> : <Icon d={ICONS.image} className="h-5 w-5 text-gray-300" />}
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900">{p.productName}</p>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5">
                              {p.verification && (
                                <Badge className={REVIEW_STATUS[p.verification.status]?.badge}>
                                  <Icon d={ICONS[REVIEW_STATUS[p.verification.status]?.icon || 'info']} className="h-3 w-3" strokeWidth={2.2} />
                                  {tx(REVIEW_STATUS[p.verification.status]?.label)}
                                </Badge>
                              )}
                              {p.listing?.live && (
                                <a href={`/product/${p.listing.slug}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-emerald-700 hover:underline">
                                  {tx('Live on website ↗')}
                                </a>
                              )}
                              {publishFull && p.editable && !p.listing?.live && p.verification?.status !== 'rejected' && (
                                <button type="button" onClick={upgrade} title={tx('Your plan\'s publishing slots are full. Upgrade to publish this product.')}>
                                  <Badge className="bg-indigo-50 text-indigo-700 ring-indigo-200"><Icon d={ICONS.lock} className="h-3 w-3" strokeWidth={2.2} />{tx('Not published · plan limit')}</Badge>
                                </button>
                              )}
                              {p.isFeatured && <Badge className="bg-amber-50 text-amber-700 ring-amber-200"><Icon d={ICONS.star} className="h-3 w-3" strokeWidth={2.2} />{tx('Featured')}</Badge>}
                              {p.category && <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700">{[p.category, p.subCategory].filter(Boolean).map((c) => tx(c)).join(' › ')}</span>}
                              {p.customization && <span className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">{tx('Customizable')}</span>}
                              {p.images?.length > 1 && <span className="text-xs text-gray-400">{tx('{{n}} images', { n: p.images.length })}</span>}
                              {!p.editable && <Badge className="bg-gray-50 text-gray-500 ring-gray-200">{tx('Added by IndoChinaBridge')}</Badge>}
                            </div>
                            {p.verification?.status === 'rejected' && p.verification.notes && (
                              <p className="mt-1.5 max-w-md text-xs text-red-700"><b>{tx('Changes needed:')}</b> {p.verification.notes}</p>
                            )}
                            {(p.shortDescription || p.specifications) && <p className="mt-1.5 line-clamp-2 max-w-md text-xs text-gray-500">{p.shortDescription || p.specifications}</p>}
                            {p.editable && missingCount(p) > 0 && (
                              <button type="button" onClick={() => openForm(p, sectionOf(firstMissing(p)))} className="mt-1.5 text-xs font-semibold text-amber-700 hover:underline">
                                {tx('{{n}} required field{{s}} missing · complete listing', { n: missingCount(p), s: plural(missingCount(p)) })}
                              </button>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">{p.moq !== null && p.moq !== undefined ? `${Number(p.moq).toLocaleString()} ${tx(p.moqUnit || '')}` : '—'}</td>
                      <td className="px-4 py-4 text-gray-700">{p.monthlyCapacity || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">{p.leadTimeDays !== null && p.leadTimeDays !== undefined ? tx('{{n}} days', { n: p.leadTimeDays }) : '—'}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">{fmtPrice(p)}</td>
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        {p.editable ? (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" icon="edit" onClick={() => openForm(p)}>{tx('Edit')}</Button>
                            <Button variant="ghost" size="sm" icon="trash" onClick={() => setDeleting(p)} aria-label={tx('Remove {{name}}', { name: p.productName })} />
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">{tx('Read only')}</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-500">{tx('No products match "{{query}}"', { query })}</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {!features.bulkUpload && items.length > 0 && (
        <LockedFeature compact title={tx('Bulk product upload')} message={tx('Import up to 50 products at once from a spreadsheet.')} plan="Enterprise" onUpgrade={upgrade} />
      )}

      <ProductForm
        open={!!editing}
        initial={editing && editing !== 'new' ? editing : null}
        initialSection={openSection}
        saving={saving}
        onSave={save}
        onClose={() => !saving && setEditing(null)}
        taxonomy={taxonomy}
        supplierCountry={profile.supplier.country}
        features={features}
        limits={limits}
        featuredFull={featuredFull}
        onImagesChange={replaceItem}
        onUpgrade={() => { setEditing(null); upgrade() }}
      />
      <BulkProductUpload
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        columns={bulkColumns}
        existing={items}
        categories={catalogue.categories}
        maxRows={50}
        remaining={usage ? Math.max(maxSaved - usage.listed, 0) : 0}
        submit={async (rows) => (await bulkCreateSupplierProducts(rows)).data}
        onDone={() => { load(); reload() }}
      />
      <ConfirmDialog
        open={!!deleting}
        title={tx('Remove product')}
        confirmLabel={tx('Remove')}
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
        message={<p><Rich text="Remove <b>{{name}}</b> from your catalogue?" vars={{ name: deleting?.productName }} /></p>}
      />
    </div>
  )
}

export default ProductsSection
