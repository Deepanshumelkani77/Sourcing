import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import {
  listSampleRequests,
  getSampleRequest,
  updateSampleRequest,
  convertSampleRequestToLead,
  deleteSampleRequest,
  getAssignableEmployees
} from '../../services/sampleRequestApi'
import { WEBSITE_URL } from '../../utils/supplierConstants'

/* ------------------------------------------------------------------ */
/* Constants                                                           */
/* ------------------------------------------------------------------ */

const STATUS = {
  new: { label: 'New', cls: 'bg-blue-50 text-blue-700 ring-blue-600/20', dot: 'bg-blue-500' },
  in_review: { label: 'In review', cls: 'bg-amber-50 text-amber-700 ring-amber-600/20', dot: 'bg-amber-500' },
  approved: { label: 'Approved', cls: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20', dot: 'bg-indigo-500' },
  dispatched: { label: 'Dispatched', cls: 'bg-purple-50 text-purple-700 ring-purple-600/20', dot: 'bg-purple-500' },
  delivered: { label: 'Delivered', cls: 'bg-teal-50 text-teal-700 ring-teal-600/20', dot: 'bg-teal-500' },
  completed: { label: 'Completed', cls: 'bg-green-50 text-green-700 ring-green-600/20', dot: 'bg-green-500' },
  rejected: { label: 'Rejected', cls: 'bg-red-50 text-red-700 ring-red-600/20', dot: 'bg-red-500' },
  cancelled: { label: 'Cancelled', cls: 'bg-gray-100 text-gray-600 ring-gray-500/20', dot: 'bg-gray-400' }
}
const STATUS_KEYS = Object.keys(STATUS)

// The usual next step for each status, offered as a one-click action
const NEXT_STEP = {
  new: { to: 'in_review', label: 'Start review' },
  in_review: { to: 'approved', label: 'Approve sample' },
  approved: { to: 'dispatched', label: 'Mark dispatched' },
  dispatched: { to: 'delivered', label: 'Mark delivered' },
  delivered: { to: 'completed', label: 'Mark completed' }
}

const PRIORITY = {
  low: { label: 'Low', cls: 'text-gray-500' },
  normal: { label: 'Normal', cls: 'text-gray-700' },
  high: { label: 'High', cls: 'text-orange-600 font-semibold' },
  urgent: { label: 'Urgent', cls: 'text-red-600 font-semibold' }
}

const PURPOSE = {
  quality_evaluation: 'Quality evaluation',
  client_approval: 'Client approval',
  testing_certification: 'Testing / certification',
  market_research: 'Market research',
  other: 'Other'
}

const TIMELINE = {
  immediate: 'Immediately',
  '1_3_months': '1–3 months',
  '3_6_months': '3–6 months',
  exploring: 'Exploring'
}

const PAYMENT = {
  not_required: 'Free sample',
  pending: 'Payment pending',
  paid: 'Paid',
  waived: 'Waived'
}

const PAGE_SIZE = 20

/* ------------------------------------------------------------------ */
/* Helpers                                                             */
/* ------------------------------------------------------------------ */

const fmtDate = (d, withTime = false) =>
  d
    ? new Date(d).toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        ...(withTime ? { hour: '2-digit', minute: '2-digit' } : {})
      })
    : '—'

const fmtINR = (n) =>
  new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR', maximumFractionDigits: 0 }).format(n || 0)

const personName = (p) => (p ? [p.firstName, p.lastName].filter(Boolean).join(' ') || p.email : '')

const initials = (r) => `${r.firstName?.[0] || ''}${r.lastName?.[0] || ''}`.toUpperCase() || '?'

const addressLines = (a = {}) =>
  [a.line1, a.line2, [a.city, a.state].filter(Boolean).join(', '), [a.postalCode, a.country].filter(Boolean).join(' ')].filter(Boolean)

const csvCell = (v) => {
  const s = String(v ?? '')
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

const StatusBadge = ({ status }) => {
  const s = STATUS[status] || STATUS.new
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${s.cls}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${s.dot}`} />
      {s.label}
    </span>
  )
}

const Icon = ({ d, className = 'h-5 w-5' }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d={d} />
  </svg>
)

const ICON = {
  box: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  inbox: 'M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4',
  truck: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  check: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  download: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4',
  refresh: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  close: 'M6 18L18 6M6 6l12 12',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  map: 'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z',
  external: 'M10 6H6a2 2 0 00-2 2v10a2 2 0 002 2h10a2 2 0 002-2v-4M14 4h6m0 0v6m0-6L10 14',
  trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  funnel: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z'
}

const inputCls =
  'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm focus:border-[#F41703] focus:outline-none focus:ring-2 focus:ring-[#F41703]/20 disabled:bg-gray-50 disabled:text-gray-500'

/* ------------------------------------------------------------------ */
/* Detail drawer                                                       */
/* ------------------------------------------------------------------ */

const Section = ({ title, children, action }) => (
  <section className="rounded-xl border border-gray-200 bg-white">
    <div className="flex items-center justify-between border-b border-gray-100 px-4 py-2.5">
      <h4 className="text-xs font-semibold uppercase tracking-wider text-gray-500">{title}</h4>
      {action}
    </div>
    <div className="p-4">{children}</div>
  </section>
)

const Row = ({ label, children }) => (
  <div className="flex gap-3 py-1.5 text-sm">
    <dt className="w-36 flex-shrink-0 text-gray-500">{label}</dt>
    <dd className="min-w-0 flex-1 break-words text-gray-900">{children || '—'}</dd>
  </div>
)

const toForm = (r) => ({
  status: r.status,
  priority: r.priority || 'normal',
  assignedTo: r.assignedTo?._id || '',
  adminNotes: r.adminNotes || '',
  rejectionReason: r.rejectionReason || '',
  amount: r.sampleCost?.amount ?? 0,
  paymentStatus: r.sampleCost?.paymentStatus || 'not_required',
  courier: r.shipment?.courier || '',
  trackingNumber: r.shipment?.trackingNumber || '',
  trackingUrl: r.shipment?.trackingUrl || '',
  note: ''
})

const SampleRequestDrawer = ({ id, employees, canEdit, canDelete, canCreateLead, onClose, onChanged, onDeleted }) => {
  const [request, setRequest] = useState(null)
  const [form, setForm] = useState(null)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [flash, setFlash] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    const res = await getSampleRequest(id)
    if (res.success) {
      setRequest(res.request)
      setForm(toForm(res.request))
      setError('')
    } else {
      setError(res.message || 'Could not load this request')
    }
    setLoading(false)
  }, [id])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }))

  const applyResult = (res, message) => {
    if (res.success) {
      setRequest(res.request)
      setForm(toForm(res.request))
      setError('')
      setFlash(message)
      setTimeout(() => setFlash(''), 2500)
      onChanged?.()
    } else {
      setError(res.message || 'Something went wrong')
    }
  }

  const save = async (overrides = {}) => {
    const f = { ...form, ...overrides }
    setSaving(true)
    const res = await updateSampleRequest(id, {
      status: f.status,
      priority: f.priority,
      assignedTo: f.assignedTo || null,
      adminNotes: f.adminNotes,
      rejectionReason: f.rejectionReason,
      sampleCost: { amount: Number(f.amount) || 0, paymentStatus: f.paymentStatus },
      shipment: { courier: f.courier, trackingNumber: f.trackingNumber, trackingUrl: f.trackingUrl },
      note: f.note
    })
    setSaving(false)
    applyResult(res, 'Changes saved')
  }

  const convert = async () => {
    if (!window.confirm('Create a CRM lead from this sample request?')) return
    setSaving(true)
    const res = await convertSampleRequestToLead(id)
    setSaving(false)
    if (res.success) {
      setFlash(res.message)
      setTimeout(() => setFlash(''), 2500)
      load()
      onChanged?.()
    } else {
      setError(res.message || 'Could not create lead')
    }
  }

  const remove = async () => {
    if (!window.confirm(`Delete sample request ${request.requestNumber}? This cannot be undone.`)) return
    setSaving(true)
    const res = await deleteSampleRequest(id)
    setSaving(false)
    if (res.success) onDeleted?.()
    else setError(res.message || 'Could not delete')
  }

  const next = request && NEXT_STEP[request.status]
  const dirty = request && form && JSON.stringify(toForm(request)) !== JSON.stringify(form)
  const closed = request && ['completed', 'rejected', 'cancelled'].includes(request.status)

  return (
    <div className="fixed inset-0 z-50 flex justify-end" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-gray-900/40 backdrop-blur-[1px]" onClick={onClose} />
      <aside className="relative flex h-full w-full max-w-2xl flex-col bg-gray-50 shadow-2xl">
        {/* Header */}
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 bg-white px-6 py-4">
          {request ? (
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-mono text-lg font-bold text-gray-900">{request.requestNumber}</h3>
                <StatusBadge status={request.status} />
                {request.priority !== 'normal' && (
                  <span className={`text-xs uppercase tracking-wide ${PRIORITY[request.priority]?.cls}`}>
                    {PRIORITY[request.priority]?.label} priority
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-sm text-gray-500">Received {fmtDate(request.createdAt, true)}</p>
            </div>
          ) : (
            <h3 className="text-lg font-bold text-gray-900">Sample request</h3>
          )}
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Close">
            <Icon d={ICON.close} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 space-y-4 overflow-y-auto p-6">
          {loading && !request ? (
            <div className="flex justify-center py-20">
              <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-[#F41703]" />
            </div>
          ) : !request ? (
            <p className="rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>
          ) : (
            <>
              {flash && <p className="rounded-lg bg-green-50 px-4 py-2.5 text-sm font-medium text-green-700">{flash}</p>}
              {error && <p className="rounded-lg bg-red-50 px-4 py-2.5 text-sm text-red-700">{error}</p>}

              {/* Quick actions */}
              {canEdit && (next || !closed || canCreateLead) && (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-gray-200 bg-white p-3">
                  {next && (
                    <button
                      disabled={saving}
                      onClick={() => {
                        if (next.to === 'dispatched' && !form.courier) {
                          setError('Add the courier name in Shipment below before marking as dispatched.')
                          return
                        }
                        save({ status: next.to })
                      }}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#F41703] px-3.5 py-2 text-sm font-semibold text-white hover:bg-[#d10f02] disabled:opacity-60"
                    >
                      <Icon d={ICON.check} className="h-4 w-4" /> {next.label}
                    </button>
                  )}
                  {canCreateLead && !request.lead && (
                    <button
                      disabled={saving}
                      onClick={convert}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3.5 py-2 text-sm font-semibold text-gray-700 hover:bg-gray-50 disabled:opacity-60"
                    >
                      <Icon d={ICON.funnel} className="h-4 w-4" /> Convert to lead
                    </button>
                  )}
                  {request.lead && (
                    <Link
                      to="/crm/leads"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-green-50 px-3 py-2 text-sm font-medium text-green-700 hover:bg-green-100"
                    >
                      Lead {request.lead.leadNumber} · {request.lead.status}
                    </Link>
                  )}
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Section title="Customer">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-900 text-sm font-semibold text-white">
                      {initials(request)}
                    </div>
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-gray-900">{request.firstName} {request.lastName}</p>
                      <p className="truncate text-xs text-gray-500">
                        {[request.designation, request.companyName].filter(Boolean).join(' · ') || 'Individual'}
                      </p>
                    </div>
                  </div>
                  <dl className="mt-3 space-y-1 text-sm">
                    <a href={`mailto:${request.email}`} className="block truncate text-[#F41703] hover:underline">{request.email}</a>
                    <a href={`tel:${request.phone}`} className="block text-gray-700 hover:underline">{request.phone}</a>
                    {request.gstNumber && <p className="text-gray-600">GSTIN: <span className="font-mono">{request.gstNumber}</span></p>}
                  </dl>
                </Section>

                <Section title="Deliver to">
                  <div className="flex gap-2 text-sm text-gray-700">
                    <Icon d={ICON.map} className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                    <address className="not-italic leading-relaxed">
                      {addressLines(request.shippingAddress).map((l) => (
                        <div key={l}>{l}</div>
                      ))}
                    </address>
                  </div>
                </Section>
              </div>

              <Section title="Sample requirement">
                <div className="mb-3 flex items-center gap-3">
                  {(request.productImage || request.productId?.images?.[0]) ? (
                    <img src={request.productImage || request.productId.images[0]} alt="" className="h-14 w-14 rounded-lg object-cover ring-1 ring-gray-200" />
                  ) : (
                    <div className="flex h-14 w-14 items-center justify-center rounded-lg bg-gray-100 text-gray-400">
                      <Icon d={ICON.box} />
                    </div>
                  )}
                  <div className="min-w-0">
                    <p className="font-semibold text-gray-900">{request.productName}</p>
                    {request.productSlug && (
                      <a
                        href={`${WEBSITE_URL}/product/${request.productSlug}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-[#F41703]"
                      >
                        View on website <Icon d={ICON.external} className="h-3 w-3" />
                      </a>
                    )}
                  </div>
                </div>
                <dl className="divide-y divide-gray-100">
                  <Row label="Sample quantity"><span className="font-semibold">{request.sampleQuantity}</span></Row>
                  <Row label="Purpose">{PURPOSE[request.purpose]}</Row>
                  <Row label="Specifications">{request.specifications}</Row>
                  <Row label="Bulk order qty">{request.expectedOrderQuantity}</Row>
                  <Row label="Order timeline">{TIMELINE[request.orderTimeline]}</Row>
                  <Row label="Customer note">{request.message && <span className="whitespace-pre-line">{request.message}</span>}</Row>
                  <Row label="Charges accepted">{request.chargesAccepted ? 'Yes' : 'No'}</Row>
                </dl>
              </Section>

              {/* Workflow */}
              <Section title="Handling">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                  <label className="block text-xs font-medium text-gray-600">
                    Status
                    <select value={form.status} onChange={set('status')} disabled={!canEdit} className={`${inputCls} mt-1`}>
                      {STATUS_KEYS.map((s) => (
                        <option key={s} value={s}>{STATUS[s].label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-gray-600">
                    Priority
                    <select value={form.priority} onChange={set('priority')} disabled={!canEdit} className={`${inputCls} mt-1`}>
                      {Object.entries(PRIORITY).map(([k, v]) => (
                        <option key={k} value={k}>{v.label}</option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-gray-600">
                    Assigned to
                    <select value={form.assignedTo} onChange={set('assignedTo')} disabled={!canEdit} className={`${inputCls} mt-1`}>
                      <option value="">Unassigned</option>
                      {employees.map((e) => (
                        <option key={e._id} value={e._id}>{personName(e)}</option>
                      ))}
                    </select>
                  </label>
                </div>
                {(form.status === 'rejected' || request.rejectionReason) && (
                  <label className="mt-3 block text-xs font-medium text-gray-600">
                    Rejection reason {form.status === 'rejected' && <span className="text-red-500">*</span>}
                    <input value={form.rejectionReason} onChange={set('rejectionReason')} disabled={!canEdit} maxLength={1000} className={`${inputCls} mt-1`} placeholder="Shared internally; tell the customer when you contact them" />
                  </label>
                )}
              </Section>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <Section title="Sample cost">
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-gray-600">
                      Amount (INR)
                      <input type="number" min="0" value={form.amount} onChange={set('amount')} disabled={!canEdit} className={`${inputCls} mt-1`} />
                    </label>
                    <label className="block text-xs font-medium text-gray-600">
                      Payment
                      <select value={form.paymentStatus} onChange={set('paymentStatus')} disabled={!canEdit} className={`${inputCls} mt-1`}>
                        {Object.entries(PAYMENT).map(([k, v]) => (
                          <option key={k} value={k}>{v}</option>
                        ))}
                      </select>
                    </label>
                  </div>
                </Section>

                <Section title="Shipment">
                  <div className="space-y-3">
                    <label className="block text-xs font-medium text-gray-600">
                      Courier
                      <input value={form.courier} onChange={set('courier')} disabled={!canEdit} maxLength={80} className={`${inputCls} mt-1`} placeholder="e.g. Blue Dart, DHL" />
                    </label>
                    <label className="block text-xs font-medium text-gray-600">
                      Tracking number
                      <input value={form.trackingNumber} onChange={set('trackingNumber')} disabled={!canEdit} maxLength={80} className={`${inputCls} mt-1 font-mono`} />
                    </label>
                    <label className="block text-xs font-medium text-gray-600">
                      Tracking link
                      <input value={form.trackingUrl} onChange={set('trackingUrl')} disabled={!canEdit} maxLength={300} className={`${inputCls} mt-1`} placeholder="https://" />
                    </label>
                    {(request.shipment?.dispatchedAt || request.shipment?.deliveredAt) && (
                      <p className="text-xs text-gray-500">
                        {request.shipment.dispatchedAt && <>Dispatched {fmtDate(request.shipment.dispatchedAt)}</>}
                        {request.shipment.deliveredAt && <> · Delivered {fmtDate(request.shipment.deliveredAt)}</>}
                      </p>
                    )}
                  </div>
                </Section>
              </div>

              <Section title="Internal notes">
                <textarea rows={3} value={form.adminNotes} onChange={set('adminNotes')} disabled={!canEdit} maxLength={4000} className={`${inputCls} resize-y`} placeholder="Supplier contacted, sample stock, cost breakdown…" />
              </Section>

              <Section title="Activity">
                {canEdit && (
                  <div className="mb-4 flex gap-2">
                    <input value={form.note} onChange={set('note')} maxLength={1000} className={inputCls} placeholder="Add an update to the timeline (saved with your changes)" />
                  </div>
                )}
                <ol className="relative space-y-4 border-l border-gray-200 pl-5">
                  {[...(request.statusHistory || [])].reverse().map((h, i) => (
                    <li key={i} className="relative">
                      <span className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${STATUS[h.status]?.dot || 'bg-gray-400'}`} />
                      <div className="flex flex-wrap items-center gap-x-2 text-sm">
                        <span className="font-medium text-gray-900">{STATUS[h.status]?.label || h.status}</span>
                        <span className="text-xs text-gray-500">{fmtDate(h.at, true)} · {h.byName || 'System'}</span>
                      </div>
                      {h.note && <p className="mt-0.5 text-sm text-gray-600">{h.note}</p>}
                    </li>
                  ))}
                </ol>
              </Section>
            </>
          )}
        </div>

        {/* Footer */}
        {request && (canEdit || canDelete) && (
          <div className="flex items-center justify-between gap-3 border-t border-gray-200 bg-white px-6 py-3">
            {canDelete ? (
              <button onClick={remove} disabled={saving} className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 disabled:opacity-60">
                <Icon d={ICON.trash} className="h-4 w-4" /> Delete
              </button>
            ) : <span />}
            {canEdit && (
              <div className="flex gap-2">
                <button
                  onClick={() => setForm(toForm(request))}
                  disabled={!dirty || saving}
                  className="rounded-lg border border-gray-300 px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 disabled:opacity-40"
                >
                  Discard
                </button>
                <button
                  onClick={() => save()}
                  disabled={!dirty || saving}
                  className="rounded-lg bg-gray-900 px-5 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-40"
                >
                  {saving ? 'Saving…' : 'Save changes'}
                </button>
              </div>
            )}
          </div>
        )}
      </aside>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

const StatCard = ({ label, value, icon, tone, hint }) => (
  <div className="rounded-xl border border-gray-200 bg-white p-4">
    <div className="flex items-center justify-between">
      <p className="text-sm font-medium text-gray-500">{label}</p>
      <span className={`flex h-9 w-9 items-center justify-center rounded-lg ${tone}`}>
        <Icon d={icon} className="h-5 w-5" />
      </span>
    </div>
    <p className="mt-2 text-2xl font-bold tabular-nums text-gray-900">{value ?? '—'}</p>
    {hint && <p className="mt-0.5 text-xs text-gray-500">{hint}</p>}
  </div>
)

const EMPTY_FILTERS = { search: '', priority: '', purpose: '', assignedTo: '', from: '', to: '' }

const SampleRequests = () => {
  const { user } = useAuth()
  const canEdit = can(user, 'sample_requests', 'edit')
  const canDelete = can(user, 'sample_requests', 'delete')
  const canCreateLead = canEdit && can(user, 'leads', 'create')

  const [tab, setTab] = useState('')
  const [filters, setFilters] = useState(EMPTY_FILTERS)
  const [searchInput, setSearchInput] = useState('')
  const [page, setPage] = useState(1)
  const [rows, setRows] = useState([])
  const [stats, setStats] = useState(null)
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [employees, setEmployees] = useState([])
  const [openId, setOpenId] = useState(null)

  // Debounce the search box
  useEffect(() => {
    const t = setTimeout(() => {
      setFilters((f) => (f.search === searchInput.trim() ? f : { ...f, search: searchInput.trim() }))
      setPage(1)
    }, 350)
    return () => clearTimeout(t)
  }, [searchInput])

  const load = useCallback(async () => {
    setLoading(true)
    const res = await listSampleRequests({ ...filters, status: tab, page, limit: PAGE_SIZE })
    if (res.success) {
      setRows(res.requests)
      setStats(res.stats)
      setPagination(res.pagination)
      setError('')
    } else {
      setError(res.message || 'Could not load sample requests')
    }
    setLoading(false)
  }, [filters, tab, page])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    getAssignableEmployees().then((res) => res.success && setEmployees(res.data || []))
  }, [])

  const setFilter = (k) => (e) => {
    setFilters((f) => ({ ...f, [k]: e.target.value }))
    setPage(1)
  }

  const hasFilters = useMemo(() => Object.values(filters).some(Boolean) || searchInput, [filters, searchInput])

  const tabs = useMemo(
    () => [
      { key: '', label: 'All', count: stats?.total },
      { key: 'open', label: 'Open', count: stats?.open },
      ...STATUS_KEYS.map((s) => ({ key: s, label: STATUS[s].label, count: stats?.byStatus?.[s] }))
    ],
    [stats]
  )

  const exportCsv = () => {
    const header = ['Request #', 'Date', 'Status', 'Priority', 'Customer', 'Company', 'Email', 'Phone', 'Product', 'Sample qty', 'Purpose', 'Bulk qty', 'Timeline', 'City', 'Country', 'Assigned to', 'Courier', 'Tracking']
    const lines = rows.map((r) =>
      [
        r.requestNumber,
        fmtDate(r.createdAt),
        STATUS[r.status]?.label,
        PRIORITY[r.priority]?.label,
        `${r.firstName} ${r.lastName}`,
        r.companyName,
        r.email,
        r.phone,
        r.productName,
        r.sampleQuantity,
        PURPOSE[r.purpose],
        r.expectedOrderQuantity,
        TIMELINE[r.orderTimeline],
        r.shippingAddress?.city,
        r.shippingAddress?.country,
        personName(r.assignedTo),
        r.shipment?.courier,
        r.shipment?.trackingNumber
      ].map(csvCell).join(',')
    )
    const blob = new Blob([[header.join(','), ...lines].join('\n')], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `sample-requests-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(a.href)
  }

  const delivered = (stats?.byStatus?.delivered || 0) + (stats?.byStatus?.completed || 0)

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <nav className="mb-1 text-xs text-gray-500">
            <Link to="/crm" className="hover:text-gray-700">CRM</Link>
            <span className="mx-1.5">/</span>
            <Link to="/crm/leads" className="hover:text-gray-700">Leads</Link>
            <span className="mx-1.5">/</span>
            <span className="text-gray-700">Sample Requests</span>
          </nav>
          <h1 className="text-2xl font-bold text-gray-900">Sample Requests</h1>
          <p className="mt-1 text-sm text-gray-500">Product samples requested by customers from the website.</p>
        </div>
        <div className="flex gap-2">
          <button onClick={load} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
            <Icon d={ICON.refresh} className="h-4 w-4" /> Refresh
          </button>
          <button onClick={exportCsv} disabled={!rows.length} className="inline-flex items-center gap-1.5 rounded-lg bg-gray-900 px-3 py-2 text-sm font-medium text-white hover:bg-gray-800 disabled:opacity-40">
            <Icon d={ICON.download} className="h-4 w-4" /> Export CSV
          </button>
        </div>
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Total requests" value={stats?.total} icon={ICON.inbox} tone="bg-gray-100 text-gray-700" />
        <StatCard label="Open" value={stats?.open} icon={ICON.box} tone="bg-amber-50 text-amber-600" hint={stats ? `${stats.byStatus.new} new, awaiting review` : ''} />
        <StatCard label="In transit" value={stats?.byStatus?.dispatched} icon={ICON.truck} tone="bg-purple-50 text-purple-600" />
        <StatCard label="This month" value={stats?.thisMonth} icon={ICON.calendar} tone="bg-blue-50 text-blue-600" hint={stats ? `${delivered} delivered overall` : ''} />
      </div>

      <div className="rounded-xl border border-gray-200 bg-white">
        {/* Status tabs */}
        <div className="flex gap-1 overflow-x-auto border-b border-gray-200 px-3">
          {tabs.map((t) => (
            <button
              key={t.key || 'all'}
              onClick={() => {
                setTab(t.key)
                setPage(1)
              }}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition-colors ${
                tab === t.key ? 'border-[#F41703] text-[#F41703]' : 'border-transparent text-gray-500 hover:text-gray-800'
              }`}
            >
              {t.label}
              {t.count != null && (
                <span className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${tab === t.key ? 'bg-red-50 text-[#F41703]' : 'bg-gray-100 text-gray-600'}`}>
                  {t.count}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Filters */}
        <div className="grid grid-cols-1 gap-3 border-b border-gray-100 p-4 md:grid-cols-6">
          <div className="relative md:col-span-2">
            <Icon d={ICON.search} className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search request #, customer, company, product, city"
              className={`${inputCls} pl-9`}
            />
          </div>
          <select value={filters.priority} onChange={setFilter('priority')} className={inputCls}>
            <option value="">All priorities</option>
            {Object.entries(PRIORITY).map(([k, v]) => (
              <option key={k} value={k}>{v.label}</option>
            ))}
          </select>
          <select value={filters.assignedTo} onChange={setFilter('assignedTo')} className={inputCls}>
            <option value="">Anyone</option>
            <option value="unassigned">Unassigned</option>
            {employees.map((e) => (
              <option key={e._id} value={e._id}>{personName(e)}</option>
            ))}
          </select>
          <input type="date" value={filters.from} onChange={setFilter('from')} className={inputCls} aria-label="From date" />
          <div className="flex gap-2">
            <input type="date" value={filters.to} onChange={setFilter('to')} className={inputCls} aria-label="To date" />
            {hasFilters && (
              <button
                onClick={() => {
                  setFilters(EMPTY_FILTERS)
                  setSearchInput('')
                  setPage(1)
                }}
                className="whitespace-nowrap rounded-lg px-2 text-sm font-medium text-gray-500 hover:text-gray-800"
              >
                Clear
              </button>
            )}
          </div>
        </div>

        {/* Table */}
        {error ? (
          <p className="m-4 rounded-lg bg-red-50 p-4 text-sm text-red-700">{error}</p>
        ) : loading && !rows.length ? (
          <div className="flex justify-center py-20">
            <div className="h-8 w-8 animate-spin rounded-full border-2 border-gray-200 border-t-[#F41703]" />
          </div>
        ) : !rows.length ? (
          <div className="py-20 text-center">
            <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
              <Icon d={ICON.box} />
            </div>
            <p className="font-medium text-gray-900">No sample requests{hasFilters || tab ? ' match these filters' : ' yet'}</p>
            <p className="mt-1 text-sm text-gray-500">Requests appear here when customers click “Request a Sample” on a product page.</p>
          </div>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="min-w-full divide-y divide-gray-200 text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3">Request</th>
                  <th className="px-4 py-3">Customer</th>
                  <th className="px-4 py-3">Product</th>
                  <th className="px-4 py-3 text-right">Qty</th>
                  <th className="px-4 py-3">Ship to</th>
                  <th className="px-4 py-3">Assigned</th>
                  <th className="px-4 py-3">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((r) => (
                  <tr key={r._id} onClick={() => setOpenId(r._id)} className="cursor-pointer hover:bg-gray-50">
                    <td className="whitespace-nowrap px-4 py-3">
                      <p className="font-mono font-semibold text-gray-900">{r.requestNumber}</p>
                      <p className="text-xs text-gray-500">
                        {fmtDate(r.createdAt)}
                        {r.priority !== 'normal' && <span className={`ml-1.5 ${PRIORITY[r.priority]?.cls}`}>· {PRIORITY[r.priority]?.label}</span>}
                      </p>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-xs font-semibold text-gray-700">{initials(r)}</div>
                        <div className="min-w-0">
                          <p className="truncate font-medium text-gray-900">{r.firstName} {r.lastName}</p>
                          <p className="max-w-[200px] truncate text-xs text-gray-500">{r.companyName || r.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-2.5">
                        {r.productImage ? (
                          <img src={r.productImage} alt="" className="h-9 w-9 flex-shrink-0 rounded-md object-cover ring-1 ring-gray-200" />
                        ) : (
                          <div className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-md bg-gray-100 text-gray-400"><Icon d={ICON.box} className="h-4 w-4" /></div>
                        )}
                        <div className="min-w-0">
                          <p className="max-w-[220px] truncate font-medium text-gray-900">{r.productName}</p>
                          <p className="text-xs text-gray-500">{PURPOSE[r.purpose]}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold tabular-nums text-gray-900">{r.sampleQuantity}</td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                      {[r.shippingAddress?.city, r.shippingAddress?.country].filter(Boolean).join(', ')}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-gray-600">
                      {r.assignedTo ? personName(r.assignedTo) : <span className="text-gray-400">Unassigned</span>}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3">
                      <StatusBadge status={r.status} />
                      {r.lead && <span className="ml-1.5 rounded bg-green-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-green-700">Lead</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Pagination */}
        {pagination.total > 0 && (
          <div className="flex items-center justify-between border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
            <p>
              Showing <span className="font-medium">{(pagination.page - 1) * PAGE_SIZE + 1}</span>–
              <span className="font-medium">{Math.min(pagination.page * PAGE_SIZE, pagination.total)}</span> of{' '}
              <span className="font-medium">{pagination.total}</span>
            </p>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium hover:bg-gray-50 disabled:opacity-40">
                Previous
              </button>
              <button disabled={page >= pagination.pages} onClick={() => setPage((p) => p + 1)} className="rounded-lg border border-gray-300 px-3 py-1.5 font-medium hover:bg-gray-50 disabled:opacity-40">
                Next
              </button>
            </div>
          </div>
        )}
      </div>

      {openId && (
        <SampleRequestDrawer
          id={openId}
          employees={employees}
          canEdit={canEdit}
          canDelete={canDelete}
          canCreateLead={canCreateLead}
          onClose={() => setOpenId(null)}
          onChanged={load}
          onDeleted={() => {
            setOpenId(null)
            load()
          }}
        />
      )}
    </div>
  )
}

export default SampleRequests
