import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { listRecords, createRecord, updateRecord, deleteRecord, lookupCustomerOrders, apiError } from '../../../services/supplierApi'
import { ORDER_STATUS, CURRENCIES, fmtDate, fmtMoney, fmtNumber, toInputDate, daysUntil } from '../../../utils/supplierConstants'
import {
  Button, Card, MapBadge, Badge, Modal, ConfirmModal, Field, Input, Select, Textarea, EmptyState, Spinner, ErrorBanner,
  StatCard, Icon, toast, cx, useDebounce
} from '../../../components/suppliers/ui'

const TH = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
const TD = 'px-4 py-3 text-sm text-gray-900'
const STATUS_OPTIONS = Object.entries(ORDER_STATUS).map(([value, v]) => ({ value, label: v.label }))
const CLOSED = ['delivered', 'cancelled']
const s = (v) => (v === null || v === undefined ? '' : String(v))

const isOverdue = (o) => o.expectedDeliveryDate && !CLOSED.includes(o.status) && o.status !== 'draft' && daysUntil(o.expectedDeliveryDate) < 0
const openIssues = (o) => (o.issues || []).filter((i) => i.status === 'open').length

const emptyForm = () => ({
  poNumber: '', customerOrder: null, quotation: '', currency: 'USD', items: [{ productName: '', quantity: '', unit: 'pcs', unitPrice: '' }],
  totalAmount: '', orderDate: toInputDate(new Date()), expectedDeliveryDate: '', actualDeliveryDate: '', status: 'confirmed',
  milestones: [], issues: [], notes: ''
})

const toForm = (o) => ({
  poNumber: o.poNumber || '',
  customerOrder: o.customerOrder ? { _id: o.customerOrder._id || o.customerOrder, orderNumber: o.customerOrder.orderNumber || 'Linked order' } : null,
  quotation: o.quotation?._id || o.quotation || '',
  currency: o.currency || 'USD',
  items: (o.items || []).map((i) => ({ productName: i.productName, quantity: s(i.quantity), unit: i.unit || 'pcs', unitPrice: s(i.unitPrice) })),
  totalAmount: s(o.totalAmount),
  orderDate: toInputDate(o.orderDate),
  expectedDeliveryDate: toInputDate(o.expectedDeliveryDate),
  actualDeliveryDate: toInputDate(o.actualDeliveryDate),
  status: o.status || 'confirmed',
  milestones: (o.milestones || []).map((m) => ({ _id: m._id, label: m.label, dueDate: toInputDate(m.dueDate), completedDate: toInputDate(m.completedDate), notes: m.notes || '' })),
  issues: (o.issues || []).map((i) => ({ _id: i._id, title: i.title, description: i.description || '', severity: i.severity || 'medium', status: i.status || 'open', resolution: i.resolution || '', reportedAt: i.reportedAt, resolvedAt: i.resolvedAt })),
  notes: o.notes || ''
})

/* Searchable customer-order picker */
const CustomerOrderPicker = ({ value, onChange }) => {
  const [search, setSearch] = useState('')
  const [results, setResults] = useState([])
  const [open, setOpen] = useState(false)
  const debounced = useDebounce(search)

  useEffect(() => {
    if (!open) return
    let alive = true
    lookupCustomerOrders(debounced)
      .then((r) => alive && setResults(r.data || []))
      .catch(() => alive && setResults([]))
    return () => { alive = false }
  }, [debounced, open])

  if (value) {
    return (
      <div className="flex items-center justify-between rounded-lg border border-gray-300 bg-gray-50 px-3 py-2 text-sm">
        <span className="font-semibold text-gray-800">{value.orderNumber}</span>
        <button type="button" onClick={() => onChange(null)} className="text-xs font-semibold text-red-600 hover:text-red-800">Clear</button>
      </div>
    )
  }
  return (
    <div className="relative">
      <Input value={search} placeholder="Search order number…" onFocus={() => setOpen(true)} onBlur={() => setTimeout(() => setOpen(false), 150)} onChange={(e) => setSearch(e.target.value)} />
      {open && (
        <div className="absolute z-10 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-xs text-gray-400">No customer orders found</p>
          ) : results.map((o) => (
            <button type="button" key={o._id} onMouseDown={() => { onChange({ _id: o._id, orderNumber: o.orderNumber }); setSearch('') }}
              className="flex w-full items-center justify-between px-3 py-2 text-left text-sm hover:bg-gray-50">
              <span className="font-medium">{o.orderNumber}</span>
              <span className="text-xs text-gray-400">{o.status} · {fmtDate(o.createdAt)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

const RowList = ({ title, onAdd, addLabel, children, empty }) => (
  <div>
    <div className="mb-2 flex items-center justify-between">
      <h4 className="text-sm font-bold text-gray-800">{title}</h4>
      <Button size="xs" variant="subtle" icon="plus" onClick={onAdd}>{addLabel}</Button>
    </div>
    {empty ? <p className="text-xs text-gray-400">None recorded.</p> : <div className="space-y-2">{children}</div>}
  </div>
)

const RemoveBtn = ({ onClick, label }) => (
  <button type="button" onClick={onClick} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={label}><Icon name="trash" /></button>
)

// Mounted only while open, so state initialises from the record being edited
const OrderFormModal = ({ supplierId, editing, quotations, onClose, onSaved }) => {
  const [form, setForm] = useState(() => {
    const f = editing ? toForm(editing) : emptyForm()
    if (!f.items.length) f.items = [{ productName: '', quantity: '', unit: 'pcs', unitPrice: '' }]
    return f
  })
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setRow = (list, i, k, v) => setForm((f) => ({ ...f, [list]: f[list].map((r, j) => (j === i ? { ...r, [k]: v } : r)) }))
  const addRow = (list, row) => setForm((f) => ({ ...f, [list]: [...f[list], row] }))
  const removeRow = (list, i) => setForm((f) => ({ ...f, [list]: f[list].filter((_, j) => j !== i) }))

  const itemsTotal = form.items.reduce((sum, i) => sum + (Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), 0)

  const pickQuotation = (id) => {
    const q = quotations.find((x) => x._id === id)
    setForm((f) => {
      const next = { ...f, quotation: id }
      const blankItems = f.items.every((i) => !i.productName)
      if (q && blankItems) {
        next.currency = q.currency
        next.items = [{ productName: q.productName, quantity: s(q.moq), unit: q.unit || 'pcs', unitPrice: s(q.unitPrice) }]
      }
      return next
    })
  }

  const submit = async (e) => {
    e?.preventDefault()
    if (!form.poNumber.trim()) return setError('PO number is required')
    if (form.milestones.some((m) => !m.label.trim())) return setError('Every milestone needs a label')
    if (form.issues.some((i) => !i.title.trim())) return setError('Every issue needs a title')
    setSaving(true)
    setError('')
    const payload = {
      ...form,
      customerOrder: form.customerOrder?._id || '',
      items: form.items.filter((i) => i.productName.trim()).map((i) => ({ productName: i.productName.trim(), quantity: Number(i.quantity) || 0, unit: i.unit || 'pcs', unitPrice: Number(i.unitPrice) || 0 })),
      totalAmount: itemsTotal > 0 ? itemsTotal : Number(form.totalAmount) || 0,
      milestones: form.milestones.map((m) => ({ ...m, dueDate: m.dueDate || null, completedDate: m.completedDate || null })),
      issues: form.issues
    }
    try {
      if (editing) await updateRecord(supplierId, 'orders', editing._id, payload)
      else await createRecord(supplierId, 'orders', payload)
      toast(editing ? 'Order updated' : 'Purchase order added')
      onSaved()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open size="xl" title={editing ? `Edit ${editing.poNumber}` : 'New purchase order'} subtitle="Order placed with this supplier" onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={submit}>{editing ? 'Save changes' : 'Add order'}</Button></>}>
      <form onSubmit={submit} className="space-y-6">
        <ErrorBanner message={error} />
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="PO number" required><Input value={form.poNumber} onChange={(e) => set('poNumber', e.target.value)} placeholder="PO-2026-001" /></Field>
          <Field label="Customer order" hint="Optional link to the customer's order"><CustomerOrderPicker value={form.customerOrder} onChange={(v) => set('customerOrder', v)} /></Field>
          <Field label="Based on quotation">
            <Select placeholder="None" value={form.quotation} onChange={(e) => pickQuotation(e.target.value)}
              options={quotations.map((q) => ({ value: q._id, label: `${q.productName} – ${fmtMoney(q.unitPrice, q.currency)}` }))} />
          </Field>
          <Field label="Status"><Select options={STATUS_OPTIONS} value={form.status} onChange={(e) => set('status', e.target.value)} /></Field>
          <Field label="Order date"><Input type="date" value={form.orderDate} onChange={(e) => set('orderDate', e.target.value)} /></Field>
          <Field label="Agreed delivery date"><Input type="date" value={form.expectedDeliveryDate} onChange={(e) => set('expectedDeliveryDate', e.target.value)} /></Field>
          <Field label="Actual delivery date" hint="Set automatically when marked delivered"><Input type="date" value={form.actualDeliveryDate} onChange={(e) => set('actualDeliveryDate', e.target.value)} /></Field>
          <Field label="Currency"><Select options={CURRENCIES} value={form.currency} onChange={(e) => set('currency', e.target.value)} /></Field>
        </div>

        <RowList title="Line items" addLabel="Add item" onAdd={() => addRow('items', { productName: '', quantity: '', unit: 'pcs', unitPrice: '' })} empty={!form.items.length}>
          <div className="hidden grid-cols-12 gap-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400 sm:grid">
            <span className="col-span-5">Product</span><span className="col-span-2">Quantity</span><span className="col-span-1">Unit</span><span className="col-span-2">Unit price</span><span className="col-span-2 text-right">Line total</span>
          </div>
          {form.items.map((i, idx) => (
            <div key={idx} className="grid grid-cols-12 items-center gap-2">
              <Input className="col-span-12 sm:col-span-5" placeholder="Product" value={i.productName} onChange={(e) => setRow('items', idx, 'productName', e.target.value)} />
              <Input className="col-span-4 sm:col-span-2" type="number" min="0" placeholder="Qty" value={i.quantity} onChange={(e) => setRow('items', idx, 'quantity', e.target.value)} />
              <Input className="col-span-3 sm:col-span-1" placeholder="pcs" value={i.unit} onChange={(e) => setRow('items', idx, 'unit', e.target.value)} />
              <Input className="col-span-5 sm:col-span-2" type="number" min="0" step="any" placeholder="Price" value={i.unitPrice} onChange={(e) => setRow('items', idx, 'unitPrice', e.target.value)} />
              <div className="col-span-12 flex items-center justify-end gap-1 text-sm font-medium text-gray-700 sm:col-span-2">
                {fmtMoney((Number(i.quantity) || 0) * (Number(i.unitPrice) || 0), form.currency)}
                <RemoveBtn label="Remove item" onClick={() => removeRow('items', idx)} />
              </div>
            </div>
          ))}
        </RowList>
        <div className="flex flex-col items-end gap-2">
          {itemsTotal > 0 ? (
            <p className="text-sm text-gray-600">Order total: <span className="text-lg font-bold text-gray-900">{fmtMoney(itemsTotal, form.currency)}</span></p>
          ) : (
            <Field label={`Order total (${form.currency})`} hint="Enter manually when line items have no prices" className="w-56">
              <Input type="number" min="0" step="any" value={form.totalAmount} onChange={(e) => set('totalAmount', e.target.value)} />
            </Field>
          )}
        </div>

        <RowList title="Delivery milestones" addLabel="Add milestone" onAdd={() => addRow('milestones', { label: '', dueDate: '', completedDate: '', notes: '' })} empty={!form.milestones.length}>
          {form.milestones.map((m, idx) => {
            const done = !!m.completedDate
            const late = !done && m.dueDate && daysUntil(m.dueDate) < 0
            return (
              <div key={m._id || idx} className="grid grid-cols-12 items-center gap-2">
                <Input className="col-span-12 sm:col-span-4" placeholder="e.g. Production complete" value={m.label} onChange={(e) => setRow('milestones', idx, 'label', e.target.value)} />
                <Input className="col-span-6 sm:col-span-2" type="date" title="Due date" value={m.dueDate} onChange={(e) => setRow('milestones', idx, 'dueDate', e.target.value)} />
                <Input className="col-span-6 sm:col-span-2" type="date" title="Completed date" value={m.completedDate} onChange={(e) => setRow('milestones', idx, 'completedDate', e.target.value)} />
                <Input className="col-span-9 sm:col-span-3" placeholder="Notes" value={m.notes} onChange={(e) => setRow('milestones', idx, 'notes', e.target.value)} />
                <div className="col-span-3 flex items-center justify-end gap-1 sm:col-span-1">
                  {done ? <span className="text-emerald-600" title="Completed"><Icon name="check" /></span> : late ? <span className="text-red-600" title="Overdue"><Icon name="alert" /></span> : null}
                  <RemoveBtn label="Remove milestone" onClick={() => removeRow('milestones', idx)} />
                </div>
              </div>
            )
          })}
          <p className="text-[11px] text-gray-400">Columns: milestone · due date · completed date · notes</p>
        </RowList>

        <RowList title="Issues" addLabel="Log issue" onAdd={() => addRow('issues', { title: '', description: '', severity: 'medium', status: 'open', resolution: '' })} empty={!form.issues.length}>
          {form.issues.map((i, idx) => (
            <div key={i._id || idx} className={cx('space-y-2 rounded-lg border p-3', i.status === 'open' ? 'border-amber-200 bg-amber-50/50' : 'border-gray-200')}>
              <div className="grid grid-cols-12 items-center gap-2">
                <Input className="col-span-12 sm:col-span-6" placeholder="Issue title" value={i.title} onChange={(e) => setRow('issues', idx, 'title', e.target.value)} />
                <Select className="col-span-5 sm:col-span-2" value={i.severity} onChange={(e) => setRow('issues', idx, 'severity', e.target.value)} options={[{ value: 'low', label: 'Low' }, { value: 'medium', label: 'Medium' }, { value: 'high', label: 'High' }]} />
                <Select className="col-span-5 sm:col-span-3" value={i.status} onChange={(e) => setRow('issues', idx, 'status', e.target.value)} options={[{ value: 'open', label: 'Open' }, { value: 'resolved', label: 'Resolved' }]} />
                <div className="col-span-2 flex justify-end sm:col-span-1"><RemoveBtn label="Remove issue" onClick={() => removeRow('issues', idx)} /></div>
              </div>
              <Textarea rows={2} placeholder="Description" value={i.description} onChange={(e) => setRow('issues', idx, 'description', e.target.value)} />
              {i.status === 'resolved' && <Input placeholder="Resolution" value={i.resolution} onChange={(e) => setRow('issues', idx, 'resolution', e.target.value)} />}
            </div>
          ))}
        </RowList>

        <Field label="Notes"><Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
      </form>
    </Modal>
  )
}

const DeliveryCell = ({ o }) => {
  if (!o.actualDeliveryDate) return <span className="text-gray-400">—</span>
  return (
    <div>
      <div>{fmtDate(o.actualDeliveryDate)}</div>
      {o.deliveredOnTime === true && <Badge className="mt-0.5 bg-emerald-100 text-emerald-700">On time</Badge>}
      {o.deliveredOnTime === false && <Badge className="mt-0.5 bg-red-100 text-red-700">Late</Badge>}
    </div>
  )
}

const OrdersTab = ({ supplier, perms, readOnly, onChanged }) => {
  const [items, setItems] = useState([])
  const [quotations, setQuotations] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const canEdit = perms.edit && !readOnly
  const canDelete = perms.remove && !readOnly

  const [reloadKey, setReloadKey] = useState(0)
  // Re-runs the fetch effect below (e.g. after a change)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    Promise.all([listRecords(supplier._id, 'orders'), listRecords(supplier._id, 'quotations')])
      .then(([orders, quotes]) => {
        if (!alive) return
        setItems(orders.data || [])
        setQuotations(quotes.data || [])
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplier._id, reloadKey])

  const stats = useMemo(() => {
    const delivered = items.filter((o) => o.deliveredOnTime !== null && o.deliveredOnTime !== undefined)
    const onTime = delivered.filter((o) => o.deliveredOnTime).length
    return {
      total: items.length,
      active: items.filter((o) => !CLOSED.includes(o.status) && o.status !== 'draft').length,
      overdue: items.filter(isOverdue).length,
      onTimeRate: delivered.length ? Math.round((onTime / delivered.length) * 100) : null,
      delivered: delivered.length,
      issues: items.reduce((sum, o) => sum + openIssues(o), 0)
    }
  }, [items])

  const saved = () => { setFormOpen(false); setEditing(null); load(); onChanged?.() }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteRecord(supplier._id, 'orders', deleting._id)
      toast('Order deleted')
      setDeleting(null)
      load()
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total orders" value={stats.total} icon="doc" />
        <StatCard label="Active" value={stats.active} sub={stats.overdue ? `${stats.overdue} overdue` : 'None overdue'} tone={stats.overdue ? 'red' : 'blue'} icon="truck" />
        <StatCard label="On-time delivery" value={stats.onTimeRate === null ? '—' : `${stats.onTimeRate}%`} sub={`${stats.delivered} delivered with agreed date`} tone="green" icon="clock" />
        <StatCard label="Open issues" value={stats.issues} tone={stats.issues ? 'amber' : 'gray'} icon="alert" />
      </div>

      <Card title="Purchase orders" subtitle="Orders placed with this supplier and their delivery performance" noBody
        actions={canEdit && <Button size="sm" icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>New order</Button>}>
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
        ) : items.length === 0 ? (
          <EmptyState icon="truck" title="No orders yet" message="Record purchase orders placed with this supplier to track milestones, delivery and issues."
            action={canEdit && <Button icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>New order</Button>} />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className={TH}>PO</th><th className={TH}>Items</th><th className={TH}>Total</th><th className={TH}>Ordered</th>
                  <th className={TH}>Agreed delivery</th><th className={TH}>Delivered</th><th className={TH}>Status</th><th className={TH}>Issues</th>
                  <th className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((o) => {
                  const overdue = isOverdue(o)
                  const issues = openIssues(o)
                  const qty = (o.items || []).reduce((sum, i) => sum + (i.quantity || 0), 0)
                  return (
                    <tr key={o._id} className="hover:bg-gray-50">
                      <td className={TD}>
                        <div className="font-semibold">{o.poNumber}</div>
                        {o.customerOrder?.orderNumber && <div className="text-xs text-gray-500">Customer order {o.customerOrder.orderNumber}</div>}
                      </td>
                      <td className={TD}>
                        {(o.items || []).length ? (
                          <>
                            <div className="max-w-[16rem] truncate" title={o.items.map((i) => i.productName).join(', ')}>{o.items[0].productName}{o.items.length > 1 && <span className="text-gray-400"> +{o.items.length - 1} more</span>}</div>
                            <div className="text-xs text-gray-500">{fmtNumber(qty)} units</div>
                          </>
                        ) : <span className="text-gray-400">—</span>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap font-semibold')}>{fmtMoney(o.totalAmount, o.currency)}</td>
                      <td className={cx(TD, 'whitespace-nowrap')}>{fmtDate(o.orderDate)}</td>
                      <td className={cx(TD, 'whitespace-nowrap')}>
                        <span className={overdue ? 'font-semibold text-red-600' : ''}>{fmtDate(o.expectedDeliveryDate)}</span>
                        {overdue && <div className="text-xs text-red-500">{-daysUntil(o.expectedDeliveryDate)}d overdue</div>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap')}><DeliveryCell o={o} /></td>
                      <td className={TD}><MapBadge map={ORDER_STATUS} value={o.status} /></td>
                      <td className={TD}>{issues ? <Badge className="bg-amber-100 text-amber-700">{issues} open</Badge> : <span className="text-gray-400">—</span>}</td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-sm">
                        {canEdit && <button onClick={() => { setEditing(o); setFormOpen(true) }} className="mr-3 font-medium text-blue-600 hover:text-blue-900">Edit</button>}
                        {canDelete && <button onClick={() => setDeleting(o)} className="font-medium text-red-600 hover:text-red-800">Delete</button>}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {formOpen && <OrderFormModal supplierId={supplier._id} editing={editing} quotations={quotations} onClose={() => { setFormOpen(false); setEditing(null) }} onSaved={saved} />}
      <ConfirmModal open={!!deleting} title="Delete order?" message={deleting && <>Delete purchase order <b>{deleting.poNumber}</b>? Its milestones and issues are removed too.</>}
        confirmLabel="Delete" busy={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  )
}

export default OrdersTab
