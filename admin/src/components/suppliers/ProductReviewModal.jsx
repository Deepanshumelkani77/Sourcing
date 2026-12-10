import React, { useEffect, useMemo, useState } from 'react'
import {
  apiError,
  getCatalogueCategories,
  lookupCatalogueProducts,
  rejectSupplierProduct,
  verifySupplierProduct
} from '../../services/supplierApi'
import { PRODUCT_VERIFICATION, WEBSITE_URL, fmtDate, fmtMoney, fmtNumber, userName } from '../../utils/supplierConstants'
import { Badge, Button, Checkbox, Field, Icon, Input, Modal, Select, Textarea, cx, toast, useDebounce } from './ui'

// Same rule as the server: "Label: value" lines become label/value pairs
const parseSpecs = (text) =>
  String(text || '')
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([^:：]{1,60})[:：]\s*(.+)$/)
      return m ? { label: m[1].trim(), value: m[2].trim() } : { label: 'Specification', value: line }
    })

const slugify = (s) =>
  String(s || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 80)

const lines = (s) => String(s || '').split('\n').map((x) => x.trim()).filter(Boolean)

const initialListing = (item, supplier) => ({
  productName: item.productName || '',
  slug: '',
  mainCategory: '',
  category: item.category || '',
  subCategory: '',
  shortDescription: '',
  description: '',
  features: '',
  applications: '',
  specifications: parseSpecs(item.specifications),
  images: (item.images || []).map((i) => i.url),
  moq: item.moq !== null && item.moq !== undefined ? `${item.moq} ${item.moqUnit || ''}`.trim() : '',
  sourcingCountry: supplier?.country || 'China',
  sourcingDestination: 'India',
  customizationDetails: '',
  status: 'active'
})

const CatalogueSearch = ({ value, onChange }) => {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const q = useDebounce(search)
  useEffect(() => {
    let cancelled = false
    lookupCatalogueProducts(q).then((r) => !cancelled && setResults(r.data || [])).catch(() => !cancelled && setResults([]))
    return () => { cancelled = true }
  }, [q])
  return (
    <div className="space-y-2">
      <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search catalogue products by name" autoFocus />
      <div className="max-h-60 divide-y divide-gray-100 overflow-y-auto rounded-lg border border-gray-200">
        {results.length === 0 ? (
          <p className="px-3 py-3 text-sm text-gray-500">No catalogue products found</p>
        ) : (
          results.map((p) => (
            <button
              key={p._id}
              type="button"
              onClick={() => onChange(p)}
              className={cx('flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50', value?._id === p._id && 'bg-emerald-50')}
            >
              <span>
                <span className="font-medium text-gray-900">{p.productName}</span>
                {p.category && <span className="ml-2 text-xs text-gray-500">{p.category}</span>}
              </span>
              {value?._id === p._id && <Icon name="check" className="h-4 w-4 text-emerald-600" />}
            </button>
          ))
        )}
      </div>
    </div>
  )
}

/**
 * Review a product a supplier added on the website.
 * item: SupplierProduct (with images, verification, populated product)
 * supplier: { _id, companyName, country }
 */
const ProductReviewModal = ({ open, item, supplier, onClose, onDone }) => {
  const linked = item?.product && typeof item.product === 'object' ? item.product : null
  const [mode, setMode] = useState('create') // create | link | approve | reject
  const [listing, setListing] = useState(null)
  const [target, setTarget] = useState(null)
  const [sync, setSync] = useState(false)
  const [reason, setReason] = useState('')
  const [unpublish, setUnpublish] = useState(true)
  const [taxonomy, setTaxonomy] = useState({ mainCategories: [], categories: [], subCategories: [], categoryMain: {} })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !item) return
    setMode(linked ? 'approve' : 'create')
    setListing(initialListing(item, supplier))
    setTarget(null)
    setSync(false)
    setReason('')
    setUnpublish(true)
    getCatalogueCategories().then((r) => setTaxonomy(r.data)).catch(() => {})
  }, [open, item?._id]) // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k, v) => setListing((l) => ({ ...l, [k]: v }))
  const setSpec = (i, k, v) => setListing((l) => ({ ...l, specifications: l.specifications.map((s, j) => (j === i ? { ...s, [k]: v } : s)) }))

  const pickCategory = (v) =>
    setListing((l) => ({ ...l, category: v, mainCategory: l.mainCategory || taxonomy.categoryMain[v] || '' }))

  const status = PRODUCT_VERIFICATION[item?.verification?.status] || PRODUCT_VERIFICATION.pending
  const createdListing = linked && item?.verification?.publishMode === 'created'
  const slugPreview = useMemo(() => (listing ? slugify(listing.slug || listing.productName) : ''), [listing])

  if (!open || !item || !listing) return null

  const submit = async () => {
    setBusy(true)
    try {
      let res
      if (mode === 'reject') {
        if (!reason.trim()) { setBusy(false); return toast('Please give the supplier a reason', 'error') }
        res = await rejectSupplierProduct(supplier._id, item._id, reason.trim(), unpublish)
      } else if (mode === 'link') {
        if (!target) { setBusy(false); return toast('Choose the catalogue product to link to', 'error') }
        res = await verifySupplierProduct(supplier._id, item._id, { mode: 'link', productId: target._id })
      } else if (mode === 'approve') {
        res = await verifySupplierProduct(supplier._id, item._id, { mode: 'approve', syncListing: sync })
      } else {
        if (!listing.productName.trim() || !listing.category.trim()) { setBusy(false); return toast('Product name and category are required', 'error') }
        res = await verifySupplierProduct(supplier._id, item._id, {
          mode: 'create',
          listing: {
            ...listing,
            features: lines(listing.features),
            applications: lines(listing.applications),
            specifications: listing.specifications.filter((s) => s.label.trim() && s.value.trim())
          }
        })
      }
      toast(res.message)
      onDone(res.data)
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const MODES = linked
    ? [['approve', 'Approve'], ['reject', 'Reject']]
    : [['create', 'Publish as new product'], ['link', 'Link to existing product'], ['reject', 'Reject']]

  const confirmLabel = {
    create: listing.status === 'active' ? 'Verify & publish' : 'Verify & save draft',
    link: 'Verify & link',
    approve: 'Approve',
    reject: 'Reject product'
  }[mode]

  return (
    <Modal
      open={open}
      size="xl"
      title="Review supplier product"
      subtitle={`${supplier.companyName}${item.verification?.submittedAt ? ` · submitted ${fmtDate(item.verification.submittedAt)}` : ''}`}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={mode === 'reject' ? 'danger' : 'success'} icon={mode === 'reject' ? 'close' : 'check'} loading={busy} onClick={submit}>{confirmLabel}</Button>
        </>
      }
    >
      <div className="grid gap-6 lg:grid-cols-[300px_1fr]">
        {/* What the supplier submitted */}
        <aside className="space-y-4 rounded-xl bg-gray-50 p-4 text-sm lg:self-start">
          <div className="flex flex-wrap items-center gap-2">
            <Badge className={status.badge}>{status.label}</Badge>
            {item.verification?.reviewedAt && <span className="text-xs text-gray-500">Last review {fmtDate(item.verification.reviewedAt)}{item.verification.reviewedBy ? ` by ${userName(item.verification.reviewedBy)}` : ''}</span>}
          </div>
          {(item.images || []).length > 0 ? (
            <div className="grid grid-cols-3 gap-2">
              {item.images.map((img) => (
                <a key={img._id || img.url} href={img.url} target="_blank" rel="noopener noreferrer" className="block aspect-square overflow-hidden rounded-lg border border-gray-200 bg-white">
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                </a>
              ))}
            </div>
          ) : (
            <p className="rounded-lg bg-white px-3 py-2 text-xs text-gray-500">No images provided</p>
          )}
          <div>
            <p className="text-base font-semibold text-gray-900">{item.productName}</p>
            {item.category && <p className="text-xs text-gray-500">{item.category}</p>}
          </div>
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <div><dt className="text-gray-400">MOQ</dt><dd className="font-medium text-gray-800">{item.moq != null ? `${fmtNumber(item.moq)} ${item.moqUnit || ''}` : '—'}</dd></div>
            <div><dt className="text-gray-400">Lead time</dt><dd className="font-medium text-gray-800">{item.leadTimeDays != null ? `${item.leadTimeDays} days` : '—'}</dd></div>
            <div><dt className="text-gray-400">Capacity</dt><dd className="font-medium text-gray-800">{item.monthlyCapacity || '—'}</dd></div>
            <div><dt className="text-gray-400">Indicative price</dt><dd className="font-medium text-gray-800">{fmtMoney(item.indicativePrice, item.currency)}</dd></div>
            <div><dt className="text-gray-400">Customization</dt><dd className="font-medium text-gray-800">{item.customization ? 'Yes' : 'No'}</dd></div>
          </dl>
          {item.specifications && (
            <div>
              <p className="text-xs text-gray-400">Specifications</p>
              <p className="whitespace-pre-line text-xs text-gray-700">{item.specifications}</p>
            </div>
          )}
          {item.notes && (
            <div>
              <p className="text-xs text-gray-400">Supplier notes</p>
              <p className="whitespace-pre-line text-xs text-gray-700">{item.notes}</p>
            </div>
          )}
          {linked && (
            <div className="rounded-lg border border-emerald-200 bg-white px-3 py-2 text-xs">
              <p className="font-semibold text-emerald-800">On the website catalogue</p>
              <p className="text-gray-700">{linked.productName} · {linked.status}</p>
              {linked.slug && (
                <a href={`${WEBSITE_URL}/product/${linked.slug}`} target="_blank" rel="noopener noreferrer" className="font-medium text-blue-600 hover:underline">
                  /product/{linked.slug}
                </a>
              )}
            </div>
          )}
        </aside>

        {/* Decision */}
        <div className="min-w-0 space-y-5">
          <div className="flex flex-wrap gap-2">
            {MODES.map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setMode(k)}
                className={cx(
                  'rounded-lg px-3 py-1.5 text-sm font-semibold ring-1 transition',
                  mode === k ? (k === 'reject' ? 'bg-red-600 text-white ring-red-600' : 'bg-gray-900 text-white ring-gray-900') : 'bg-white text-gray-700 ring-gray-200 hover:bg-gray-50'
                )}
              >
                {label}
              </button>
            ))}
          </div>

          {mode === 'create' && (
            <div className="space-y-4">
              <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                Creates a product in the website catalogue from the supplier's details. Review and edit the listing below. The supplier is never shown on the website.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Product name" required>
                  <Input value={listing.productName} onChange={(e) => set('productName', e.target.value)} />
                </Field>
                <Field label="URL slug" hint={`/product/${slugPreview}${listing.slug ? '' : ' (a number is added if taken)'}`}>
                  <Input value={listing.slug} onChange={(e) => set('slug', e.target.value)} placeholder={slugify(listing.productName)} />
                </Field>
                <Field label="Main category" hint="Navbar group">
                  <Input list="review-main-categories" value={listing.mainCategory} onChange={(e) => set('mainCategory', e.target.value)} placeholder="e.g. Machinery" />
                </Field>
                <Field label="Category" required>
                  <Input list="review-categories" value={listing.category} onChange={(e) => pickCategory(e.target.value)} />
                </Field>
                <Field label="Sub-category">
                  <Input list="review-sub-categories" value={listing.subCategory} onChange={(e) => set('subCategory', e.target.value)} />
                </Field>
                <Field label="MOQ shown on website">
                  <Input value={listing.moq} onChange={(e) => set('moq', e.target.value)} />
                </Field>
              </div>
              <Field label="Short description">
                <Textarea rows={2} value={listing.shortDescription} onChange={(e) => set('shortDescription', e.target.value)} placeholder="One or two sentences shown under the product title" />
              </Field>
              <Field label="Description">
                <Textarea rows={4} value={listing.description} onChange={(e) => set('description', e.target.value)} />
              </Field>
              <div className="grid gap-4 sm:grid-cols-2">
                <Field label="Key features" hint="One per line">
                  <Textarea rows={3} value={listing.features} onChange={(e) => set('features', e.target.value)} />
                </Field>
                <Field label="Applications" hint="One per line">
                  <Textarea rows={3} value={listing.applications} onChange={(e) => set('applications', e.target.value)} />
                </Field>
              </div>

              <Field label="Technical specifications">
                <div className="space-y-2">
                  {listing.specifications.map((s, i) => (
                    <div key={i} className="grid grid-cols-[160px_1fr_auto] gap-2">
                      <Input value={s.label} onChange={(e) => setSpec(i, 'label', e.target.value)} placeholder="Label" />
                      <Input value={s.value} onChange={(e) => setSpec(i, 'value', e.target.value)} placeholder="Value" />
                      <button type="button" onClick={() => set('specifications', listing.specifications.filter((_, j) => j !== i))} className="rounded-lg px-2 text-gray-400 hover:bg-gray-100 hover:text-red-600" aria-label="Remove specification">
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                  <Button size="sm" variant="secondary" icon="plus" onClick={() => set('specifications', [...listing.specifications, { label: '', value: '' }])}>Add specification</Button>
                </div>
              </Field>

              {(item.images || []).length > 0 && (
                <Field label="Images to publish">
                  <div className="flex flex-wrap gap-2">
                    {item.images.map((img) => {
                      const on = listing.images.includes(img.url)
                      return (
                        <button
                          key={img._id || img.url}
                          type="button"
                          onClick={() => set('images', on ? listing.images.filter((u) => u !== img.url) : [...listing.images, img.url])}
                          className={cx('relative h-16 w-16 overflow-hidden rounded-lg ring-2', on ? 'ring-emerald-500' : 'opacity-50 ring-transparent')}
                          aria-pressed={on}
                        >
                          <img src={img.url} alt="" className="h-full w-full object-cover" />
                          {on && <span className="absolute right-0.5 top-0.5 rounded bg-emerald-500 p-0.5 text-white"><Icon name="check" className="h-3 w-3" /></span>}
                        </button>
                      )
                    })}
                  </div>
                </Field>
              )}

              <div className="grid gap-4 sm:grid-cols-3">
                <Field label="Sourcing from">
                  <Input value={listing.sourcingCountry} onChange={(e) => set('sourcingCountry', e.target.value)} />
                </Field>
                <Field label="Destination">
                  <Input value={listing.sourcingDestination} onChange={(e) => set('sourcingDestination', e.target.value)} />
                </Field>
                <Field label="Website status">
                  <Select value={listing.status} onChange={(e) => set('status', e.target.value)} options={[{ value: 'active', label: 'Publish now (active)' }, { value: 'draft', label: 'Save as draft' }]} />
                </Field>
              </div>
              {item.customization && (
                <Field label="Customization details">
                  <Input value={listing.customizationDetails} onChange={(e) => set('customizationDetails', e.target.value)} placeholder="e.g. Voltage, branding and packaging on request" />
                </Field>
              )}
              <datalist id="review-main-categories">{taxonomy.mainCategories.map((c) => <option key={c} value={c} />)}</datalist>
              <datalist id="review-categories">{taxonomy.categories.map((c) => <option key={c} value={c} />)}</datalist>
              <datalist id="review-sub-categories">{taxonomy.subCategories.map((c) => <option key={c} value={c} />)}</datalist>
            </div>
          )}

          {mode === 'link' && (
            <div className="space-y-3">
              <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                Use this when the product is already on the website. The supplier is recorded as a source for that listing; no new product is created.
              </p>
              <CatalogueSearch value={target} onChange={setTarget} />
              {target && <p className="text-sm text-gray-700">Linking to <b>{target.productName}</b></p>}
            </div>
          )}

          {mode === 'approve' && (
            <div className="space-y-3 text-sm">
              <p className="text-gray-700">
                The supplier changed this product after it was verified. Approving confirms the new details. The website listing <b>{linked?.productName}</b> stays as it is unless you update it.
              </p>
              <Checkbox
                label="Update the website listing with the supplier's latest images, specifications and MOQ"
                checked={sync}
                onChange={setSync}
              />
            </div>
          )}

          {mode === 'reject' && (
            <div className="space-y-3">
              <Field label="Reason for the supplier" required hint="The supplier sees this in their portal and can edit the product to resubmit it.">
                <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Please upload clear photos of the actual product and add the power rating" autoFocus />
              </Field>
              {createdListing && linked?.status === 'active' && (
                <Checkbox label={`Take the website listing /product/${linked.slug} offline`} checked={unpublish} onChange={setUnpublish} />
              )}
            </div>
          )}
        </div>
      </div>
    </Modal>
  )
}

export default ProductReviewModal
