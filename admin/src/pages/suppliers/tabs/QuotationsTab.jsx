import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { listRecords, createRecord, updateRecord, deleteRecord, apiError } from '../../../services/supplierApi'
import {
  QUOTATION_STATUS, CURRENCIES, INCOTERMS, DEFAULT_USD_RATES,
  fmtDate, fmtDateTime, fmtMoney, fmtNumber, toInputDate, daysUntil, userName
} from '../../../utils/supplierConstants'
import {
  Button, Card, MapBadge, Badge, Modal, ConfirmModal, Field, Input, Select, Textarea, Checkbox,
  EmptyState, Spinner, ErrorBanner, Icon, toast, cx
} from '../../../components/suppliers/ui'

const TH = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
const TD = 'px-4 py-3 text-sm text-gray-900'

const COMMERCIAL_FIELDS = ['unitPrice', 'currency', 'usdRate', 'moq', 'priceBreaks', 'leadTimeDays', 'paymentTerms', 'incoterm', 'validUntil', 'toolingCost']
const FIELD_LABELS = {
  unitPrice: 'Unit price', currency: 'Currency', usdRate: 'USD rate', moq: 'MOQ', priceBreaks: 'Price breaks',
  leadTimeDays: 'Lead time (days)', paymentTerms: 'Payment terms', incoterm: 'Incoterm', validUntil: 'Valid until', toolingCost: 'Tooling cost'
}
const STATUS_OPTIONS = Object.entries(QUOTATION_STATUS).map(([value, v]) => ({ value, label: v.label }))

const s = (v) => (v === null || v === undefined ? '' : String(v))
const num = (v) => (v === '' || v === null || v === undefined ? '' : Number(v))

const emptyForm = () => ({
  productName: '', rfqReference: '', specifications: '', quotationNumber: '',
  currency: 'USD', unitPrice: '', usdRate: '1', unit: 'pcs', moq: '', priceBreaks: [], toolingCost: '',
  leadTimeDays: '', paymentTerms: '', incoterm: '', portOfLoading: '', packaging: '',
  quotationDate: toInputDate(new Date()), validUntil: '',
  sampleAvailable: false, sampleCost: '', sampleLeadTimeDays: '',
  shippingAssumptions: '', exclusions: '', notes: '',
  status: 'received', statusReason: ''
})

const toForm = (q) => ({
  productName: q.productName || '', rfqReference: q.rfqReference || '', specifications: q.specifications || '', quotationNumber: q.quotationNumber || '',
  currency: q.currency || 'USD', unitPrice: s(q.unitPrice), usdRate: s(q.usdRate ?? 1), unit: q.unit || 'pcs', moq: s(q.moq),
  priceBreaks: (q.priceBreaks || []).map((b) => ({ minQty: s(b.minQty), unitPrice: s(b.unitPrice) })), toolingCost: s(q.toolingCost),
  leadTimeDays: s(q.leadTimeDays), paymentTerms: q.paymentTerms || '', incoterm: q.incoterm || '', portOfLoading: q.portOfLoading || '', packaging: q.packaging || '',
  quotationDate: toInputDate(q.quotationDate), validUntil: toInputDate(q.validUntil),
  sampleAvailable: !!q.sampleAvailable, sampleCost: s(q.sampleCost), sampleLeadTimeDays: s(q.sampleLeadTimeDays),
  shippingAssumptions: q.shippingAssumptions || '', exclusions: q.exclusions || '', notes: q.notes || '',
  status: q.status || 'received', statusReason: q.statusReason || ''
})

const toPayload = (f) => ({
  ...f,
  unitPrice: num(f.unitPrice),
  usdRate: f.currency === 'USD' ? 1 : num(f.usdRate),
  moq: num(f.moq),
  toolingCost: num(f.toolingCost),
  leadTimeDays: num(f.leadTimeDays),
  sampleCost: num(f.sampleCost),
  sampleLeadTimeDays: num(f.sampleLeadTimeDays),
  priceBreaks: f.priceBreaks
    .filter((b) => b.minQty !== '' && b.unitPrice !== '')
    .map((b) => ({ minQty: Number(b.minQty), unitPrice: Number(b.unitPrice) }))
})

const commercialKey = (f) => JSON.stringify(COMMERCIAL_FIELDS.map((k) => (k === 'priceBreaks' ? toPayload(f).priceBreaks : k === 'usdRate' && f.currency === 'USD' ? '1' : s(f[k]))))

const fmtSnapshotValue = (field, v, currency) => {
  if (v === null || v === undefined || v === '') return '—'
  if (field === 'validUntil') return fmtDate(v)
  if (field === 'priceBreaks') return Array.isArray(v) && v.length ? v.map((b) => `≥${fmtNumber(b.minQty)}: ${b.unitPrice}`).join(', ') : '—'
  if (field === 'unitPrice' || field === 'toolingCost') return fmtMoney(v, currency)
  return String(v)
}

const ValidityCell = ({ date }) => {
  if (!date) return <span className="text-gray-400">No expiry</span>
  const d = daysUntil(date)
  const cls = d < 0 ? 'text-red-600 font-semibold' : d <= 7 ? 'text-amber-600 font-semibold' : 'text-gray-700'
  return (
    <div>
      <div className={cls}>{fmtDate(date)}</div>
      <div className={cx('text-xs', d < 0 ? 'text-red-500' : d <= 7 ? 'text-amber-500' : 'text-gray-400')}>
        {d < 0 ? `Expired ${-d}d ago` : d === 0 ? 'Expires today' : `${d}d left`}
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Form modal                                                          */
/* ------------------------------------------------------------------ */
const Section = ({ title, children }) => (
  <div className="space-y-3">
    <h4 className="border-b border-gray-100 pb-1 text-sm font-bold text-gray-800">{title}</h4>
    {children}
  </div>
)

// Mounted only while open, so state initialises from the record being edited
const QuotationFormModal = ({ supplierId, editing, onClose, onSaved }) => {
  const [form, setForm] = useState(() => (editing ? toForm(editing) : emptyForm()))
  const [initialKey] = useState(() => commercialKey(editing ? toForm(editing) : emptyForm()))
  const [revisionNote, setRevisionNote] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setCurrency = (c) => setForm((f) => ({ ...f, currency: c, usdRate: c === 'USD' ? '1' : s(DEFAULT_USD_RATES[c] ?? '') }))
  const setBreak = (i, k, v) => setForm((f) => ({ ...f, priceBreaks: f.priceBreaks.map((b, j) => (j === i ? { ...b, [k]: v } : b)) }))

  const commercialChanged = editing && commercialKey(form) !== initialKey
  const usdPreview = form.currency !== 'USD' && form.unitPrice !== '' && form.usdRate !== '' ? Number(form.unitPrice) * Number(form.usdRate) : null

  const submit = async (e) => {
    e?.preventDefault()
    if (!form.productName.trim()) return setError('Product name is required')
    if (form.unitPrice === '') return setError('Unit price is required')
    if (form.currency !== 'USD' && !(Number(form.usdRate) > 0)) return setError('Enter the USD exchange rate so this offer can be compared')
    setSaving(true)
    setError('')
    try {
      const payload = toPayload(form)
      if (editing) {
        if (commercialChanged) payload.revisionNote = revisionNote
        await updateRecord(supplierId, 'quotations', editing._id, payload)
        toast(commercialChanged ? 'Quotation updated – new revision recorded' : 'Quotation updated')
      } else {
        await createRecord(supplierId, 'quotations', payload)
        toast('Quotation added')
      }
      onSaved()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open
      size="lg"
      title={editing ? 'Edit quotation' : 'Add quotation'}
      subtitle={editing ? `Revision v${editing.revisionNumber || 1}` : 'Record a supplier offer'}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button loading={saving} onClick={submit}>{editing ? 'Save changes' : 'Add quotation'}</Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-6">
        <ErrorBanner message={error} />
        <Section title="Product">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Product name" required><Input value={form.productName} onChange={(e) => set('productName', e.target.value)} /></Field>
            <Field label="RFQ reference" hint="Use the same reference for offers from different suppliers to compare them">
              <Input value={form.rfqReference} onChange={(e) => set('rfqReference', e.target.value)} placeholder="e.g. RFQ-LED-01" />
            </Field>
            <Field label="Supplier quotation no."><Input value={form.quotationNumber} onChange={(e) => set('quotationNumber', e.target.value)} /></Field>
            <Field label="Specifications" className="sm:col-span-2"><Textarea rows={2} value={form.specifications} onChange={(e) => set('specifications', e.target.value)} /></Field>
          </div>
        </Section>

        <Section title="Price">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Currency"><Select options={CURRENCIES} value={form.currency} onChange={(e) => setCurrency(e.target.value)} /></Field>
            <Field label="Unit price" required hint={usdPreview !== null ? `≈ ${fmtMoney(usdPreview, 'USD')}` : undefined}>
              <Input type="number" min="0" step="any" value={form.unitPrice} onChange={(e) => set('unitPrice', e.target.value)} />
            </Field>
            {form.currency !== 'USD' ? (
              <Field label="USD rate" hint={`Value of 1 ${form.currency} in USD`}>
                <Input type="number" min="0" step="any" value={form.usdRate} onChange={(e) => set('usdRate', e.target.value)} />
              </Field>
            ) : <div className="hidden sm:block" />}
            <Field label="Unit"><Input value={form.unit} onChange={(e) => set('unit', e.target.value)} /></Field>
            <Field label="MOQ"><Input type="number" min="0" value={form.moq} onChange={(e) => set('moq', e.target.value)} /></Field>
            <Field label="Tooling / customisation cost"><Input type="number" min="0" step="any" value={form.toolingCost} onChange={(e) => set('toolingCost', e.target.value)} /></Field>
          </div>
          <div>
            <div className="mb-1 flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wide text-gray-500">Price breaks by quantity</span>
              <Button size="xs" variant="subtle" icon="plus" onClick={() => set('priceBreaks', [...form.priceBreaks, { minQty: '', unitPrice: '' }])}>Add break</Button>
            </div>
            {form.priceBreaks.length === 0 ? (
              <p className="text-xs text-gray-400">No quantity-based pricing recorded.</p>
            ) : (
              <div className="space-y-2">
                {form.priceBreaks.map((b, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <Input type="number" min="0" placeholder="Min quantity" value={b.minQty} onChange={(e) => setBreak(i, 'minQty', e.target.value)} />
                    <Input type="number" min="0" step="any" placeholder={`Unit price (${form.currency})`} value={b.unitPrice} onChange={(e) => setBreak(i, 'unitPrice', e.target.value)} />
                    <button type="button" onClick={() => set('priceBreaks', form.priceBreaks.filter((_, j) => j !== i))} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label="Remove price break">
                      <Icon name="trash" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Section>

        <Section title="Terms">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Lead time (days)"><Input type="number" min="0" value={form.leadTimeDays} onChange={(e) => set('leadTimeDays', e.target.value)} /></Field>
            <Field label="Payment terms"><Input value={form.paymentTerms} onChange={(e) => set('paymentTerms', e.target.value)} placeholder="e.g. 30/70" /></Field>
            <Field label="Incoterm"><Select placeholder="Not specified" options={INCOTERMS} value={form.incoterm} onChange={(e) => set('incoterm', e.target.value)} /></Field>
            <Field label="Port of loading"><Input value={form.portOfLoading} onChange={(e) => set('portOfLoading', e.target.value)} placeholder="e.g. Ningbo" /></Field>
            <Field label="Quotation date"><Input type="date" value={form.quotationDate} onChange={(e) => set('quotationDate', e.target.value)} /></Field>
            <Field label="Valid until"><Input type="date" value={form.validUntil} onChange={(e) => set('validUntil', e.target.value)} /></Field>
            <Field label="Packaging" className="sm:col-span-3"><Input value={form.packaging} onChange={(e) => set('packaging', e.target.value)} /></Field>
          </div>
        </Section>

        <Section title="Samples">
          <div className="grid items-end gap-4 sm:grid-cols-3">
            <Checkbox label="Sample available" checked={form.sampleAvailable} onChange={(v) => set('sampleAvailable', v)} />
            <Field label={`Sample cost (${form.currency})`}><Input type="number" min="0" step="any" value={form.sampleCost} onChange={(e) => set('sampleCost', e.target.value)} /></Field>
            <Field label="Sample lead time (days)"><Input type="number" min="0" value={form.sampleLeadTimeDays} onChange={(e) => set('sampleLeadTimeDays', e.target.value)} /></Field>
          </div>
        </Section>

        <Section title="Notes">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Shipping assumptions"><Textarea rows={2} value={form.shippingAssumptions} onChange={(e) => set('shippingAssumptions', e.target.value)} /></Field>
            <Field label="Exclusions"><Textarea rows={2} value={form.exclusions} onChange={(e) => set('exclusions', e.target.value)} /></Field>
            <Field label="Internal notes" className="sm:col-span-2"><Textarea rows={2} value={form.notes} onChange={(e) => set('notes', e.target.value)} /></Field>
          </div>
        </Section>

        <Section title="Status">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Status"><Select options={STATUS_OPTIONS} value={form.status} onChange={(e) => set('status', e.target.value)} /></Field>
            <Field label="Status reason"><Input value={form.statusReason} onChange={(e) => set('statusReason', e.target.value)} placeholder="e.g. Price too high" /></Field>
          </div>
        </Section>

        {commercialChanged && (
          <div className="rounded-lg border border-blue-200 bg-blue-50 p-4">
            <p className="mb-2 text-sm text-blue-800">
              The commercial terms changed. The previous terms will be saved as revision v{editing.revisionNumber || 1} and this offer becomes v{(editing.revisionNumber || 1) + 1}.
            </p>
            <Field label="Revision note">
              <Input value={revisionNote} onChange={(e) => setRevisionNote(e.target.value)} placeholder="e.g. Price negotiated down after sample approval" />
            </Field>
          </div>
        )}
      </form>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Detail modal                                                        */
/* ------------------------------------------------------------------ */
const Detail = ({ label, children }) => (
  <div>
    <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">{label}</dt>
    <dd className="mt-0.5 whitespace-pre-line text-sm text-gray-900">{children === '' || children === null || children === undefined ? <span className="text-gray-400">—</span> : children}</dd>
  </div>
)

const QuotationDetailModal = ({ quotation: q, onClose }) => {
  if (!q) return null
  // Each revision snapshot holds the terms that applied *before* that change.
  // Show it against the terms that came next (the next snapshot, or the current offer).
  const revisions = [...(q.revisions || [])].sort((a, b) => a.revisionNumber - b.revisionNumber)
  const current = {}
  COMMERCIAL_FIELDS.forEach((f) => (current[f] = q[f]))
  return (
    <Modal open size="lg" title={q.productName} subtitle={`${q.quotationNumber ? `Quote ${q.quotationNumber} · ` : ''}Revision v${q.revisionNumber || 1}`} onClose={onClose}
      footer={<Button variant="secondary" onClick={onClose}>Close</Button>}>
      <div className="space-y-6">
        <dl className="grid gap-4 sm:grid-cols-3">
          <Detail label="Status"><MapBadge map={QUOTATION_STATUS} value={q.status} />{q.statusReason ? <span className="ml-2 text-xs text-gray-500">{q.statusReason}</span> : null}</Detail>
          <Detail label="RFQ reference">{q.rfqReference}</Detail>
          <Detail label="Catalogue product">{q.product?.productName}</Detail>
          <Detail label="Unit price">{fmtMoney(q.unitPrice, q.currency)} / {q.unit || 'pcs'}</Detail>
          <Detail label="Normalised (USD)">{q.unitPriceUSD != null ? fmtMoney(q.unitPriceUSD, 'USD') : ''}</Detail>
          <Detail label="USD rate">{q.currency !== 'USD' ? `1 ${q.currency} = ${q.usdRate} USD` : ''}</Detail>
          <Detail label="MOQ">{q.moq != null ? `${fmtNumber(q.moq)} ${q.unit || 'pcs'}` : ''}</Detail>
          <Detail label="Lead time">{q.leadTimeDays != null ? `${q.leadTimeDays} days` : ''}</Detail>
          <Detail label="Payment terms">{q.paymentTerms}</Detail>
          <Detail label="Incoterm">{q.incoterm}</Detail>
          <Detail label="Port of loading">{q.portOfLoading}</Detail>
          <Detail label="Tooling cost">{q.toolingCost != null ? fmtMoney(q.toolingCost, q.currency) : ''}</Detail>
          <Detail label="Quotation date">{fmtDate(q.quotationDate)}</Detail>
          <Detail label="Valid until">{q.validUntil ? <ValidityCell date={q.validUntil} /> : ''}</Detail>
          <Detail label="Packaging">{q.packaging}</Detail>
          <Detail label="Sample">
            {q.sampleAvailable
              ? `Available${q.sampleCost != null ? ` · ${fmtMoney(q.sampleCost, q.currency)}` : ''}${q.sampleLeadTimeDays != null ? ` · ${q.sampleLeadTimeDays} days` : ''}`
              : 'Not available'}
          </Detail>
          <Detail label="Recorded by">{userName(q.createdBy)}</Detail>
        </dl>
        <dl className="grid gap-4 sm:grid-cols-2">
          <Detail label="Specifications">{q.specifications}</Detail>
          <Detail label="Shipping assumptions">{q.shippingAssumptions}</Detail>
          <Detail label="Exclusions">{q.exclusions}</Detail>
          <Detail label="Notes">{q.notes}</Detail>
        </dl>

        <div>
          <h4 className="mb-2 text-sm font-bold text-gray-800">Price breaks</h4>
          {q.priceBreaks?.length ? (
            <table className="w-full max-w-md overflow-hidden rounded-lg border border-gray-200 text-sm">
              <thead className="bg-gray-50"><tr><th className={TH}>Min quantity</th><th className={TH}>Unit price</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {q.priceBreaks.map((b, i) => (
                  <tr key={i}><td className={TD}>≥ {fmtNumber(b.minQty)}</td><td className={TD}>{fmtMoney(b.unitPrice, q.currency)}</td></tr>
                ))}
              </tbody>
            </table>
          ) : <p className="text-sm text-gray-400">No quantity-based pricing.</p>}
        </div>

        <div>
          <h4 className="mb-2 text-sm font-bold text-gray-800">Revision history</h4>
          {revisions.length === 0 ? (
            <p className="text-sm text-gray-400">No revisions – this is the original offer.</p>
          ) : (
            <ol className="space-y-3">
              {revisions.map((r, idx) => {
                const next = revisions[idx + 1]?.snapshot || current
                const changed = COMMERCIAL_FIELDS.filter((f) => JSON.stringify(r.snapshot?.[f] ?? null) !== JSON.stringify(next?.[f] ?? null))
                return (
                  <li key={idx} className="rounded-lg border border-gray-200 p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                      <span className="font-semibold text-gray-800">v{r.revisionNumber} → v{r.revisionNumber + 1}</span>
                      <span>{userName(r.changedBy)} · {fmtDateTime(r.changedAt)}</span>
                    </div>
                    {r.note && <p className="mt-1 text-sm italic text-gray-600">“{r.note}”</p>}
                    <ul className="mt-2 space-y-1 text-sm">
                      {changed.length === 0 && <li className="text-gray-400">No commercial differences recorded.</li>}
                      {changed.map((f) => (
                        <li key={f} className="flex flex-wrap gap-2">
                          <span className="w-32 text-gray-500">{FIELD_LABELS[f]}</span>
                          <span className="text-red-600 line-through">{fmtSnapshotValue(f, r.snapshot?.[f], r.snapshot?.currency || q.currency)}</span>
                          <span className="text-gray-400">→</span>
                          <span className="font-semibold text-emerald-700">{fmtSnapshotValue(f, next?.[f], next?.currency || q.currency)}</span>
                        </li>
                      ))}
                    </ul>
                  </li>
                )
              })}
            </ol>
          )}
        </div>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Tab                                                                 */
/* ------------------------------------------------------------------ */
const QuotationsTab = ({ supplier, perms, readOnly, onChanged }) => {
  const navigate = useNavigate()
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [selected, setSelected] = useState([])
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [viewing, setViewing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)

  const canEdit = perms.edit && !readOnly
  const canDelete = perms.remove && !readOnly

  const [reloadKey, setReloadKey] = useState(0)
  // Re-runs the fetch effect below (e.g. after a change)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    listRecords(supplier._id, 'quotations')
      .then((res) => {
        if (!alive) return
        setItems(res.data || [])
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplier._id, reloadKey])

  const toggle = (id) => setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= 8 ? sel : [...sel, id]))

  const saved = () => {
    setFormOpen(false)
    setEditing(null)
    load()
    onChanged?.()
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteRecord(supplier._id, 'quotations', deleting._id)
      toast('Quotation deleted')
      setDeleting(null)
      setSelected((sel) => sel.filter((x) => x !== deleting._id))
      load()
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const summary = useMemo(() => {
    const active = items.filter((q) => ['received', 'under_review', 'shortlisted'].includes(q.status))
    return { total: items.length, active: active.length, accepted: items.filter((q) => q.status === 'accepted').length }
  }, [items])

  return (
    <Card
      title="Quotations"
      subtitle={`${summary.total} total · ${summary.active} open · ${summary.accepted} accepted`}
      noBody
      actions={
        <>
          {selected.length >= 2 && (
            <Button size="sm" variant="secondary" icon="compare" onClick={() => navigate(`/suppliers/quotations?compare=${selected.join(',')}`)}>
              Compare selected ({selected.length})
            </Button>
          )}
          {canEdit && <Button size="sm" icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>Add quotation</Button>}
        </>
      }
    >
      <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>
      {loading ? (
        <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon="quote" title="No quotations yet" message="Record offers from this supplier to track price history and compare them with other suppliers."
          action={canEdit && <Button icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>Add quotation</Button>} />
      ) : (
        <>
          {selected.length === 1 && <p className="px-6 pb-2 text-xs text-gray-500">Select at least one more quotation to compare.</p>}
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className="w-10 px-4 py-3" />
                  <th className={TH}>Product</th>
                  <th className={TH}>Unit price</th>
                  <th className={TH}>MOQ</th>
                  <th className={TH}>Lead time</th>
                  <th className={TH}>Payment</th>
                  <th className={TH}>Incoterm</th>
                  <th className={TH}>Validity</th>
                  <th className={TH}>Status</th>
                  <th className={TH}>Rev.</th>
                  <th className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((q) => (
                  <tr key={q._id} className="hover:bg-gray-50">
                    <td className="px-4 py-3">
                      <input type="checkbox" checked={selected.includes(q._id)} onChange={() => toggle(q._id)} className="h-4 w-4 rounded border-gray-300 text-[#F41703] focus:ring-[#F41703]" aria-label="Select for comparison" />
                    </td>
                    <td className={TD}>
                      <button onClick={() => setViewing(q)} className="text-left font-semibold text-gray-900 hover:text-[#F41703]">{q.productName}</button>
                      <div className="text-xs text-gray-500">
                        {q.rfqReference && <span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5 font-medium">{q.rfqReference}</span>}
                        {q.quotationNumber && <span>Ref {q.quotationNumber}</span>}
                      </div>
                    </td>
                    <td className={cx(TD, 'whitespace-nowrap')}>
                      <div className="font-semibold">{fmtMoney(q.unitPrice, q.currency)}</div>
                      {q.currency !== 'USD' && q.unitPriceUSD != null && <div className="text-xs text-gray-500">≈ {fmtMoney(q.unitPriceUSD, 'USD')}</div>}
                    </td>
                    <td className={cx(TD, 'whitespace-nowrap')}>{q.moq != null ? `${fmtNumber(q.moq)} ${q.unit || 'pcs'}` : '—'}</td>
                    <td className={cx(TD, 'whitespace-nowrap')}>{q.leadTimeDays != null ? `${q.leadTimeDays} days` : '—'}</td>
                    <td className={TD}>{q.paymentTerms || '—'}</td>
                    <td className={TD}>{q.incoterm || '—'}</td>
                    <td className={cx(TD, 'whitespace-nowrap')}><ValidityCell date={q.validUntil} /></td>
                    <td className={TD}><MapBadge map={QUOTATION_STATUS} value={q.status} /></td>
                    <td className={TD}><Badge>v{q.revisionNumber || 1}</Badge></td>
                    <td className="whitespace-nowrap px-4 py-3 text-right text-sm">
                      <button onClick={() => setViewing(q)} className="mr-3 font-medium text-blue-600 hover:text-blue-900">View</button>
                      {canEdit && <button onClick={() => { setEditing(q); setFormOpen(true) }} className="mr-3 font-medium text-gray-700 hover:text-gray-900">Edit</button>}
                      {canDelete && <button onClick={() => setDeleting(q)} className="font-medium text-red-600 hover:text-red-800">Delete</button>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {formOpen && <QuotationFormModal supplierId={supplier._id} editing={editing} onClose={() => { setFormOpen(false); setEditing(null) }} onSaved={saved} />}
      {viewing && <QuotationDetailModal quotation={viewing} onClose={() => setViewing(null)} />}
      <ConfirmModal
        open={!!deleting}
        title="Delete quotation?"
        message={deleting && <>This permanently removes the quotation for <b>{deleting.productName}</b> and its revision history.</>}
        confirmLabel="Delete"
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
      />
    </Card>
  )
}

export default QuotationsTab
