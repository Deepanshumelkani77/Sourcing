import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  addSupplierProductImage,
  apiError,
  bulkCreateSupplierProducts,
  createSupplierProduct,
  deleteSupplierProduct,
  deleteSupplierProductImage,
  listSupplierProducts,
  updateSupplierProduct
} from '../../../services/supplierPortalApi'
import { CATEGORY_SUGGESTIONS, CURRENCIES, MOQ_UNITS } from '../../../utils/supplierOptions'
import {
  Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, ICONS, Icon, Input, LockedFeature, Modal, Select,
  Spinner, Textarea, Toggle, UsageMeter, cx, toast
} from './ui'

const EMPTY = {
  productName: '',
  category: '',
  specifications: '',
  moq: '',
  moqUnit: 'pcs',
  monthlyCapacity: '',
  leadTimeDays: '',
  indicativePrice: '',
  currency: 'USD',
  customization: false,
  isFeatured: false,
  notes: ''
}

const toForm = (p) => {
  const out = { ...EMPTY }
  Object.keys(EMPTY).forEach((k) => {
    if (p[k] !== undefined && p[k] !== null) out[k] = typeof EMPTY[k] === 'string' ? String(p[k]) : p[k]
  })
  return out
}

const fmtPrice = (p) =>
  p.indicativePrice === null || p.indicativePrice === undefined
    ? '—'
    : `${p.currency || 'USD'} ${Number(p.indicativePrice).toLocaleString('en-US', { maximumFractionDigits: 4 })}`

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
              aria-label="Remove image"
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
            Add
          </button>
        )}
      </div>
      <p className="mt-2 text-xs text-gray-400">{images.length} of {limit} images · JPG, PNG or WEBP · up to 5 MB each</p>
      <input ref={ref} type="file" accept={IMAGE_TYPES.join(',')} className="hidden" onChange={(e) => upload(e.target.files?.[0])} aria-label="Add product image" />
    </div>
  )
}

/* ---------------- add / edit form ---------------- */
const ProductForm = ({ open, initial, saving, onSave, onClose, categories, features, limits, featuredFull, onImagesChange, onUpgrade }) => {
  const [v, setV] = useState(EMPTY)
  const [error, setError] = useState('')
  // Reset only when a different product opens, so adding images doesn't wipe unsaved edits
  useEffect(() => {
    if (open) {
      setV(initial ? toForm(initial) : EMPTY)
      setError('')
    }
  }, [open, initial?._id]) // eslint-disable-line react-hooks/exhaustive-deps
  const set = (k, val) => setV((s) => ({ ...s, [k]: val }))
  const specsLocked = !features.productSpecifications

  const submit = (e) => {
    e?.preventDefault()
    if (!v.productName.trim()) return setError('Product name is required')
    for (const [k, label] of [['moq', 'MOQ'], ['leadTimeDays', 'Lead time'], ['indicativePrice', 'Price']]) {
      if (v[k] !== '' && (Number.isNaN(Number(v[k])) || Number(v[k]) < 0)) return setError(`${label} must be a positive number`)
    }
    const body = { ...v }
    if (!features.featuredPlacement) delete body.isFeatured
    if (specsLocked) delete body.specifications
    onSave(body)
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={initial ? 'Edit product' : 'Add product'}
      subtitle="Indicative details help our team match you with buyer requests."
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button icon="check" loading={saving} onClick={submit}>{initial ? 'Save product' : 'Add product'}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="grid gap-4 sm:grid-cols-2" noValidate>
        {initial?.verification?.status === 'rejected' && initial.verification.notes && (
          <div className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800 sm:col-span-2">
            <p className="font-semibold">Our team asked for changes</p>
            <p className="mt-0.5">{initial.verification.notes}</p>
            <p className="mt-1 text-xs text-red-700">Saving your changes sends the product back for review.</p>
          </div>
        )}
        {initial?.verification?.status === 'verified' && (
          <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600 sm:col-span-2">
            Changing the name, category, specifications, MOQ, customization or images sends this product back for review.
            {initial.listing?.live ? ' Your website listing stays online meanwhile.' : ''}
          </p>
        )}
        <Field label="Product name" required className="sm:col-span-2">
          <Input value={v.productName} onChange={(e) => set('productName', e.target.value)} placeholder="e.g. Automatic liquid filling machine" maxLength={200} autoFocus />
        </Field>
        <Field label="Category">
          <Input value={v.category} onChange={(e) => set('category', e.target.value)} list="portal-product-categories" placeholder="e.g. Packaging Machinery" />
        </Field>
        <Field label="Monthly capacity">
          <Input value={v.monthlyCapacity} onChange={(e) => set('monthlyCapacity', e.target.value)} placeholder="e.g. 30 sets / month" />
        </Field>
        <div className="grid grid-cols-[1fr_110px] gap-2">
          <Field label="MOQ"><Input type="number" min={0} inputMode="numeric" value={v.moq} onChange={(e) => set('moq', e.target.value)} /></Field>
          <Field label="Unit"><Select value={v.moqUnit} onChange={(e) => set('moqUnit', e.target.value)} options={MOQ_UNITS} /></Field>
        </div>
        <Field label="Lead time (days)">
          <Input type="number" min={0} inputMode="numeric" value={v.leadTimeDays} onChange={(e) => set('leadTimeDays', e.target.value)} />
        </Field>
        <div className="grid grid-cols-[110px_1fr] gap-2">
          <Field label="Currency"><Select value={v.currency} onChange={(e) => set('currency', e.target.value)} options={CURRENCIES} /></Field>
          <Field label="Indicative unit price" hint="Optional, FOB or EXW"><Input type="number" min={0} step="any" inputMode="decimal" value={v.indicativePrice} onChange={(e) => set('indicativePrice', e.target.value)} /></Field>
        </div>
        <div className="flex items-center">
          <Toggle checked={v.customization} onChange={(val) => set('customization', val)} label="Customization available" hint="Size, voltage, branding, packaging" />
        </div>

        <Field label="Key specifications" className="sm:col-span-2" hint={specsLocked ? 'Product specifications are included from the Basic plan.' : undefined}>
          <Textarea
            rows={4}
            value={v.specifications}
            onChange={(e) => set('specifications', e.target.value)}
            disabled={specsLocked}
            placeholder={specsLocked ? 'Upgrade to Basic to add specifications' : 'Model, capacity, dimensions, materials, power, certifications...'}
          />
        </Field>

        {features.featuredPlacement && (
          <div className="sm:col-span-2">
            <Toggle
              checked={v.isFeatured}
              onChange={(val) => set('isFeatured', val)}
              disabled={!v.isFeatured && featuredFull && !initial?.isFeatured}
              label="Feature this product"
              hint={!v.isFeatured && featuredFull && !initial?.isFeatured ? `You've used all ${limits.featuredProducts} featured slots. Unfeature another product first.` : `Featured products get priority placement (${limits.featuredProducts} slots on your plan).`}
            />
          </div>
        )}

        <Field label="Notes" className="sm:col-span-2">
          <Textarea value={v.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Anything else our sourcing team should know" />
        </Field>

        <div className="sm:col-span-2">
          <p className="mb-1.5 text-sm font-medium text-gray-700">Product images</p>
          {!features.productImages ? (
            <LockedFeature compact title="Product images" message="Show buyers what you make." plan="Basic" onUpgrade={onUpgrade} />
          ) : initial ? (
            <ProductImages product={initial} limit={limits.imagesPerProduct} onChange={onImagesChange} />
          ) : (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">Save the product first, then open it again to add up to {limits.imagesPerProduct} images.</p>
          )}
        </div>

        <datalist id="portal-product-categories">
          {categories.map((c) => <option key={c} value={c} />)}
        </datalist>
        {error && <p role="alert" className="text-sm text-red-600 sm:col-span-2">{error}</p>}
        <button type="submit" className="hidden" />
      </form>
    </Modal>
  )
}

/* ---------------- bulk upload (Enterprise) ---------------- */
const CSV_COLUMNS = ['productName', 'category', 'specifications', 'moq', 'moqUnit', 'monthlyCapacity', 'leadTimeDays', 'indicativePrice', 'currency', 'customization', 'notes']
const HEADER_ALIASES = {
  productname: 'productName', product: 'productName', name: 'productName',
  category: 'category', specifications: 'specifications', specs: 'specifications',
  moq: 'moq', moqunit: 'moqUnit', unit: 'moqUnit',
  monthlycapacity: 'monthlyCapacity', capacity: 'monthlyCapacity',
  leadtimedays: 'leadTimeDays', leadtime: 'leadTimeDays',
  indicativeprice: 'indicativePrice', price: 'indicativePrice', unitprice: 'indicativePrice',
  currency: 'currency', customization: 'customization', customizable: 'customization', notes: 'notes'
}

// Small RFC 4180 parser: quoted fields, escaped quotes, commas and newlines inside quotes
const parseCsv = (text) => {
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1 }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === ',') { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows.filter((r) => r.some((x) => String(x).trim()))
}

const rowsFromCsv = (text) => {
  const [header, ...body] = parseCsv(text.replace(/^﻿/, ''))
  if (!header) return { rows: [], unknown: [] }
  const keys = header.map((h) => HEADER_ALIASES[String(h).toLowerCase().replace(/[^a-z]/g, '')] || null)
  if (!keys.includes('productName')) throw new Error('The file needs a "productName" column')
  const rows = body.map((cells) => {
    const o = {}
    keys.forEach((k, i) => {
      if (!k) return
      const val = String(cells[i] ?? '').trim()
      if (k === 'customization') o[k] = /^(yes|y|true|1)$/i.test(val)
      else if (val !== '') o[k] = val
    })
    return o
  })
  return { rows, unknown: header.filter((h, i) => !keys[i]) }
}

const TEMPLATE = `${CSV_COLUMNS.join(',')}\nAutomatic liquid filling machine,Packaging Machinery,"4 heads, 2 kW, SUS304",1,sets,30 sets / month,25,6800,USD,yes,\n`

const BulkUpload = ({ open, onClose, remaining, onDone }) => {
  const [parsed, setParsed] = useState(null)
  const [fileName, setFileName] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState(null)
  const ref = useRef(null)

  useEffect(() => {
    if (open) { setParsed(null); setFileName(''); setResult(null) }
  }, [open])

  const pick = async (file) => {
    if (!file) return
    if (!/\.csv$/i.test(file.name)) return toast('Please choose a .csv file', 'error')
    try {
      const out = rowsFromCsv(await file.text())
      if (!out.rows.length) return toast('No product rows found in the file', 'error')
      if (out.rows.length > 50) return toast('Upload up to 50 products at a time', 'error')
      setParsed(out)
      setFileName(file.name)
      setResult(null)
    } catch (err) {
      toast(err.message || 'Could not read the file', 'error')
    } finally {
      if (ref.current) ref.current.value = ''
    }
  }

  const submit = async () => {
    setBusy(true)
    try {
      const res = await bulkCreateSupplierProducts(parsed.rows)
      setResult(res.data)
      toast(res.message)
      onDone()
    } catch (err) {
      const data = err?.response?.data?.data
      if (data) setResult(data)
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const downloadTemplate = () => {
    const url = URL.createObjectURL(new Blob([TEMPLATE], { type: 'text/csv' }))
    const a = document.createElement('a')
    a.href = url
    a.download = 'product-upload-template.csv'
    a.click()
    URL.revokeObjectURL(url)
  }

  return (
    <Modal
      open={open}
      onClose={() => !busy && onClose()}
      title="Bulk product upload"
      subtitle={`Add up to 50 products at once from a CSV file · ${remaining} listing${remaining === 1 ? '' : 's'} left on your plan`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>{result ? 'Close' : 'Cancel'}</Button>
          {!result && <Button icon="upload" loading={busy} disabled={!parsed} onClick={submit}>Import {parsed ? parsed.rows.length : ''} products</Button>}
        </>
      }
    >
      <div className="space-y-4 text-sm">
        <ol className="list-decimal space-y-1 pl-5 text-gray-600">
          <li>Download the template and fill in one product per row (Excel: <i>Save as → CSV UTF-8</i>).</li>
          <li>Only <b>productName</b> is required. Use yes/no for <b>customization</b>.</li>
          <li>Upload the file and review the result. Add images to each product afterwards.</li>
        </ol>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" size="sm" icon="download" onClick={downloadTemplate}>Download template</Button>
          <Button size="sm" icon="file" onClick={() => ref.current?.click()}>Choose CSV file</Button>
          <input ref={ref} type="file" accept=".csv,text/csv" className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label="Choose CSV file" />
        </div>

        {parsed && !result && (
          <div className="rounded-xl border border-gray-200">
            <p className="border-b border-gray-100 px-4 py-2 font-medium text-gray-900">{fileName} · {parsed.rows.length} rows</p>
            <ul className="max-h-48 divide-y divide-gray-100 overflow-y-auto">
              {parsed.rows.slice(0, 20).map((r, i) => (
                <li key={i} className="flex justify-between gap-3 px-4 py-2">
                  <span className={cx('truncate', r.productName ? 'text-gray-800' : 'text-red-600')}>{r.productName || 'Missing product name'}</span>
                  <span className="flex-shrink-0 text-xs text-gray-400">{r.category || ''}</span>
                </li>
              ))}
            </ul>
            {parsed.unknown.length > 0 && <p className="border-t border-gray-100 px-4 py-2 text-xs text-amber-700">Ignored columns: {parsed.unknown.join(', ')}</p>}
            {parsed.rows.length > remaining && <p className="border-t border-gray-100 px-4 py-2 text-xs text-amber-700">Only the first {remaining} valid rows fit in your plan; the rest will be skipped.</p>}
          </div>
        )}

        {result && (
          <div className="space-y-2">
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800">{result.created} added{result.skipped ? ` · ${result.skipped} skipped (plan limit)` : ''}</p>
            {result.errors?.length > 0 && (
              <ul className="max-h-40 overflow-y-auto rounded-lg bg-red-50 px-3 py-2 text-xs text-red-700">
                {result.errors.map((e) => <li key={e.line}>Row {e.line}: {e.message}</li>)}
              </ul>
            )}
          </div>
        )}
      </div>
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

  const categories = useMemo(
    () => [...new Set([...(profile.supplier.capabilities?.categories || []), ...CATEGORY_SUGGESTIONS])],
    [profile.supplier.capabilities?.categories]
  )

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return items
    return items.filter((p) => `${p.productName} ${p.category} ${p.specifications}`.toLowerCase().includes(q))
  }, [items, query])

  const atLimit = usage ? usage.listed >= usage.limit : false
  const featuredFull = usage ? usage.featured >= usage.featuredLimit : true
  const upgrade = () => goTo('subscription')

  const replaceItem = (p) => {
    setItems((list) => list.map((x) => (x._id === p._id ? p : x)))
    setEditing((e) => (e && e !== 'new' && e._id === p._id ? p : e))
  }

  const save = async (values) => {
    setSaving(true)
    try {
      if (editing === 'new') {
        const res = await createSupplierProduct(values)
        setItems((list) => [res.data, ...list])
        toast('Product added')
      } else {
        const res = await updateSupplierProduct(editing._id, values)
        replaceItem(res.data)
        toast('Product updated')
      }
      setEditing(null)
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

  const addButton = (
    <Button icon="plus" onClick={() => setEditing('new')} disabled={atLimit} title={atLimit ? 'Plan limit reached' : undefined}>Add product</Button>
  )

  return (
    <div className="space-y-6">
      {usage && (
        <Card bodyClassName="p-5">
          <div className="grid gap-5 md:grid-cols-[1fr_auto] md:items-center">
            <div className="grid gap-5 sm:grid-cols-2">
              <UsageMeter label="Product listings" used={usage.listed} limit={usage.limit} />
              {usage.featuredLimit > 0 && <UsageMeter label="Featured products" used={usage.featured} limit={usage.featuredLimit} />}
            </div>
            {atLimit && (
              <div className="flex items-center gap-3 rounded-xl bg-indigo-50 px-4 py-3 text-sm text-indigo-900">
                <span>{profile.subscription.plan === 'enterprise' ? 'Plan limit reached. Contact your account manager to list more.' : `You've used all ${usage.limit} listing${usage.limit === 1 ? '' : 's'} on your plan.`}</span>
                {profile.subscription.plan !== 'enterprise' && <Button size="sm" icon="star" onClick={upgrade}>Upgrade</Button>}
              </div>
            )}
          </div>
        </Card>
      )}

      <Card
        title="Product catalogue"
        subtitle="List the products you can supply. Our team verifies each product before it appears in the IndoChinaBridge website catalogue."
        actions={
          <>
            {features.bulkUpload && <Button variant="secondary" icon="upload" onClick={() => setBulkOpen(true)} disabled={atLimit}>Bulk upload</Button>}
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
            title="No products yet"
            message="Add your main products so our sourcing team can match you with buyer requests."
            action={<Button icon="plus" onClick={() => setEditing('new')}>Add your first product</Button>}
          />
        ) : (
          <>
            {items.length > 5 && (
              <div className="border-b border-gray-100 px-5 py-3 sm:px-6">
                <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search your products" aria-label="Search your products" className="max-w-sm" />
              </div>
            )}
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-6 py-3">Product</th>
                    <th className="px-4 py-3">MOQ</th>
                    <th className="px-4 py-3">Capacity</th>
                    <th className="px-4 py-3">Lead time</th>
                    <th className="px-4 py-3">Indicative price</th>
                    <th className="px-6 py-3 text-right"><span className="sr-only">Actions</span></th>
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
                                  {REVIEW_STATUS[p.verification.status]?.label}
                                </Badge>
                              )}
                              {p.listing?.live && (
                                <a href={`/product/${p.listing.slug}`} target="_blank" rel="noopener noreferrer" className="text-xs font-semibold text-emerald-700 hover:underline">
                                  Live on website ↗
                                </a>
                              )}
                              {p.isFeatured && <Badge className="bg-amber-50 text-amber-700 ring-amber-200"><Icon d={ICONS.star} className="h-3 w-3" strokeWidth={2.2} />Featured</Badge>}
                              {p.category && <span className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700">{p.category}</span>}
                              {p.customization && <span className="rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-700">Customizable</span>}
                              {p.images?.length > 1 && <span className="text-xs text-gray-400">{p.images.length} images</span>}
                              {!p.editable && <Badge className="bg-gray-50 text-gray-500 ring-gray-200">Added by IndoChinaBridge</Badge>}
                            </div>
                            {p.verification?.status === 'rejected' && p.verification.notes && (
                              <p className="mt-1.5 max-w-md text-xs text-red-700"><b>Changes needed:</b> {p.verification.notes}</p>
                            )}
                            {p.specifications && <p className="mt-1.5 line-clamp-2 max-w-md text-xs text-gray-500">{p.specifications}</p>}
                          </div>
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">{p.moq !== null && p.moq !== undefined ? `${Number(p.moq).toLocaleString()} ${p.moqUnit || ''}` : '—'}</td>
                      <td className="px-4 py-4 text-gray-700">{p.monthlyCapacity || '—'}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">{p.leadTimeDays !== null && p.leadTimeDays !== undefined ? `${p.leadTimeDays} days` : '—'}</td>
                      <td className="whitespace-nowrap px-4 py-4 text-gray-700">{fmtPrice(p)}</td>
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        {p.editable ? (
                          <div className="flex justify-end gap-1">
                            <Button variant="ghost" size="sm" icon="edit" onClick={() => setEditing(p)}>Edit</Button>
                            <Button variant="ghost" size="sm" icon="trash" onClick={() => setDeleting(p)} aria-label={`Remove ${p.productName}`} />
                          </div>
                        ) : (
                          <span className="text-xs text-gray-400">Read only</span>
                        )}
                      </td>
                    </tr>
                  ))}
                  {filtered.length === 0 && (
                    <tr><td colSpan={6} className="px-6 py-10 text-center text-sm text-gray-500">No products match "{query}"</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </>
        )}
      </Card>

      {!features.bulkUpload && items.length > 0 && (
        <LockedFeature compact title="Bulk product upload" message="Import up to 50 products at once from a spreadsheet." plan="Enterprise" onUpgrade={upgrade} />
      )}

      <ProductForm
        open={!!editing}
        initial={editing && editing !== 'new' ? editing : null}
        saving={saving}
        onSave={save}
        onClose={() => !saving && setEditing(null)}
        categories={categories}
        features={features}
        limits={limits}
        featuredFull={featuredFull}
        onImagesChange={replaceItem}
        onUpgrade={() => { setEditing(null); upgrade() }}
      />
      <BulkUpload
        open={bulkOpen}
        onClose={() => setBulkOpen(false)}
        remaining={usage ? Math.max(usage.limit - usage.listed, 0) : 0}
        onDone={() => { load(); reload() }}
      />
      <ConfirmDialog
        open={!!deleting}
        title="Remove product"
        confirmLabel="Remove"
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
        message={<p>Remove <b>{deleting?.productName}</b> from your catalogue?</p>}
      />
    </div>
  )
}

export default ProductsSection
