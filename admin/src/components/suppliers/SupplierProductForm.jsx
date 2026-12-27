import React, { useEffect, useRef, useState } from 'react'
import { uploadImage } from '../../services/uploadApi'
import { CURRENCIES, INCOTERMS } from '../../utils/supplierConstants'
import {
  BIS_OPTIONS, EMPTY_PRODUCT, MOQ_UNITS, REQUIRED, sectionOf, toProductBody, toProductForm, validateProduct
} from '../../utils/supplierProductForm'
import { Button, Checkbox, Field, Icon, Input, Modal, Select, Textarea, TipTitle, cx, toast } from './ui'
import SupplierDocUploader from './SupplierDocUploader'

// Hover help, the same wording suppliers see on the portal
const CERT_TIP = {
  title: 'Certificates & test reports',
  text: 'Proof that this product meets quality and safety standards. Buyers in India often ask for these before ordering.',
  listTitle: 'What you can upload',
  examples: ['Product certificates such as CE, RoHS, FDA, UL or BIS', 'Lab test reports from SGS, TÜV, Intertek or similar', 'Material or safety reports, such as food-grade or MSDS'],
  avoid: 'Company-level documents like the business licence or ISO 9001. Upload those in Company information.'
}
const FIELD_TIPS = {
  features: {
    title: 'Key features',
    text: 'Short selling points that make this product stand out. Buyers see these first, so lead with the strongest advantages. One feature per line, each under about 10 words.',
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
    text: 'Industries, products or jobs this product is used for. This helps buyers in those industries find it in search.',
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

const SECTIONS = [
  { key: 'basic', label: 'Product details' },
  { key: 'supply', label: 'Supply & pricing' },
  { key: 'specs', label: 'Features & specs' },
  { key: 'compliance', label: 'Customization & BIS' },
  { key: 'images', label: 'Images' },
  { key: 'zh', label: 'Chinese (中文)' }
]

/* ---------------- small editors ---------------- */
export const ListEditor = ({ value, onChange, placeholder, addLabel, max = 30 }) => (
  <div className="space-y-2">
    {value.map((item, i) => (
      <div key={i} className="flex gap-2">
        <Input value={item} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} placeholder={placeholder} maxLength={300} />
        <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg px-2 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label="Remove">
          <Icon name="trash" className="h-4 w-4" />
        </button>
      </div>
    ))}
    {value.length < max && (
      <Button size="sm" variant="secondary" icon="plus" onClick={() => onChange([...value, ''])}>{addLabel}</Button>
    )}
  </div>
)

export const SpecEditor = ({ value, onChange, labelPlaceholder = 'e.g. Power', valuePlaceholder = 'e.g. 2 kW' }) => (
  <div className="space-y-2">
    {value.map((s, i) => (
      <div key={i} className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] gap-2">
        <Input value={s.label} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} placeholder={labelPlaceholder} maxLength={80} aria-label="Specification name" />
        <Input value={s.value} onChange={(e) => onChange(value.map((x, j) => (j === i ? { ...x, value: e.target.value } : x)))} placeholder={valuePlaceholder} maxLength={500} aria-label="Specification value" />
        <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg px-2 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label="Remove specification">
          <Icon name="trash" className="h-4 w-4" />
        </button>
      </div>
    ))}
    {value.length < 40 && (
      <Button size="sm" variant="secondary" icon="plus" onClick={() => onChange([...value, { label: '', value: '' }])}>Add specification</Button>
    )}
  </div>
)

const SectionTitle = ({ children, hint }) => (
  <div className="sm:col-span-2">
    <h4 className="text-sm font-bold text-gray-900">{children}</h4>
    {hint && <p className="text-xs text-gray-500">{hint}</p>}
  </div>
)

/* ---------------- images (uploaded by the team) ---------------- */
const ImagesEditor = ({ value, onChange }) => {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)
  const upload = async (files) => {
    const list = [...(files || [])].slice(0, 20 - value.length)
    if (!list.length) return
    setBusy(true)
    const added = []
    for (const file of list) {
      if (!file.type.startsWith('image/')) { toast(`${file.name}: not an image`, 'error'); continue }
      if (file.size > 5 * 1024 * 1024) { toast(`${file.name}: larger than 5 MB`, 'error'); continue }
      const res = await uploadImage(file)
      if (res.success) added.push({ url: res.imageUrl, publicId: res.publicId })
      else toast(res.message || `Could not upload ${file.name}`, 'error')
    }
    onChange([...value, ...added])
    setBusy(false)
    if (ref.current) ref.current.value = ''
  }
  const makeCover = (i) => onChange([value[i], ...value.filter((_, j) => j !== i)])
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-3">
        {value.map((img, i) => (
          <div key={img.url} className="group relative h-24 w-24 overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
            <img src={img.url} alt="" className="h-full w-full object-cover" />
            {i === 0 ? (
              <span className="absolute bottom-1 left-1 rounded bg-black/60 px-1.5 py-0.5 text-[10px] font-semibold text-white">Cover</span>
            ) : (
              <button type="button" onClick={() => makeCover(i)} className="absolute bottom-1 left-1 rounded bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-gray-700 opacity-0 transition group-hover:opacity-100">Make cover</button>
            )}
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="absolute right-1 top-1 rounded-md bg-black/60 p-1 text-white opacity-0 transition group-hover:opacity-100 focus:opacity-100" aria-label="Remove image">
              <Icon name="close" className="h-3 w-3" />
            </button>
          </div>
        ))}
        {value.length < 20 && (
          <button type="button" onClick={() => ref.current?.click()} disabled={busy} className="flex h-24 w-24 flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-xs text-gray-500 transition hover:border-[#F41703] hover:text-[#F41703]">
            {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /> : <Icon name="plus" className="h-5 w-5" />}
            {busy ? 'Uploading' : 'Add images'}
          </button>
        )}
      </div>
      <p className="text-xs text-gray-400">{value.length} of 20 · JPG, PNG or WEBP up to 5 MB · the first image is the cover photo</p>
      <input ref={ref} type="file" multiple accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => upload(e.target.files)} />
    </div>
  )
}

/**
 * Add / edit a supplier product with every catalogue field plus supply terms.
 * props: open, initial (record or null), supplierName, taxonomy {categories, subCategories, tree},
 *        saving, onSave(body, certificates), onClose, renderLink(value, onChange) (catalogue picker)
 *        supplierId: saved supplier, so a saved product's certificates upload straight away.
 *        Otherwise chosen certificate files are passed to onSave to upload after saving.
 */
const SupplierProductForm = ({ open, initial, supplierName, taxonomy, saving, onSave, onClose, renderLink, supplierId }) => {
  const [f, setF] = useState(EMPTY_PRODUCT)
  const [certs, setCerts] = useState([])
  const savedProductId = supplierId && initial?._id && !String(initial._id).startsWith('draft-') ? initial._id : null
  const [section, setSection] = useState('basic')
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (!open) return
    setF(initial ? toProductForm(initial) : EMPTY_PRODUCT)
    setSection('basic')
    setErrors({})
    setCerts(initial?.certificates || [])
  }, [open, initial?._id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Linking to a website catalogue product fills empty listing fields from it
  const pickCatalogue = (p) =>
    setF((s) => ({
      ...s,
      product: p,
      productName: p && !s.productName ? p.productName : s.productName,
      category: p && !s.category ? p.category || '' : s.category,
      subCategory: p && !s.subCategory ? p.subCategory || '' : s.subCategory
    }))

  const set = (k, v) => {
    setF((s) => ({ ...s, [k]: v }))
    if (errors[k]) setErrors((e) => ({ ...e, [k]: undefined }))
  }
  const setGroup = (g, k, v) => setF((s) => ({ ...s, [g]: { ...s[g], [k]: v } }))
  const setZh = (k, v) => setGroup('translationZh', k, v)

  const subOptions = (f.category && taxonomy.tree?.[f.category]) || taxonomy.subCategories || []
  const errorSections = new Set(Object.keys(errors).filter((k) => errors[k]).map(sectionOf))

  const submit = (e) => {
    e?.preventDefault()
    const errs = validateProduct(f)
    setErrors(errs)
    const first = Object.keys(errs)[0]
    if (first) {
      setSection(sectionOf(first))
      return toast(`Please complete the required fields (${Object.keys(errs).length})`, 'error')
    }
    onSave(toProductBody(f), savedProductId ? [] : certs)
  }

  const req = (k) => !!REQUIRED[k]

  return (
    <Modal
      open={open}
      size="lg"
      title={initial?._id ? 'Edit product' : 'Add product'}
      subtitle={supplierName}
      onClose={onClose}
      footer={
        <>
          <span className="mr-auto text-xs text-gray-500"><span className="text-[#F41703]">*</span> Required</span>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" form="supplier-product-form" loading={saving}>{initial?._id ? 'Save changes' : 'Add product'}</Button>
        </>
      }
    >
      <form id="supplier-product-form" onSubmit={submit} noValidate className="space-y-5">
        {renderLink && (
          <Field label="Link to website catalogue product" hint="Optional. Link when this product is already listed on the website.">
            {renderLink(f.product, pickCatalogue)}
          </Field>
        )}

        <div className="overflow-x-auto border-b border-gray-200">
          <nav className="-mb-px flex min-w-max gap-1" role="tablist">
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
                {s.label}
                {errorSections.has(s.key) && <span className="h-1.5 w-1.5 rounded-full bg-red-500" title="Has missing fields" />}
                {s.key === 'images' && f.images.length > 0 && <span className="rounded-full bg-gray-100 px-1.5 text-[10px] text-gray-500">{f.images.length}</span>}
              </button>
            ))}
          </nav>
        </div>

        {section === 'basic' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" required error={errors.productName} className="sm:col-span-2">
              <Input value={f.productName} onChange={(e) => set('productName', e.target.value)} placeholder="e.g. 4K PTZ conference camera" maxLength={200} />
            </Field>
            <Field label="Category" required={req('category')} error={errors.category} hint="Website catalogue category">
              <Input list="spf-categories" value={f.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. Conference Device" maxLength={120} autoComplete="off" />
            </Field>
            <Field label="Sub category" required={req('subCategory')} error={errors.subCategory} hint="Listed under this in the website menu">
              <Input list="spf-sub-categories" value={f.subCategory} onChange={(e) => set('subCategory', e.target.value)} placeholder="e.g. Conference Cameras" maxLength={120} autoComplete="off" />
            </Field>
            <Field label="Model number">
              <Input value={f.modelNumber} onChange={(e) => set('modelNumber', e.target.value)} placeholder="e.g. VC-4K20" maxLength={120} />
            </Field>
            <Field label="Brand">
              <Input value={f.brandName} onChange={(e) => set('brandName', e.target.value)} placeholder="Brand or OEM" maxLength={120} />
            </Field>
            <Field label="Short description" required error={errors.shortDescription} hint={`${f.shortDescription.length}/500 · shown under the product title`} className="sm:col-span-2">
              <Textarea rows={2} value={f.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} maxLength={500} />
            </Field>
            <Field label="Description" hint="Full product description" className="sm:col-span-2">
              <Textarea rows={5} value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={5000} />
            </Field>
            <datalist id="spf-categories">{(taxonomy.categories || []).map((c) => <option key={c} value={c} />)}</datalist>
            <datalist id="spf-sub-categories">{subOptions.map((c) => <option key={c} value={c} />)}</datalist>
          </div>
        )}

        {section === 'supply' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="grid grid-cols-[1fr_140px] gap-2">
              <Field label="MOQ" required error={errors.moq}>
                <Input type="number" min="0" inputMode="numeric" value={f.moq} onChange={(e) => set('moq', e.target.value)} />
              </Field>
              <Field label="MOQ unit" required error={errors.moqUnit}>
                <Input list="spf-moq-units" value={f.moqUnit} onChange={(e) => set('moqUnit', e.target.value)} maxLength={30} />
              </Field>
            </div>
            <Field label="Monthly capacity" required error={errors.monthlyCapacity}>
              <Input value={f.monthlyCapacity} onChange={(e) => set('monthlyCapacity', e.target.value)} placeholder="e.g. 5,000 pcs / month" maxLength={120} />
            </Field>
            <Field label="Lead time (days)" required error={errors.leadTimeDays} hint="From order confirmation to ready for dispatch">
              <Input type="number" min="0" inputMode="numeric" value={f.leadTimeDays} onChange={(e) => set('leadTimeDays', e.target.value)} />
            </Field>
            <div className="grid grid-cols-[110px_1fr] gap-2">
              <Field label="Currency">
                <Select value={f.currency} onChange={(e) => set('currency', e.target.value)} options={CURRENCIES} />
              </Field>
              <Field label="Indicative unit price" error={errors.indicativePrice}>
                <Input type="number" min="0" step="any" inputMode="decimal" value={f.indicativePrice} onChange={(e) => set('indicativePrice', e.target.value)} />
              </Field>
            </div>
            <Field label="Price terms (Incoterm)">
              <Select value={f.incoterm} onChange={(e) => set('incoterm', e.target.value)} options={INCOTERMS} placeholder="Not specified" />
            </Field>
            <Field label="Port of loading">
              <Input value={f.portOfLoading} onChange={(e) => set('portOfLoading', e.target.value)} placeholder="e.g. Ningbo" maxLength={120} />
            </Field>
            <Field label="HS code">
              <Input value={f.hsCode} onChange={(e) => set('hsCode', e.target.value)} placeholder="e.g. 8525.89" maxLength={20} />
            </Field>
            <Field label="Warranty">
              <Input value={f.warranty} onChange={(e) => set('warranty', e.target.value)} placeholder="e.g. 2 years" maxLength={300} />
            </Field>
            <div className="space-y-2">
              <Checkbox label="Samples available" checked={f.sampleAvailable} onChange={(v) => set('sampleAvailable', v)} />
              {f.sampleAvailable && (
                <Field label={`Sample cost (${f.currency})`} error={errors.sampleCost} hint="Leave empty if free">
                  <Input type="number" min="0" step="any" value={f.sampleCost} onChange={(e) => set('sampleCost', e.target.value)} />
                </Field>
              )}
            </div>
            <Field label="Packaging details">
              <Textarea rows={2} value={f.packagingDetails} onChange={(e) => set('packagingDetails', e.target.value)} placeholder="e.g. 1 pc per carton, 20 cartons per pallet" maxLength={1000} />
            </Field>
            <div className="border-t border-gray-100 pt-4 sm:col-span-2">
              <SectionTitle hint="Never shown to the supplier or on the website">Internal</SectionTitle>
              <div className="mt-3 space-y-3">
                <Checkbox label="Preferred supplier for this product" checked={f.isPreferred} onChange={(v) => set('isPreferred', v)} />
                <Field label="Notes">
                  <Textarea rows={2} value={f.notes} onChange={(e) => set('notes', e.target.value)} maxLength={2000} />
                </Field>
              </div>
            </div>
            <datalist id="spf-moq-units">{MOQ_UNITS.map((u) => <option key={u} value={u} />)}</datalist>
          </div>
        )}

        {section === 'specs' && (
          <div className="grid gap-5 sm:grid-cols-2">
            <Field label="Key features" className="sm:col-span-2" tip={FIELD_TIPS.features}>
              <ListEditor value={f.features} onChange={(v) => set('features', v)} placeholder="e.g. 4K ultra-HD video at 30 fps" addLabel="Add feature" />
            </Field>
            <Field label="Technical specifications" className="sm:col-span-2" tip={FIELD_TIPS.specs}>
              <SpecEditor value={f.specs} onChange={(v) => set('specs', v)} />
            </Field>
            <Field label="Applications" tip={FIELD_TIPS.applications}>
              <ListEditor value={f.applications} onChange={(v) => set('applications', v)} placeholder="e.g. Conference rooms" addLabel="Add application" />
            </Field>
            <Field label="Package contents" tip={FIELD_TIPS.packageContents}>
              <ListEditor value={f.packageContents} onChange={(v) => set('packageContents', v)} placeholder="e.g. Camera unit" addLabel="Add item" />
            </Field>
          </div>
        )}

        {section === 'compliance' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <SectionTitle>Customization</SectionTitle>
            <div className="sm:col-span-2">
              <Checkbox label="Customization available (OEM / ODM)" checked={f.customization} onChange={(v) => set('customization', v)} />
            </div>
            {f.customization && (
              <Field label="Customization details" className="sm:col-span-2">
                <Input value={f.customizationDetails} onChange={(e) => set('customizationDetails', e.target.value)} placeholder="e.g. Logo, colour, voltage and packaging on request" maxLength={500} />
              </Field>
            )}
            <Field label="Country of origin">
              <Input value={f.countryOfOrigin} onChange={(e) => set('countryOfOrigin', e.target.value)} placeholder="e.g. China" maxLength={80} />
            </Field>

            <div className="border-t border-gray-100 pt-4 sm:col-span-2">
              <SectionTitle hint="Bureau of Indian Standards. Shown on the product page once published.">BIS certification (India)</SectionTitle>
              <div className="mt-3 inline-flex rounded-lg border border-gray-300 bg-gray-50 p-1" role="radiogroup" aria-label="BIS certification">
                {BIS_OPTIONS.map((o) => (
                  <button
                    key={o.value || 'none'}
                    type="button"
                    role="radio"
                    aria-checked={f.bis.status === o.value}
                    onClick={() => setGroup('bis', 'status', o.value)}
                    className={cx('rounded-md px-3 py-1.5 text-sm font-medium transition-colors', f.bis.status === o.value ? 'bg-white text-gray-900 shadow-sm ring-1 ring-gray-200' : 'text-gray-600 hover:text-gray-900')}
                  >
                    {o.label}
                  </button>
                ))}
              </div>
            </div>
            {f.bis.status === 'applicable' && (
              <>
                <Field label="Indian Standard (IS) number" required={!f.bisServiceRequested} error={errors.bisStandard}>
                  <Input value={f.bis.standard} onChange={(e) => { setGroup('bis', 'standard', e.target.value); setErrors((x) => ({ ...x, bisStandard: undefined })) }} placeholder="e.g. IS 13252 (Part 1):2010" maxLength={120} />
                </Field>
                <Field label="BIS licence number">
                  <Input value={f.bis.licenseNumber} onChange={(e) => setGroup('bis', 'licenseNumber', e.target.value)} placeholder="e.g. R-41001234" maxLength={80} />
                </Field>
              </>
            )}
            {f.bis.status && (
              <Field label="BIS note" className="sm:col-span-2">
                <Input value={f.bis.note} onChange={(e) => setGroup('bis', 'note', e.target.value)} maxLength={500} />
              </Field>
            )}
            {f.bis.status !== 'not_applicable' && (
              <div className="sm:col-span-2">
                <Checkbox label="Supplier wants our BIS registration service" checked={f.bisServiceRequested} onChange={(v) => set('bisServiceRequested', v)} />
              </div>
            )}
            <div className="border-t border-gray-100 pt-4 sm:col-span-2">
              <p className="text-sm font-semibold text-gray-900"><TipTitle tip={CERT_TIP}>Certificates & test reports</TipTitle></p>
              <p className="mb-3 text-xs text-gray-500">Product certificates (CE, RoHS, FDA, UL...) and lab test reports for this product.</p>
              {savedProductId ? (
                <SupplierDocUploader key={savedProductId} supplierId={supplierId} productId={savedProductId} types={['product_certificate', 'test_report']} />
              ) : (
                <SupplierDocUploader
                  key={initial?._id || 'new'}
                  types={['product_certificate', 'test_report']}
                  queue={certs}
                  onQueueChange={setCerts}
                  text={{ saveLabel: initial ? 'Save product' : 'Add product' }}
                />
              )}
            </div>
          </div>
        )}

        {section === 'images' && <ImagesEditor value={f.images} onChange={(v) => set('images', v)} />}

        {section === 'zh' && (
          <div className="grid gap-4 sm:grid-cols-2">
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 sm:col-span-2">Optional. Used for the Chinese version of the website listing when the product is published.</p>
            <Field label="产品名称 Product name" className="sm:col-span-2">
              <Input value={f.translationZh.productName} onChange={(e) => setZh('productName', e.target.value)} maxLength={200} />
            </Field>
            <Field label="类别 Category">
              <Input value={f.translationZh.category} onChange={(e) => setZh('category', e.target.value)} maxLength={120} />
            </Field>
            <Field label="子类别 Sub category">
              <Input value={f.translationZh.subCategory} onChange={(e) => setZh('subCategory', e.target.value)} maxLength={120} />
            </Field>
            <Field label="简短描述 Short description" className="sm:col-span-2">
              <Textarea rows={2} value={f.translationZh.shortDescription} onChange={(e) => setZh('shortDescription', e.target.value)} maxLength={500} />
            </Field>
            <Field label="描述 Description" className="sm:col-span-2">
              <Textarea rows={4} value={f.translationZh.description} onChange={(e) => setZh('description', e.target.value)} maxLength={5000} />
            </Field>
            <Field label="产品特点 Features" className="sm:col-span-2">
              <ListEditor value={f.translationZh.features} onChange={(v) => setZh('features', v)} addLabel="Add feature" />
            </Field>
            <Field label="技术规格 Specifications" className="sm:col-span-2">
              <SpecEditor value={f.translationZh.specs} onChange={(v) => setZh('specs', v)} labelPlaceholder="例如 功率" valuePlaceholder="例如 2 kW" />
            </Field>
            <Field label="应用 Applications">
              <ListEditor value={f.translationZh.applications} onChange={(v) => setZh('applications', v)} addLabel="Add application" />
            </Field>
            <Field label="包装内容 Package contents">
              <ListEditor value={f.translationZh.packageContents} onChange={(v) => setZh('packageContents', v)} addLabel="Add item" />
            </Field>
            {f.customization && (
              <Field label="定制说明 Customization details" className="sm:col-span-2">
                <Input value={f.translationZh.customizationDetails} onChange={(e) => setZh('customizationDetails', e.target.value)} maxLength={500} />
              </Field>
            )}
          </div>
        )}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}

export default SupplierProductForm
