import React, { useEffect, useState } from 'react'
import { listSuppliers, lookupCustomerOrders, apiError } from '../../services/supplierApi'
import { updateOrderSupplier } from '../../services/orderApi'
import { CURRENCIES, fmtDate, fmtMoney, toInputDate } from '../../utils/supplierConstants'
import { Button, ErrorBanner, Field, Icon, Input, Modal, Select, Textarea, toast, useDebounce } from './ui'

// Supplier link on an order (Order.supplier + Order.supplierDetails), used on the
// Orders page and in the Orders section of a supplier profile.

export const emptySupplierDetails = () => ({
  poNumber: '', purchaseAmount: '', currency: 'USD', expectedDeliveryDate: '', actualDeliveryDate: '', notes: ''
})

export const toSupplierDetailsForm = (d = {}) => ({
  poNumber: d?.poNumber || '',
  purchaseAmount: d?.purchaseAmount === null || d?.purchaseAmount === undefined ? '' : String(d.purchaseAmount),
  currency: d?.currency || 'USD',
  expectedDeliveryDate: toInputDate(d?.expectedDeliveryDate),
  actualDeliveryDate: toInputDate(d?.actualDeliveryDate),
  notes: d?.notes || ''
})

export const validateSupplierDetails = (d) => {
  if (d.purchaseAmount !== '' && (Number.isNaN(Number(d.purchaseAmount)) || Number(d.purchaseAmount) < 0)) return 'Purchase amount must be a positive number'
  return ''
}

const supplierLabel = (s) => [s.supplierCode, s.companyName].filter(Boolean).join(' · ')

/* Searchable supplier picker (active suppliers only) */
export const SupplierPicker = ({ value, onChange, autoFocus }) => {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const [loading, setLoading] = useState(false)
  const q = useDebounce(search)

  useEffect(() => {
    if (!open) return
    let alive = true
    setLoading(true)
    listSuppliers({ search: q, limit: 8, sort: 'name' })
      .then((r) => alive && setResults(r.data || []))
      .catch(() => alive && setResults([]))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [q, open])

  if (value) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm">
        <span className="flex min-w-0 items-center gap-2 text-emerald-900">
          <Icon name="building" className="h-4 w-4 flex-shrink-0" />
          <span className="truncate font-semibold">{value.companyName}</span>
          {value.supplierCode && <span className="font-mono text-xs text-emerald-700">{value.supplierCode}</span>}
        </span>
        <button type="button" onClick={() => onChange(null)} className="flex-shrink-0 text-xs font-semibold text-emerald-700 hover:underline">Change</button>
      </div>
    )
  }

  return (
    <div className="relative">
      <Input
        value={search}
        autoFocus={autoFocus}
        onChange={(e) => setSearch(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search supplier by name or code…"
      />
      {open && (
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {loading ? (
            <p className="px-3 py-2 text-sm text-gray-500">Searching…</p>
          ) : results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-gray-500">No suppliers found</p>
          ) : (
            results.map((s) => (
              <button
                key={s._id}
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => { onChange({ _id: s._id, companyName: s.companyName, supplierCode: s.supplierCode }); setSearch(''); setOpen(false) }}
                className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium text-gray-900">{s.companyName}</span>
                  <span className="block text-xs text-gray-500">{[s.supplierCode, s.city, s.country].filter(Boolean).join(' · ')}</span>
                </span>
                {s.status === 'verified' && <span className="flex-shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700">Verified</span>}
              </button>
            ))
          )}
        </div>
      )}
    </div>
  )
}

/* Purchase details we agree with the supplier */
export const SupplierDetailsFields = ({ value, onChange, showActual = true }) => {
  const set = (k, v) => onChange({ ...value, [k]: v })
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Field label="Supplier PO number" hint="Purchase order number sent to the supplier">
        <Input value={value.poNumber} onChange={(e) => set('poNumber', e.target.value)} placeholder="e.g. PO-2026-014" maxLength={60} />
      </Field>
      <div className="grid grid-cols-[1fr_96px] gap-2">
        <Field label="Purchase cost" hint="What we pay the supplier">
          <Input type="number" min="0" step="any" inputMode="decimal" value={value.purchaseAmount} onChange={(e) => set('purchaseAmount', e.target.value)} placeholder="0.00" />
        </Field>
        <Field label="Currency">
          <Select value={value.currency} onChange={(e) => set('currency', e.target.value)} options={CURRENCIES} />
        </Field>
      </div>
      <Field label="Agreed delivery date" hint="Used for on-time delivery and overdue alerts">
        <Input type="date" value={value.expectedDeliveryDate} onChange={(e) => set('expectedDeliveryDate', e.target.value)} />
      </Field>
      {showActual && (
        <Field label="Actual delivery date" hint="Filled in automatically when the order is marked Delivered">
          <Input type="date" value={value.actualDeliveryDate} onChange={(e) => set('actualDeliveryDate', e.target.value)} />
        </Field>
      )}
      <Field label="Notes for the supplier order" className="sm:col-span-2">
        <Textarea rows={2} value={value.notes} onChange={(e) => set('notes', e.target.value)} placeholder="Terms, packing, tooling, contact person… (internal)" maxLength={2000} />
      </Field>
    </div>
  )
}

/* Customer-order picker: orders not yet linked to any supplier */
const UnlinkedOrderPicker = ({ value, onChange }) => {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const q = useDebounce(search)

  useEffect(() => {
    if (!open) return
    let alive = true
    lookupCustomerOrders(q, true)
      .then((r) => alive && setResults(r.data || []))
      .catch(() => alive && setResults([]))
    return () => { alive = false }
  }, [q, open])

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm">
        <span><span className="font-semibold text-gray-900">{value.orderNumber}</span> <span className="text-gray-500">· {value.status}</span></span>
        <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-red-600 hover:text-red-800">Change</button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input value={search} autoFocus placeholder="Search order number…" onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setSearch(e.target.value)} />
      {open && (
        <div className="absolute z-20 mt-1 max-h-60 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-sm text-gray-500">No unassigned orders found</p>
          ) : results.map((o) => (
            <button type="button" key={o._id} onMouseDown={(e) => e.preventDefault()} onClick={() => { onChange(o); setSearch(''); setOpen(false) }}
              className="flex w-full items-center justify-between gap-3 px-3 py-2 text-left text-sm hover:bg-gray-50">
              <span className="min-w-0">
                <span className="block font-medium text-gray-900">{o.orderNumber}</span>
                <span className="block truncate text-xs text-gray-500">{[o.userId ? `${o.userId.firstName || ''} ${o.userId.lastName || ''}`.trim() : o.shipperInfo?.name, fmtMoney(o.totalAmount, 'USD')].filter(Boolean).join(' · ')}</span>
              </span>
              <span className="flex-shrink-0 text-xs text-gray-400">{o.status} · {fmtDate(o.createdAt)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Assign / edit / remove the supplier of an order.
 * - order given: edit that order's supplier link (supplier can be changed or removed)
 * - fixedSupplier given and no order: pick an existing unassigned order to link to that supplier
 */
export const OrderSupplierModal = ({ order, fixedSupplier, onClose, onSaved }) => {
  const [supplier, setSupplier] = useState(fixedSupplier || order?.supplier || null)
  const [picked, setPicked] = useState(order || null)
  const [details, setDetails] = useState(order?.supplier ? toSupplierDetailsForm(order.supplierDetails) : emptySupplierDetails())
  const [saving, setSaving] = useState('')
  const [error, setError] = useState('')
  const hadSupplier = !!order?.supplier

  const save = async (remove = false) => {
    setError('')
    if (!picked) return setError('Choose the order to link')
    if (!remove && !supplier) return setError('Choose a supplier')
    const problem = remove ? '' : validateSupplierDetails(details)
    if (problem) return setError(problem)
    if (remove && !window.confirm(`Remove ${order.supplier.companyName} from order ${order.orderNumber}? The order itself is kept.`)) return
    setSaving(remove ? 'remove' : 'save')
    const res = await updateOrderSupplier(picked._id, remove ? '' : supplier._id, remove ? {} : details)
    setSaving('')
    if (!res.success) return setError(res.message || 'Could not save')
    toast(res.message || 'Saved')
    onSaved(res.order)
  }

  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={order ? (hadSupplier ? 'Supplier for this order' : 'Assign a supplier') : 'Link an existing order'}
      subtitle={order ? `Order ${order.orderNumber}` : fixedSupplier ? `To ${supplierLabel(fixedSupplier)}` : undefined}
      footer={
        <>
          {hadSupplier && (
            <Button variant="ghost" icon="trash" className="mr-auto text-red-600 hover:bg-red-50" loading={saving === 'remove'} onClick={() => save(true)}>Remove supplier</Button>
          )}
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button icon="check" loading={saving === 'save'} onClick={() => save(false)}>{hadSupplier ? 'Save changes' : order ? 'Assign supplier' : 'Link order'}</Button>
        </>
      }
    >
      <div className="space-y-5">
        <ErrorBanner message={error} />
        {!order && (
          <Field label="Order" required hint="Only orders that don't have a supplier yet are listed">
            <UnlinkedOrderPicker value={picked} onChange={setPicked} />
          </Field>
        )}
        {!fixedSupplier && (
          <Field label="Supplier" required>
            <SupplierPicker value={supplier} onChange={setSupplier} autoFocus={!hadSupplier} />
          </Field>
        )}
        <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
          <p className="mb-3 text-sm font-bold text-gray-900">Supplier purchase details</p>
          <SupplierDetailsFields value={details} onChange={setDetails} showActual={hadSupplier} />
        </div>
        <p className="text-xs text-gray-500">The order then appears in the Orders section of the supplier's profile. Customers never see supplier details.</p>
      </div>
    </Modal>
  )
}
