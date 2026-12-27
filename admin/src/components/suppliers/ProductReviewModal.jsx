import React, { useEffect, useMemo, useState } from 'react'
import {
  apiError,
  getCatalogueCategories,
  getDocumentLink,
  listDocuments,
  lookupCatalogueProducts,
  rejectSupplierProduct,
  verifySupplierProduct
} from '../../services/supplierApi'
import { DOCUMENT_REVIEW, DOCUMENT_TYPES, PRODUCT_VERIFICATION, WEBSITE_URL, fmtDate, fmtMoney, fmtNumber, userName } from '../../utils/supplierConstants'
import { parseSpecs, toCatalogueDraft } from '../../utils/supplierProductForm'
import ProductForm from '../ProductForm'
import { Badge, Button, Checkbox, Field, Icon, Input, Modal, Textarea, cx, toast, useDebounce } from './ui'

// Certificates and test reports the supplier attached to this product
const ProductCertificateList = ({ supplierId, productId }) => {
  const [docs, setDocs] = useState(null)
  useEffect(() => {
    let live = true
    listDocuments(supplierId)
      .then((res) => live && setDocs((res.data || []).filter((d) => String(d.product?._id || d.product || '') === String(productId))))
      .catch(() => live && setDocs([]))
    return () => { live = false }
  }, [supplierId, productId])
  const open = async (d) => {
    const win = window.open('', '_blank')
    if (win) win.opener = null
    try {
      const res = await getDocumentLink(supplierId, d._id)
      if (win) win.location.href = res.data.url
    } catch (err) {
      win?.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    }
  }
  if (!docs) return null
  return (
    <div>
      <p className="text-xs text-gray-400">Certificates & test reports</p>
      {docs.length === 0 ? (
        <p className="text-xs text-gray-500">None uploaded</p>
      ) : (
        <ul className="mt-1 space-y-1">
          {docs.map((d) => {
            const r = DOCUMENT_REVIEW[d.reviewStatus] || DOCUMENT_REVIEW.pending
            return (
              <li key={d._id} className="flex flex-wrap items-center gap-2 text-xs text-gray-700">
                <button type="button" onClick={() => open(d)} className="font-medium text-[#F41703] hover:underline">{d.title}</button>
                <span className="text-gray-400">{DOCUMENT_TYPES[d.documentType] || d.documentType}{d.expiryDate ? ` · valid until ${fmtDate(d.expiryDate)}` : ''}</span>
                <Badge className={r.badge}>{r.label}</Badge>
              </li>
            )
          })}
        </ul>
      )}
      <p className="mt-1 text-[11px] text-gray-400">Approve or reject them in the Documents tab.</p>
    </div>
  )
}

const BIS_LABEL = { applicable: 'BIS applicable', not_applicable: 'BIS not applicable' }

// One row of the supplier's submission
const Fact = ({ label, children }) => (
  <div>
    <dt className="text-gray-400">{label}</dt>
    <dd className="font-medium text-gray-800">{children || '—'}</dd>
  </div>
)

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
  const [target, setTarget] = useState(null)
  const [sync, setSync] = useState(false)
  const [reason, setReason] = useState('')
  const [unpublish, setUnpublish] = useState(true)
  const [taxonomy, setTaxonomy] = useState({ categories: [], subCategories: [], tree: {} })
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    if (!open || !item) return
    setMode(linked ? 'approve' : 'create')
    setTarget(null)
    setSync(false)
    setReason('')
    setUnpublish(true)
    getCatalogueCategories()
      .then((r) => setTaxonomy({ categories: [], subCategories: [], tree: {}, ...(r.data || {}) }))
      .catch(() => {})
  }, [open, item?._id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Catalogue product pre-filled from everything the supplier entered (stable per item, so the form keeps edits)
  const draft = useMemo(() => (item ? toCatalogueDraft(item, supplier) : null), [item?._id, open]) // eslint-disable-line react-hooks/exhaustive-deps
  const specs = useMemo(() => (item?.specs?.length ? item.specs : parseSpecs(item?.specifications)), [item])

  const status = PRODUCT_VERIFICATION[item?.verification?.status] || PRODUCT_VERIFICATION.pending
  const createdListing = linked && item?.verification?.publishMode === 'created'

  if (!open || !item) return null

  const run = async (fn) => {
    setBusy(true)
    try {
      const res = await fn()
      toast(res.message)
      onDone(res.data)
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  // Submitted by the embedded catalogue ProductForm (full Product payload incl. translations)
  const publish = (listing) => {
    const missing = [
      ['productName', 'product name'], ['slug', 'URL slug'], ['category', 'category'], ['subCategory', 'sub category']
    ].filter(([k]) => !String(listing[k] || '').trim()).map(([, l]) => l)
    if (missing.length) return toast(`Basic Info: please add the ${missing.join(', ')}`, 'error')
    run(() => verifySupplierProduct(supplier._id, item._id, { mode: 'create', listing }))
  }

  const submit = async () => {
    if (mode === 'create') return document.getElementById('review-product-form')?.requestSubmit()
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
    create: 'Verify & publish',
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
            <p className="text-xs text-gray-500">{[item.category, item.subCategory].filter(Boolean).join(' › ') || 'No category'}</p>
            {(item.brandName || item.modelNumber) && <p className="text-xs text-gray-500">{[item.brandName, item.modelNumber && `Model ${item.modelNumber}`].filter(Boolean).join(' · ')}</p>}
          </div>
          {item.shortDescription && <p className="text-xs text-gray-700">{item.shortDescription}</p>}
          <dl className="grid grid-cols-2 gap-x-3 gap-y-2 text-xs">
            <Fact label="MOQ">{item.moq != null ? `${fmtNumber(item.moq)} ${item.moqUnit || ''}` : ''}</Fact>
            <Fact label="Lead time">{item.leadTimeDays != null ? `${item.leadTimeDays} days` : ''}</Fact>
            <Fact label="Monthly capacity">{item.monthlyCapacity}</Fact>
            <Fact label="Indicative price">{item.indicativePrice != null ? `${fmtMoney(item.indicativePrice, item.currency)}${item.incoterm ? ` ${item.incoterm}` : ''}` : ''}</Fact>
            <Fact label="Port of loading">{item.portOfLoading}</Fact>
            <Fact label="HS code">{item.hsCode}</Fact>
            <Fact label="Samples">{item.sampleAvailable ? (item.sampleCost != null ? `Yes · ${fmtMoney(item.sampleCost, item.currency)}` : 'Yes') : 'No'}</Fact>
            <Fact label="Customization">{item.customization ? 'Yes' : 'No'}</Fact>
            <Fact label="Origin">{item.countryOfOrigin}</Fact>
            <Fact label="BIS">{BIS_LABEL[item.bis?.status] ? `${BIS_LABEL[item.bis.status]}${item.bis.standard ? ` · ${item.bis.standard}` : ''}` : ''}</Fact>
            {item.bisServiceRequested && <Fact label="BIS service"><Badge className="bg-amber-50 text-amber-800">Requested by supplier</Badge></Fact>}
            {item.warranty && <Fact label="Warranty">{item.warranty}</Fact>}
          </dl>
          {supplier?._id && item?._id && <ProductCertificateList supplierId={supplier._id} productId={item._id} />}
          {item.customization && item.customizationDetails && (
            <div><p className="text-xs text-gray-400">Customization</p><p className="text-xs text-gray-700">{item.customizationDetails}</p></div>
          )}
          {item.features?.length > 0 && (
            <div>
              <p className="text-xs text-gray-400">Key features</p>
              <ul className="list-disc space-y-0.5 pl-4 text-xs text-gray-700">{item.features.map((x, i) => <li key={i}>{x}</li>)}</ul>
            </div>
          )}
          {specs.length > 0 && (
            <div>
              <p className="text-xs text-gray-400">Specifications</p>
              <dl className="mt-1 divide-y divide-gray-200 rounded-lg bg-white text-xs">
                {specs.map((sp, i) => (
                  <div key={i} className="grid grid-cols-[100px_1fr] gap-2 px-2 py-1"><dt className="text-gray-500">{sp.label}</dt><dd className="text-gray-800">{sp.value}</dd></div>
                ))}
              </dl>
            </div>
          )}
          {item.packagingDetails && (
            <div><p className="text-xs text-gray-400">Packaging</p><p className="whitespace-pre-line text-xs text-gray-700">{item.packagingDetails}</p></div>
          )}
          {item.translationZh?.productName && (
            <p className="rounded-lg bg-white px-3 py-2 text-xs text-gray-700"><b>中文:</b> {item.translationZh.productName}</p>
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

          {mode === 'create' && draft && (
            <div className="space-y-4">
              <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
                This is the full catalogue product form, pre-filled from the supplier's submission (including images and the Chinese
                translation if they gave one). Check each tab, then publish. The supplier is never shown on the website.
              </p>
              <ProductForm
                key={item._id}
                product={draft}
                categoryTree={taxonomy.tree}
                formId="review-product-form"
                hideActions
                onSubmit={publish}
                onCancel={onClose}
              />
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
                label="Update the website listing with the supplier's latest images, features, specifications, applications, package contents, MOQ, customization and BIS details"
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
