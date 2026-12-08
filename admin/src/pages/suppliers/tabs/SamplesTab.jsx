import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { listRecords, createRecord, updateRecord, deleteRecord, apiError } from '../../../services/supplierApi'
import {
  SAMPLE_STATUS, INSPECTION_RESULT, CURRENCIES, fmtDate, fmtMoney, fmtNumber, toInputDate, userName
} from '../../../utils/supplierConstants'
import {
  Button, Card, MapBadge, Modal, ConfirmModal, Field, Input, Select, Textarea, EmptyState, Spinner, ErrorBanner, toast, cx
} from '../../../components/suppliers/ui'

const TH = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
const TD = 'px-4 py-3 text-sm text-gray-900'
const STATUS_OPTIONS = Object.entries(SAMPLE_STATUS).map(([value, v]) => ({ value, label: v.label }))
const INSPECTION_OPTIONS = Object.entries(INSPECTION_RESULT).map(([value, v]) => ({ value, label: v.label }))
const PAID_BY = [{ value: 'company', label: 'Our company' }, { value: 'supplier', label: 'Supplier (free sample)' }, { value: 'customer', label: 'Customer' }]
const PAID_LABEL = { company: 'Paid by us', supplier: 'Free from supplier', customer: 'Paid by customer' }

const s = (v) => (v === null || v === undefined ? '' : String(v))

const emptyForm = () => ({
  quotation: '', productName: '', description: '', quantity: '1', requestDate: toInputDate(new Date()),
  cost: '', currency: 'USD', paidBy: '', courier: '', trackingNumber: '', dispatchedDate: '', receivedDate: '',
  status: 'requested', inspection: { result: 'pending', defects: '', notes: '' }, feedback: ''
})

const toForm = (x) => ({
  quotation: x.quotation?._id || x.quotation || '', productName: x.productName || '', description: x.description || '',
  quantity: s(x.quantity), requestDate: toInputDate(x.requestDate), cost: s(x.cost), currency: x.currency || 'USD',
  paidBy: x.paidBy || '', courier: x.courier || '', trackingNumber: x.trackingNumber || '',
  dispatchedDate: toInputDate(x.dispatchedDate), receivedDate: toInputDate(x.receivedDate), status: x.status || 'requested',
  inspection: { result: x.inspection?.result || 'pending', defects: x.inspection?.defects || '', notes: x.inspection?.notes || '' },
  feedback: x.feedback || ''
})

// Mounted only while open, so state initialises from the record being edited
const SampleFormModal = ({ supplierId, editing, quotations, onClose, onSaved }) => {
  const [form, setForm] = useState(() => (editing ? toForm(editing) : emptyForm()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setInspection = (k, v) => setForm((f) => ({ ...f, inspection: { ...f.inspection, [k]: v } }))
  const pickQuotation = (id) => {
    const q = quotations.find((x) => x._id === id)
    setForm((f) => ({
      ...f,
      quotation: id,
      productName: q && !f.productName ? q.productName : f.productName,
      cost: q && f.cost === '' && q.sampleCost != null ? s(q.sampleCost) : f.cost,
      currency: q && f.cost === '' ? q.currency : f.currency
    }))
  }

  const submit = async (e) => {
    e?.preventDefault()
    if (!form.productName.trim()) return setError('Product name is required')
    setSaving(true)
    setError('')
    const payload = { ...form, quantity: form.quantity === '' ? 1 : Number(form.quantity), cost: form.cost === '' ? '' : Number(form.cost) }
    try {
      if (editing) await updateRecord(supplierId, 'samples', editing._id, payload)
      else await createRecord(supplierId, 'samples', payload)
      toast(editing ? 'Sample updated' : 'Sample request added')
      onSaved()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open size="lg" title={editing ? 'Edit sample' : 'New sample request'} onClose={onClose}
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button loading={saving} onClick={submit}>{editing ? 'Save changes' : 'Add sample'}</Button></>}>
      <form onSubmit={submit} className="space-y-5">
        <ErrorBanner message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Linked quotation" hint="Optional – picking one fills in the product">
            <Select placeholder="None" value={form.quotation} onChange={(e) => pickQuotation(e.target.value)}
              options={quotations.map((q) => ({ value: q._id, label: `${q.productName} – ${fmtMoney(q.unitPrice, q.currency)}${q.rfqReference ? ` (${q.rfqReference})` : ''}` }))} />
          </Field>
          <Field label="Product name" required><Input value={form.productName} onChange={(e) => set('productName', e.target.value)} /></Field>
          <Field label="Description / specification" className="sm:col-span-2"><Textarea rows={2} value={form.description} onChange={(e) => set('description', e.target.value)} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Quantity"><Input type="number" min="0" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} /></Field>
          <Field label="Request date"><Input type="date" value={form.requestDate} onChange={(e) => set('requestDate', e.target.value)} /></Field>
          <Field label="Cost"><Input type="number" min="0" step="any" value={form.cost} onChange={(e) => set('cost', e.target.value)} /></Field>
          <Field label="Currency"><Select options={CURRENCIES} value={form.currency} onChange={(e) => set('currency', e.target.value)} /></Field>
          <Field label="Paid by" className="sm:col-span-2"><Select placeholder="Not recorded" options={PAID_BY} value={form.paidBy} onChange={(e) => set('paidBy', e.target.value)} /></Field>
          <Field label="Status" className="sm:col-span-2"><Select options={STATUS_OPTIONS} value={form.status} onChange={(e) => set('status', e.target.value)} /></Field>
        </div>
        <div className="grid gap-4 sm:grid-cols-4">
          <Field label="Courier"><Input value={form.courier} onChange={(e) => set('courier', e.target.value)} placeholder="DHL, SF Express…" /></Field>
          <Field label="Tracking number"><Input value={form.trackingNumber} onChange={(e) => set('trackingNumber', e.target.value)} /></Field>
          <Field label="Dispatched"><Input type="date" value={form.dispatchedDate} onChange={(e) => set('dispatchedDate', e.target.value)} /></Field>
          <Field label="Received"><Input type="date" value={form.receivedDate} onChange={(e) => set('receivedDate', e.target.value)} /></Field>
        </div>
        <div className="rounded-lg border border-gray-200 bg-gray-50 p-4">
          <h4 className="mb-3 text-sm font-bold text-gray-800">Inspection</h4>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Result"><Select options={INSPECTION_OPTIONS} value={form.inspection.result} onChange={(e) => setInspection('result', e.target.value)} /></Field>
            <Field label="Defects found" className="sm:col-span-2"><Input value={form.inspection.defects} onChange={(e) => setInspection('defects', e.target.value)} /></Field>
            <Field label="Inspection notes" className="sm:col-span-3"><Textarea rows={2} value={form.inspection.notes} onChange={(e) => setInspection('notes', e.target.value)} /></Field>
          </div>
        </div>
        <Field label="Feedback to supplier / customer"><Textarea rows={2} value={form.feedback} onChange={(e) => set('feedback', e.target.value)} /></Field>
      </form>
    </Modal>
  )
}

const SamplesTab = ({ supplier, perms, readOnly, onChanged }) => {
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
    Promise.all([listRecords(supplier._id, 'samples'), listRecords(supplier._id, 'quotations')])
      .then(([samples, quotes]) => {
        if (!alive) return
        setItems(samples.data || [])
        setQuotations(quotes.data || [])
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplier._id, reloadKey])

  const counts = useMemo(() => items.reduce((m, x) => ({ ...m, [x.status]: (m[x.status] || 0) + 1 }), {}), [items])

  const saved = () => { setFormOpen(false); setEditing(null); load(); onChanged?.() }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteRecord(supplier._id, 'samples', deleting._id)
      toast('Sample deleted')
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
    <Card title="Samples" subtitle="Sample requests, shipment tracking and inspection results" noBody
      actions={canEdit && <Button size="sm" icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>Request sample</Button>}>
      <div className="grid grid-cols-3 gap-2 border-b border-gray-100 p-4 sm:grid-cols-6">
        {Object.entries(SAMPLE_STATUS).map(([key, st]) => (
          <div key={key} className="rounded-lg border border-gray-100 bg-gray-50 px-3 py-2">
            <div className="flex items-center gap-1.5 text-xs font-medium text-gray-500"><span className={cx('h-2 w-2 rounded-full', st.dot)} />{st.label}</div>
            <div className="mt-0.5 text-xl font-bold text-gray-900">{counts[key] || 0}</div>
          </div>
        ))}
      </div>
      {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
      {loading ? (
        <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon="box" title="No samples yet" message="Track sample requests, courier details and inspection results for this supplier."
          action={canEdit && <Button icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>Request sample</Button>} />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className={TH}>Product</th><th className={TH}>Qty</th><th className={TH}>Requested</th><th className={TH}>Cost</th>
                <th className={TH}>Shipment</th><th className={TH}>Status</th><th className={TH}>Inspection</th><th className={TH}><span className="sr-only">Actions</span></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((x) => (
                <tr key={x._id} className="hover:bg-gray-50">
                  <td className={TD}>
                    <div className="font-semibold">{x.productName}</div>
                    {x.quotation && <div className="text-xs text-gray-500">Quote: {x.quotation.productName} @ {fmtMoney(x.quotation.unitPrice, x.quotation.currency)}</div>}
                    {x.description && <div className="max-w-xs truncate text-xs text-gray-400" title={x.description}>{x.description}</div>}
                  </td>
                  <td className={TD}>{fmtNumber(x.quantity)}</td>
                  <td className={cx(TD, 'whitespace-nowrap')}>{fmtDate(x.requestDate)}</td>
                  <td className={cx(TD, 'whitespace-nowrap')}>
                    {x.cost != null ? fmtMoney(x.cost, x.currency) : '—'}
                    {x.paidBy && <div className="text-xs text-gray-500">{PAID_LABEL[x.paidBy]}</div>}
                  </td>
                  <td className={cx(TD, 'whitespace-nowrap')}>
                    {x.courier || x.trackingNumber ? <div>{x.courier}{x.trackingNumber && <span className="ml-1 font-mono text-xs text-gray-600">#{x.trackingNumber}</span>}</div> : <span className="text-gray-400">—</span>}
                    <div className="text-xs text-gray-500">
                      {x.dispatchedDate && <>Sent {fmtDate(x.dispatchedDate)}</>}
                      {x.receivedDate && <> · Received {fmtDate(x.receivedDate)}</>}
                    </div>
                  </td>
                  <td className={TD}><MapBadge map={SAMPLE_STATUS} value={x.status} /></td>
                  <td className={TD}>
                    <MapBadge map={INSPECTION_RESULT} value={x.inspection?.result || 'pending'} />
                    {x.inspection?.inspectedBy && <div className="mt-0.5 text-xs text-gray-500">{userName(x.inspection.inspectedBy)} · {fmtDate(x.inspection.inspectedAt)}</div>}
                    {x.inspection?.defects && <div className="max-w-[14rem] truncate text-xs text-red-600" title={x.inspection.defects}>{x.inspection.defects}</div>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-right text-sm">
                    {canEdit && <button onClick={() => { setEditing(x); setFormOpen(true) }} className="mr-3 font-medium text-blue-600 hover:text-blue-900">Edit</button>}
                    {canDelete && <button onClick={() => setDeleting(x)} className="font-medium text-red-600 hover:text-red-800">Delete</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {formOpen && <SampleFormModal supplierId={supplier._id} editing={editing} quotations={quotations} onClose={() => { setFormOpen(false); setEditing(null) }} onSaved={saved} />}
      <ConfirmModal open={!!deleting} title="Delete sample?" message={deleting && <>Delete the sample record for <b>{deleting.productName}</b>?</>}
        confirmLabel="Delete" busy={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </Card>
  )
}

export default SamplesTab
