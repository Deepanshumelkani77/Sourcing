import React, { useCallback, useEffect, useState } from 'react'
import { listRecords, createRecord, updateRecord, deleteRecord, lookupCatalogueProducts, apiError } from '../../../services/supplierApi'
import { CURRENCIES, PRODUCT_VERIFICATION, WEBSITE_URL, fmtMoney, fmtNumber } from '../../../utils/supplierConstants'
import ProductReviewModal from '../../../components/suppliers/ProductReviewModal'
import {
  Card,
  Button,
  Icon,
  Badge,
  Modal,
  ConfirmModal,
  Field,
  Input,
  Select,
  Textarea,
  Checkbox,
  EmptyState,
  PageLoader,
  ErrorBanner,
  toast,
  useDebounce
} from '../../../components/suppliers/ui'

const EMPTY = {
  product: null,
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
  isPreferred: false,
  notes: ''
}

const TH = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500'

// Searchable picker for the website catalogue
const CataloguePicker = ({ value, onChange }) => {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const q = useDebounce(search)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    setLoading(true)
    lookupCatalogueProducts(q)
      .then((r) => !cancelled && setResults(r.data || []))
      .catch(() => !cancelled && setResults([]))
      .finally(() => !cancelled && setLoading(false))
    return () => { cancelled = true }
  }, [q, open])

  if (value) {
    return (
      <div className="flex items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 text-emerald-800">
          <Icon name="link" className="h-4 w-4 flex-shrink-0" />
          <span className="truncate font-semibold">{value.productName}</span>
          {value.category && <span className="truncate text-xs text-emerald-600">{value.category}</span>}
        </span>
        <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-emerald-700 hover:underline">Remove link</button>
      </div>
    )
  }

  return (
    <div className="relative">
      <Input
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search website catalogue (optional)"
      />
      {open && (
        <div className="absolute z-20 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {loading ? (
            <p className="px-3 py-2 text-sm text-gray-500">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-gray-500">No catalogue products found</p>
          ) : (
            results.map((p) => (
              <button
                key={p._id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange(p); setSearch(''); setOpen(false) }}
                className="block w-full px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className="font-medium text-gray-900">{p.productName}</span>
                {p.category && <span className="ml-2 text-xs text-gray-500">{p.category}</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

const ProductsTab = ({ supplier, perms, readOnly, onChanged }) => {
  const id = supplier._id
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(null) // null | {} (new) | record
  const [form, setForm] = useState(EMPTY)
  const [saving, setSaving] = useState(false)
  const [toDelete, setToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)

  const [reviewing, setReviewing] = useState(null)
  const canWrite = perms.edit && !readOnly
  const canDelete = perms.remove && !readOnly
  const canReview = perms.approve && !readOnly
  const pendingCount = items.filter((p) => p.source === 'supplier_portal' && p.verification?.status === 'pending').length

  const load = useCallback(async () => {
    try {
      const res = await listRecords(id, 'products')
      setItems(res.data || [])
      setError('')
    } catch (err) {
      setError(apiError(err, 'Failed to load products'))
    } finally {
      setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const openNew = () => { setEditing({}); setForm(EMPTY) }
  const openEdit = (p) => {
    setEditing(p)
    setForm({
      ...EMPTY,
      ...Object.fromEntries(Object.keys(EMPTY).map((k) => [k, p[k] ?? EMPTY[k]])),
      product: p.product && typeof p.product === 'object' ? p.product : null
    })
  }
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))

  const pickCatalogue = (p) =>
    setForm((f) => ({
      ...f,
      product: p,
      productName: p && !f.productName ? p.productName : f.productName,
      category: p && !f.category ? p.category || '' : f.category
    }))

  const save = async (e) => {
    e.preventDefault()
    if (!form.productName.trim()) return toast('Product name is required', 'error')
    setSaving(true)
    const body = { ...form, product: form.product?._id || '' }
    try {
      const res = editing?._id ? await updateRecord(id, 'products', editing._id, body) : await createRecord(id, 'products', body)
      toast(res.message || 'Saved')
      setEditing(null)
      await load()
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    try {
      const res = await deleteRecord(id, 'products', toDelete._id)
      toast(res.message || 'Deleted')
      setToDelete(null)
      await load()
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setDeleting(false)
    }
  }

  if (loading) return <PageLoader />

  return (
    <>
      <Card
        title="Products & capabilities"
        subtitle={pendingCount
          ? `${pendingCount} product${pendingCount > 1 ? 's' : ''} added by the supplier ${pendingCount > 1 ? 'are' : 'is'} awaiting verification. Verified products are published to the website catalogue.`
          : 'Products this supplier can supply, with MOQ, capacity and lead time. One product can be linked to several suppliers.'}
        actions={canWrite && <Button size="sm" icon="plus" onClick={openNew}>Add product</Button>}
        noBody
      >
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {items.length === 0 ? (
          <EmptyState
            icon="box"
            title="No products mapped yet"
            message="Link this supplier to the products it makes so the team can find suppliers by product."
            action={canWrite && <Button size="sm" icon="plus" onClick={openNew}>Add product</Button>}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className={TH}>Product</th>
                  <th className={TH}>Category</th>
                  <th className={TH}>MOQ</th>
                  <th className={TH}>Monthly capacity</th>
                  <th className={TH}>Lead time</th>
                  <th className={TH}>Indicative price</th>
                  <th className={TH}>Custom</th>
                  {(canWrite || canDelete || canReview) && <th className={`${TH} text-right`}>Actions</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-200">
                {items.map((p) => (
                  <tr key={p._id} className="align-top hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-1.5">
                        {p.isPreferred && <span title="Preferred supplier for this product" className="text-amber-400"><Icon name="star" className="h-4 w-4 fill-current" strokeWidth={0} /></span>}
                        <span className="text-sm font-semibold text-gray-900">{p.productName}</span>
                      </div>
                      {p.product && typeof p.product === 'object' && (
                        <Badge className="mt-1 bg-emerald-50 text-emerald-700" title={`Catalogue: ${p.product.slug || ''}`}>
                          <Icon name="link" className="h-3 w-3" />
                          Catalogue: {p.product.productName}
                        </Badge>
                      )}
                      {p.source === 'supplier_portal' && (
                        <div className="mt-1 flex flex-wrap gap-1">
                          <Badge className="bg-indigo-50 text-indigo-700" title="Added by the supplier on the website portal">Added by supplier</Badge>
                          <Badge className={PRODUCT_VERIFICATION[p.verification?.status || 'pending'].badge} title={p.verification?.notes || undefined}>
                            {PRODUCT_VERIFICATION[p.verification?.status || 'pending'].label}
                          </Badge>
                        </div>
                      )}
                      {p.product && typeof p.product === 'object' && p.product.status === 'active' && p.product.slug && (
                        <a href={`${WEBSITE_URL}/product/${p.product.slug}`} target="_blank" rel="noopener noreferrer" className="mt-1 block text-xs font-medium text-blue-600 hover:underline">
                          View on website ↗
                        </a>
                      )}
                      {p.specifications && <p className="mt-1 max-w-xs text-xs text-gray-500 line-clamp-2">{p.specifications}</p>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{p.category || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{p.moq != null ? `${fmtNumber(p.moq)} ${p.moqUnit || ''}` : '—'}</td>
                    <td className="px-4 py-3 text-sm text-gray-700">{p.monthlyCapacity || '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{p.leadTimeDays != null ? `${p.leadTimeDays} days` : '—'}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-sm text-gray-700">{fmtMoney(p.indicativePrice, p.currency)}</td>
                    <td className="px-4 py-3 text-sm">{p.customization ? <Badge className="bg-emerald-50 text-emerald-700">Yes</Badge> : <span className="text-gray-400">No</span>}</td>
                    {(canWrite || canDelete || canReview) && (
                      <td className="whitespace-nowrap px-4 py-3 text-right text-sm font-medium">
                        {canReview && p.source === 'supplier_portal' && (
                          <button
                            onClick={() => setReviewing(p)}
                            className={`mr-3 ${p.verification?.status === 'pending' ? 'rounded-md bg-emerald-600 px-2.5 py-1 text-white hover:bg-emerald-700' : 'text-emerald-700 hover:text-emerald-900'}`}
                          >
                            {p.verification?.status === 'pending' ? 'Review' : 'Re-review'}
                          </button>
                        )}
                        {canWrite && <button onClick={() => openEdit(p)} className="mr-3 text-blue-600 hover:text-blue-900">Edit</button>}
                        {canDelete && <button onClick={() => setToDelete(p)} className="text-red-600 hover:text-red-800">Delete</button>}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={editing !== null}
        title={editing?._id ? 'Edit product' : 'Add product'}
        subtitle={supplier.companyName}
        onClose={() => setEditing(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" form="supplier-product-form" loading={saving}>{editing?._id ? 'Save changes' : 'Add product'}</Button>
          </>
        }
      >
        <form id="supplier-product-form" onSubmit={save} className="space-y-4">
          <Field label="Link to catalogue product" hint="Optional. Link when the product is listed on the website.">
            <CataloguePicker value={form.product} onChange={pickCatalogue} />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" required>
              <Input value={form.productName} onChange={(e) => set('productName', e.target.value)} placeholder="e.g. LED Panel 600x600" />
            </Field>
            <Field label="Category">
              <Input value={form.category} onChange={(e) => set('category', e.target.value)} placeholder="e.g. LED Lighting" />
            </Field>
          </div>
          <Field label="Specifications">
            <Textarea rows={2} value={form.specifications} onChange={(e) => set('specifications', e.target.value)} placeholder="Sizes, materials, power, finishes..." />
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="MOQ">
              <Input type="number" min="0" value={form.moq} onChange={(e) => set('moq', e.target.value)} />
            </Field>
            <Field label="MOQ unit">
              <Input value={form.moqUnit} onChange={(e) => set('moqUnit', e.target.value)} placeholder="pcs, sets, kg" />
            </Field>
            <Field label="Lead time (days)">
              <Input type="number" min="0" value={form.leadTimeDays} onChange={(e) => set('leadTimeDays', e.target.value)} />
            </Field>
          </div>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Monthly capacity">
              <Input value={form.monthlyCapacity} onChange={(e) => set('monthlyCapacity', e.target.value)} placeholder="e.g. 50,000 pcs" />
            </Field>
            <Field label="Indicative price">
              <Input type="number" min="0" step="0.0001" value={form.indicativePrice} onChange={(e) => set('indicativePrice', e.target.value)} />
            </Field>
            <Field label="Currency">
              <Select value={form.currency} onChange={(e) => set('currency', e.target.value)} options={CURRENCIES} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-6">
            <Checkbox label="Customization available" checked={form.customization} onChange={(v) => set('customization', v)} />
            <Checkbox label="Preferred supplier for this product" checked={form.isPreferred} onChange={(v) => set('isPreferred', v)} />
          </div>
          <Field label="Notes">
            <Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} />
          </Field>
        </form>
      </Modal>

      <ProductReviewModal
        open={!!reviewing}
        item={reviewing}
        supplier={supplier}
        onClose={() => setReviewing(null)}
        onDone={async () => { setReviewing(null); await load(); onChanged?.() }}
      />

      <ConfirmModal
        open={!!toDelete}
        title="Remove product"
        confirmLabel="Remove"
        busy={deleting}
        message={<p>Remove <b>{toDelete?.productName}</b> from this supplier's products?</p>}
        onConfirm={confirmDelete}
        onClose={() => setToDelete(null)}
      />
    </>
  )
}

export default ProductsTab
