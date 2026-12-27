import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../config/axios'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'
import {
  CONTROL, LABEL, Icon, Modal, Drawer, ConfirmDialog, Button, EmptyState, TableSkeleton, ErrorBanner, useNotice, useDebounced
} from '../components/ops/OpsUI'
import {
  PageTitle, StatCard, Avatar, QuickContact, Section, Field, LinkedLead, TONES, useEmployees, personName, idOf, timeAgo, fmtDateTime, downloadCsv
} from '../components/inbox/RequestInbox'
import PhoneInput, { isValidPhone } from '../components/suppliers/PhoneInput'

/* ---------- constants & helpers ---------- */
const SOURCES = ['Website', 'WhatsApp', 'Exhibition', 'Referral', 'Email', 'Phone', 'CRM Lead', 'Other']
const STATUS = {
  Active: { label: 'Active', tone: 'green' },
  Inactive: { label: 'Inactive', tone: 'gray' },
  Blacklisted: { label: 'Blacklisted', tone: 'red' }
}
const APPROVAL = {
  pending: { label: 'Pending approval', tone: 'amber' },
  approved: { label: 'Approved', tone: 'green' },
  rejected: { label: 'Rejected', tone: 'red' }
}
const ORDER_TONE = (s) => (s === 'Delivered' ? 'green' : s === 'Pending' ? 'gray' : /Delivery|Transportation/.test(s) ? 'violet' : 'amber')
const QUOTE_LABEL = { pending: ['New', 'blue'], in_progress: ['In progress', 'amber'], quoted: ['Quoted', 'violet'], completed: ['Completed', 'green'], rejected: ['Rejected', 'red'] }

const approvalOf = (c) => c.approvalStatus || 'approved'
const statusOf = (c) => c.customerStatus || 'Active'
const fullName = (c) => personName(c) || c.email || 'Customer'
const money = (n) => `$${Number(n || 0).toLocaleString('en-US', { maximumFractionDigits: 0 })}`
const moneyShort = (n) => {
  const v = Number(n || 0)
  if (v >= 1e7) return `$${(v / 1e6).toFixed(1)}M`
  if (v >= 1e5) return `$${(v / 1e3).toFixed(0)}K`
  return money(v)
}
const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '')
const errMsg = (e, f) => e?.response?.data?.message || e?.message || f
const location = (c) => [c.city, c.state, c.country].filter(Boolean).join(', ')

const Pill = ({ label, tone }) => {
  const t = TONES[tone] || TONES.gray
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${t.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />{label}
    </span>
  )
}

const GST_RE = /^\d{2}[A-Z]{5}\d{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/
const PAN_RE = /^[A-Z]{5}\d{4}[A-Z]$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

/* ---------- edit form ---------- */
const EMPTY = {
  firstName: '', middleName: '', lastName: '', email: '', emailVerified: false, companyName: '',
  phone: '', whatsapp: '', alternateMobile: '', address: '', city: '', state: '', country: 'India', pincode: '',
  gstNumber: '', panNumber: '', source: '', customerStatus: 'Active', assignedTo: '', notes: ''
}
const toForm = (c) => Object.fromEntries(Object.keys(EMPTY).map((k) => [k, k === 'assignedTo' ? idOf(c.assignedTo) : c[k] ?? EMPTY[k]]))

const validate = (f) => {
  if (!f.firstName.trim()) return 'First name is required.'
  if (!f.lastName.trim()) return 'Last name is required.'
  if (!EMAIL_RE.test(f.email.trim())) return 'Enter a valid email address.'
  for (const [k, l] of [['phone', 'Mobile number'], ['whatsapp', 'WhatsApp number'], ['alternateMobile', 'Alternate mobile']]) {
    if (f[k] && !isValidPhone(f[k])) return `${l} doesn't look right.`
  }
  if (f.pincode && !/^[A-Za-z0-9 -]{3,10}$/.test(f.pincode)) return 'PIN code looks wrong.'
  if (f.gstNumber && !GST_RE.test(f.gstNumber)) return 'GST number should be 15 characters, e.g. 07ABCDE1234F1Z5.'
  if (f.panNumber && !PAN_RE.test(f.panNumber)) return 'PAN should be 10 characters, e.g. ABCDE1234F.'
  return ''
}

const EditCustomerModal = ({ customer, employees, onClose, onSaved }) => {
  const [form, setForm] = useState(() => toForm(customer))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const set = (k) => (e) => { setError(''); setForm((f) => ({ ...f, [k]: e && e.target ? (e.target.type === 'checkbox' ? e.target.checked : e.target.value) : e })) }
  const upper = (k) => (e) => { setError(''); setForm((f) => ({ ...f, [k]: e.target.value.toUpperCase().replace(/\s/g, '') })) }

  const save = async () => {
    const v = validate(form)
    if (v) { setError(v); return }
    setSaving(true); setError('')
    try {
      const res = await api.put(`/api/users/${customer._id}`, { ...form, email: form.email.trim().toLowerCase(), assignedTo: form.assignedTo || null })
      onSaved(res.data.user)
    } catch (e) { setError(errMsg(e, 'Could not save the customer')) } finally { setSaving(false) }
  }

  const H = ({ icon, children }) => (
    <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gray-500"><span className="text-[#F41703]"><Icon name={icon} /></span>{children}</h3>
  )

  return (
    <Modal title="Edit customer" subtitle={fullName(customer)} icon="user" size="max-w-3xl" onClose={() => !saving && onClose()} closeOnBackdrop={false}
      footer={<>
        {error && <p className="mr-auto self-center text-sm font-medium text-red-600">{error}</p>}
        <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
        <Button onClick={save} disabled={saving} icon="check">{saving ? 'Saving…' : 'Save customer'}</Button>
      </>}>
      <div className="space-y-6 p-6">
        <div className="space-y-3">
          <H icon="user">Personal</H>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><label className={LABEL}>First name <span className="text-red-500">*</span></label><input value={form.firstName} onChange={set('firstName')} className={CONTROL} maxLength={60} /></div>
            <div><label className={LABEL}>Middle name</label><input value={form.middleName} onChange={set('middleName')} className={CONTROL} maxLength={60} /></div>
            <div><label className={LABEL}>Last name <span className="text-red-500">*</span></label><input value={form.lastName} onChange={set('lastName')} className={CONTROL} maxLength={60} /></div>
          </div>
        </div>

        <div className="space-y-3">
          <H icon="note">Contact</H>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL}>Email <span className="text-red-500">*</span></label>
              <input type="email" inputMode="email" value={form.email} onChange={set('email')} className={CONTROL} />
              <label className="mt-1.5 flex items-center gap-2 text-xs text-gray-600">
                <input type="checkbox" checked={!!form.emailVerified} onChange={set('emailVerified')} className="h-3.5 w-3.5 rounded border-gray-300 accent-[#F41703]" /> Email verified
              </label>
            </div>
            <div><label className={LABEL}>Mobile number</label><PhoneInput value={form.phone} onChange={set('phone')} defaultCountry="in" ariaLabel="Mobile number" placeholder="Mobile number" /></div>
            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label className={`${LABEL} !mb-0`}>WhatsApp</label>
                {form.phone && <button type="button" onClick={() => set('whatsapp')(form.phone)} className="text-[11px] font-semibold text-[#F41703] hover:underline">Same as mobile</button>}
              </div>
              <PhoneInput value={form.whatsapp} onChange={set('whatsapp')} defaultCountry="in" ariaLabel="WhatsApp number" placeholder="WhatsApp number" />
            </div>
            <div><label className={LABEL}>Alternate mobile</label><PhoneInput value={form.alternateMobile} onChange={set('alternateMobile')} defaultCountry="in" ariaLabel="Alternate mobile" placeholder="Alternate number" /></div>
          </div>
        </div>

        <div className="space-y-3">
          <H icon="pin">Address</H>
          <textarea rows={2} value={form.address} onChange={set('address')} className={`${CONTROL} resize-y`} placeholder="Building, street, area" maxLength={500} />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div><label className={LABEL}>City</label><input value={form.city} onChange={set('city')} className={CONTROL} /></div>
            <div><label className={LABEL}>State</label><input value={form.state} onChange={set('state')} className={CONTROL} /></div>
            <div><label className={LABEL}>Country</label><input value={form.country} onChange={set('country')} className={CONTROL} /></div>
            <div><label className={LABEL}>PIN code</label><input value={form.pincode} onChange={(e) => set('pincode')(e.target.value.replace(/[^\w -]/g, ''))} inputMode="numeric" className={CONTROL} maxLength={10} /></div>
          </div>
        </div>

        <div className="space-y-3">
          <H icon="briefcase">Business</H>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div><label className={LABEL}>Company name</label><input value={form.companyName} onChange={set('companyName')} className={CONTROL} /></div>
            <div><label className={LABEL}>GST number</label><input value={form.gstNumber} onChange={upper('gstNumber')} className={`${CONTROL} font-mono`} maxLength={15} placeholder="07ABCDE1234F1Z5" /></div>
            <div><label className={LABEL}>PAN</label><input value={form.panNumber} onChange={upper('panNumber')} className={`${CONTROL} font-mono`} maxLength={10} placeholder="ABCDE1234F" /></div>
          </div>
        </div>

        <div className="space-y-3">
          <H icon="cog">Account</H>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className={LABEL}>Customer status</label>
              <select value={form.customerStatus} onChange={set('customerStatus')} className={CONTROL}>
                {Object.keys(STATUS).map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Account manager</label>
              <select value={form.assignedTo} onChange={set('assignedTo')} className={CONTROL}>
                <option value="">Not assigned</option>
                {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}</option>)}
              </select>
            </div>
            <div>
              <label className={LABEL}>Source</label>
              <select value={form.source} onChange={set('source')} className={CONTROL}>
                <option value="">—</option>
                {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <div>
            <label className={LABEL}>Internal notes</label>
            <textarea rows={3} value={form.notes} onChange={set('notes')} className={`${CONTROL} resize-y`} maxLength={4000} placeholder="Only your team sees this — preferences, payment terms, history…" />
          </div>
        </div>
      </div>
    </Modal>
  )
}

/* ---------- details drawer ---------- */
const CustomerDrawer = ({ customer, canEdit, canDelete, onClose, onEdit, onDelete, onApproval, busy }) => {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('overview')

  const load = useCallback(async () => {
    setError('')
    try {
      const r = await api.get(`/api/users/${customer._id}/overview`)
      setData(r.data)
    } catch (e) {
      if (e?.response?.status !== 404) { setError(errMsg(e, 'Could not load this customer')); return }
      // Older server without the overview route: build the same picture from the existing endpoints
      try {
        const id = customer._id
        const [o, f, q] = await Promise.allSettled([
          api.get('/api/orders'),
          api.get('/api/crm/followups', { params: { customerId: id } }),
          api.get('/api/quotations')
        ])
        const orders = o.status === 'fulfilled' ? (o.value.data?.orders || []).filter((x) => idOf(x.userId) === id) : []
        const delivered = orders.filter((x) => x.status === 'Delivered')
        const sum = (l) => l.reduce((s, x) => s + (Number(x.totalAmount) || 0), 0)
        setData({
          user: {
            totalOrders: orders.length,
            deliveredOrders: delivered.length,
            activeOrders: orders.length - delivered.length,
            totalSpent: sum(delivered),
            orderValue: sum(orders),
            lastOrderAt: orders[0]?.createdAt || null
          },
          orders: orders.map((x) => ({ ...x, items: (x.items || []).map((i) => ({ productName: i.productName || i.productId?.productName })) })),
          followUps: f.status === 'fulfilled' ? (f.value.data?.data || []) : [],
          quotations: q.status === 'fulfilled' ? (q.value.data?.quotations || []).filter((x) => idOf(x.userId) === id) : [],
          samples: []
        })
      } catch (e2) { setError(errMsg(e2, 'Could not load this customer')) }
    }
  }, [customer._id])
  useEffect(() => { load() }, [load, customer])

  const figures = data?.user ? Object.fromEntries(['totalOrders', 'deliveredOrders', 'activeOrders', 'totalSpent', 'orderValue', 'lastOrderAt'].map((k) => [k, data.user[k]])) : {}
  const c = { ...customer, ...figures }
  const orders = data?.orders || []
  const requests = [
    ...(data?.quotations || []).map((q) => ({ key: 'q' + q._id, kind: 'Product request', title: q.productName, sub: [q.quantity && `Qty ${q.quantity}`, q.quotedPrice != null && `Quoted ${q.quotedCurrency === 'USD' ? '$' : q.quotedCurrency === 'CNY' ? '¥' : '₹'}${q.quotedPrice}`].filter(Boolean).join(' · '), status: QUOTE_LABEL[q.status] || [q.status, 'gray'], at: q.createdAt, to: '/product-requests' })),
    ...(data?.samples || []).map((s) => ({ key: 's' + s._id, kind: `Sample ${s.requestNumber || ''}`, title: s.productName, sub: `Qty ${s.sampleQuantity}`, status: [String(s.status || '').replace('_', ' '), s.status === 'completed' || s.status === 'delivered' ? 'green' : s.status === 'rejected' || s.status === 'cancelled' ? 'red' : 'amber'], at: s.createdAt, to: '/crm/sample-requests' }))
  ].sort((a, b) => new Date(b.at) - new Date(a.at))
  const followUps = data?.followUps || []
  const pending = approvalOf(c) === 'pending'
  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'orders', label: 'Orders', count: data ? orders.length : null },
    { key: 'requests', label: 'Requests', count: data ? requests.length : null },
    { key: 'followups', label: 'Follow-ups', count: data ? followUps.length : null }
  ]

  return (
    <Drawer title={fullName(c)} onClose={onClose}
      subtitle={
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <Pill {...STATUS[statusOf(c)]} />
          {approvalOf(c) !== 'approved' && <Pill {...APPROVAL[approvalOf(c)]} />}
          <span>Customer since {fmtDay(c.createdAt)}</span>
        </div>
      }
      actions={(canEdit || canDelete) && (
        <div className="flex w-full items-center justify-between gap-2">
          {canDelete ? <Button variant="ghost" icon="trash" className="!text-red-600 hover:!bg-red-50" onClick={onDelete}>Delete</Button> : <span />}
          {canEdit && <Button icon="edit" onClick={onEdit}>Edit customer</Button>}
        </div>
      )}>
      <div className="space-y-4">
        {pending && canEdit && (
          <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4">
            <span className="text-amber-600"><Icon name="alert" className="h-5 w-5" /></span>
            <div className="min-w-0 flex-1">
              <p className="text-sm font-semibold text-amber-900">Waiting for approval</p>
              <p className="text-xs text-amber-800">They can't place requests on the website until approved.</p>
            </div>
            <Button variant="secondary" disabled={busy} onClick={() => onApproval('rejected')}>Reject</Button>
            <Button icon="check" disabled={busy} onClick={() => onApproval('approved')}>Approve</Button>
          </div>
        )}

        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <Avatar name={fullName(c)} size="h-12 w-12 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-gray-900">{fullName(c)}</p>
              <p className="truncate text-sm text-gray-500">{[c.companyName, location(c)].filter(Boolean).join(' · ') || 'Individual buyer'}</p>
              <div className="mt-1 space-y-0.5 text-sm">
                <a href={`mailto:${c.email}`} className="flex items-center gap-1.5 truncate text-[#F41703] hover:underline">{c.email}
                  {c.emailVerified ? <span className="rounded bg-emerald-50 px-1 text-[10px] font-bold uppercase text-emerald-700">Verified</span> : <span className="rounded bg-gray-100 px-1 text-[10px] font-bold uppercase text-gray-500">Unverified</span>}
                </a>
                {c.phone && <a href={`tel:${String(c.phone).replace(/[^\d+]/g, '')}`} className="block text-gray-700 hover:underline">{c.phone}</a>}
              </div>
            </div>
          </div>
          <div className="mt-3 border-t border-gray-100 pt-3"><QuickContact email={c.email} phone={c.whatsapp || c.phone} /></div>
        </div>

        <div className="grid grid-cols-3 gap-2">
          {[
            { l: 'Orders', v: c.totalOrders ?? 0, s: c.activeOrders ? `${c.activeOrders} in progress` : 'none open' },
            { l: 'Delivered value', v: moneyShort(c.totalSpent), s: `${c.deliveredOrders ?? 0} delivered` },
            { l: 'Last order', v: c.lastOrderAt ? timeAgo(c.lastOrderAt) : '—', s: c.lastOrderAt ? fmtDay(c.lastOrderAt) : 'no orders yet' }
          ].map((x) => (
            <div key={x.l} className="rounded-xl border border-gray-100 bg-white p-3 text-center shadow-sm">
              <p className="text-[10px] font-bold uppercase tracking-wide text-gray-400">{x.l}</p>
              <p className="mt-0.5 truncate text-lg font-bold tabular-nums text-gray-900">{x.v}</p>
              <p className="truncate text-[11px] text-gray-500">{x.s}</p>
            </div>
          ))}
        </div>

        <div className="flex gap-1 overflow-x-auto rounded-xl bg-gray-100 p-1">
          {tabs.map((t) => (
            <button key={t.key} type="button" onClick={() => setTab(t.key)}
              className={`flex flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition ${tab === t.key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
              {t.label}{t.count != null && <span className="rounded-full bg-gray-200/70 px-1.5 text-[11px] tabular-nums text-gray-600">{t.count}</span>}
            </button>
          ))}
        </div>

        {error && <ErrorBanner message={error} onRetry={load} />}

        {tab === 'overview' && (
          <>
            <Section title="Details" icon="user">
              <dl className="grid grid-cols-1 gap-x-4 sm:grid-cols-2">
                <Field label="Company">{c.companyName}</Field>
                <Field label="Account manager">{personName(c.assignedTo)}</Field>
                <Field label="WhatsApp">{c.whatsapp}</Field>
                <Field label="Alternate mobile">{c.alternateMobile}</Field>
                <Field label="GST number">{c.gstNumber && <span className="font-mono">{c.gstNumber}</span>}</Field>
                <Field label="PAN">{c.panNumber && <span className="font-mono">{c.panNumber}</span>}</Field>
                <Field label="Address" wide>{[c.address, location(c), c.pincode].filter(Boolean).join(', ')}</Field>
                <Field label="Source">{c.source}</Field>
                <Field label="Signed up with">{c.authProvider === 'lead' ? 'Created from CRM lead' : c.authProvider ? c.authProvider[0].toUpperCase() + c.authProvider.slice(1) : 'Email'}</Field>
                <Field label="Approved on">{c.approvedAt ? fmtDay(c.approvedAt) : ''}</Field>
                <Field label="Last contacted">{c.lastContactDate ? fmtDateTime(c.lastContactDate) : ''}</Field>
              </dl>
              {c.leadId && typeof c.leadId === 'object' && <div className="mt-3 border-t border-gray-100 pt-3"><LinkedLead lead={c.leadId} /></div>}
            </Section>
            {c.notes && (
              <Section title="Internal notes" icon="note"><p className="whitespace-pre-line text-sm text-gray-700">{c.notes}</p></Section>
            )}
          </>
        )}

        {tab !== 'overview' && !data && !error && <div className="rounded-2xl border border-gray-100 bg-white"><TableSkeleton rows={3} cols={3} /></div>}

        {tab === 'orders' && data && (
          orders.length ? (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              {orders.map((o) => (
                <li key={o._id}>
                  <Link to={`/orders?search=${encodeURIComponent(o.orderNumber)}`} className="flex items-center gap-3 px-4 py-3 transition hover:bg-orange-50/40">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-500"><Icon name="bag" /></span>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-semibold text-gray-900">{o.orderNumber}</p>
                      <p className="truncate text-xs text-gray-500">{(o.items || []).map((i) => i.productName).join(', ') || `${o.totalQuantity} units`} · {fmtDay(o.createdAt)}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-bold tabular-nums text-gray-900">{money(o.totalAmount)}</p>
                      <Pill label={o.status} tone={ORDER_TONE(o.status)} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : <div className="rounded-2xl border border-gray-100 bg-white"><EmptyState icon="bag" title="No orders yet" text="Orders placed for this customer will appear here." /></div>
        )}

        {tab === 'requests' && data && (
          requests.length ? (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              {requests.map((r) => (
                <li key={r.key}>
                  <Link to={r.to} className="flex items-center gap-3 px-4 py-3 transition hover:bg-orange-50/40">
                    <div className="min-w-0 flex-1">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{r.kind}</p>
                      <p className="truncate text-sm font-semibold text-gray-900">{r.title}</p>
                      <p className="truncate text-xs text-gray-500">{[r.sub, fmtDay(r.at)].filter(Boolean).join(' · ')}</p>
                    </div>
                    <Pill label={r.status[0]} tone={r.status[1]} />
                  </Link>
                </li>
              ))}
            </ul>
          ) : <div className="rounded-2xl border border-gray-100 bg-white"><EmptyState icon="doc" title="No requests" text="Product quote and sample requests from this customer will appear here." /></div>
        )}

        {tab === 'followups' && data && (
          followUps.length ? (
            <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
              {followUps.map((f) => (
                <li key={f._id} className="flex items-center gap-3 px-4 py-3">
                  <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-[#F41703]"><Icon name="clock" /></span>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-semibold text-gray-900">{f.type} · {fmtDateTime(f.scheduledDate)}</p>
                    <p className="truncate text-xs text-gray-500">{[personName(f.assignedTo), f.outcome, f.notes].filter(Boolean).join(' · ') || '—'}</p>
                  </div>
                  <Pill label={f.status} tone={f.status === 'Completed' ? 'green' : f.status === 'Missed' || f.status === 'Cancelled' ? 'red' : 'blue'} />
                </li>
              ))}
            </ul>
          ) : <div className="rounded-2xl border border-gray-100 bg-white"><EmptyState icon="clock" title="No follow-ups" text="Calls and meetings scheduled with this customer appear here." /></div>
        )}
      </div>
    </Drawer>
  )
}

/* ---------- page ---------- */
const TABS = [
  { key: '', label: 'All' },
  { key: 'pending', label: 'Pending approval', tone: 'amber' },
  { key: 'Active', label: 'Active', tone: 'green' },
  { key: 'Inactive', label: 'Inactive', tone: 'gray' },
  { key: 'Blacklisted', label: 'Blacklisted', tone: 'red' }
]
const matchesTab = (c, t) => !t || (t === 'pending' ? approvalOf(c) === 'pending' : statusOf(c) === t)

const AdminCustomers = () => {
  const { user } = useAuth()
  const canEdit = can(user, 'customers', 'edit')
  const canDelete = can(user, 'customers', 'delete')
  const employees = useEmployees()
  const [notify, noticeNode] = useNotice()

  const [customers, setCustomers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('')
  const [search, setSearch] = useState('')
  const q = useDebounced(search, 250).trim().toLowerCase()
  const [manager, setManager] = useState('')
  const [source, setSource] = useState('')
  const [buyers, setBuyers] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(null)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [deleteBusy, setDeleteBusy] = useState(false)
  const [approval, setApproval] = useState(null) // { customer, status }
  const [approvalBusy, setApprovalBusy] = useState(false)
  const PAGE = 20

  const load = useCallback(async () => {
    setLoading(true)
    try { const r = await api.get('/api/users'); setCustomers(r.data?.users || []); setError('') } catch (e) { setError(errMsg(e, 'Could not load customers')) } finally { setLoading(false) }
  }, [])
  useEffect(() => { load() }, [load])

  const replace = (u) => setCustomers((list) => list.map((c) => (c._id === u._id ? { ...c, ...u } : c)))

  const counts = useMemo(() => Object.fromEntries(TABS.map((t) => [t.key, customers.filter((c) => matchesTab(c, t.key)).length])), [customers])

  const stats = useMemo(() => {
    const month = new Date(); month.setDate(1); month.setHours(0, 0, 0, 0)
    const buyersN = customers.filter((c) => c.totalOrders > 0).length
    const revenue = customers.reduce((s, c) => s + (c.totalSpent || 0), 0)
    const open = customers.reduce((s, c) => s + (c.activeOrders || 0), 0)
    return {
      newThisMonth: customers.filter((c) => new Date(c.createdAt) >= month).length,
      buyersN, revenue, open,
      repeat: customers.filter((c) => c.totalOrders > 1).length
    }
  }, [customers])

  const filtered = useMemo(() => {
    const list = customers.filter((c) => {
      if (!matchesTab(c, tab)) return false
      if (manager === 'none' ? idOf(c.assignedTo) : manager === 'me' ? idOf(c.assignedTo) !== (user?._id || user?.id) : manager && idOf(c.assignedTo) !== manager) return false
      if (source && (c.source || '') !== source) return false
      if (buyers === 'yes' && !(c.totalOrders > 0)) return false
      if (buyers === 'no' && c.totalOrders > 0) return false
      if (buyers === 'open' && !(c.activeOrders > 0)) return false
      if (q && ![fullName(c), c.email, c.phone, c.companyName, c.city, c.state, c.gstNumber].join(' ').toLowerCase().includes(q)) return false
      return true
    })
    const t = (d) => (d ? new Date(d).getTime() : 0)
    const sorters = {
      newest: (a, b) => t(b.createdAt) - t(a.createdAt),
      oldest: (a, b) => t(a.createdAt) - t(b.createdAt),
      spent: (a, b) => (b.totalSpent || 0) - (a.totalSpent || 0),
      orders: (a, b) => (b.totalOrders || 0) - (a.totalOrders || 0),
      recent: (a, b) => t(b.lastOrderAt) - t(a.lastOrderAt),
      name: (a, b) => fullName(a).localeCompare(fullName(b))
    }
    return list.sort(sorters[sort])
  }, [customers, tab, manager, source, buyers, q, sort, user])

  useEffect(() => { setPage(1) }, [tab, manager, source, buyers, q, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE)
  const hasFilters = !!(search || manager || source || buyers)
  const clear = () => { setSearch(''); setManager(''); setSource(''); setBuyers('') }
  const open = customers.find((c) => c._id === openId)

  const exportCsv = () => downloadCsv('customers',
    ['Name', 'Company', 'Email', 'Phone', 'WhatsApp', 'City', 'State', 'Country', 'GST', 'Status', 'Approval', 'Source', 'Account manager', 'Orders', 'Open orders', 'Delivered value (USD)', 'Last order', 'Joined'],
    filtered.map((c) => [fullName(c), c.companyName, c.email, c.phone, c.whatsapp, c.city, c.state, c.country, c.gstNumber, statusOf(c), APPROVAL[approvalOf(c)].label, c.source, personName(c.assignedTo), c.totalOrders || 0, c.activeOrders || 0, c.totalSpent || 0, fmtDay(c.lastOrderAt), fmtDay(c.createdAt)]))

  const doApproval = async () => {
    setApprovalBusy(true)
    try {
      const r = await api.put(`/api/users/${approval.customer._id}`, { approvalStatus: approval.status })
      replace(r.data.user)
      notify(approval.status === 'approved' ? `${fullName(approval.customer)} approved` : `${fullName(approval.customer)} rejected`)
      setApproval(null)
    } catch (e) { notify(errMsg(e, 'Could not update approval'), 'error') } finally { setApprovalBusy(false) }
  }

  const doDelete = async () => {
    setDeleteBusy(true)
    try {
      await api.delete(`/api/users/${deleting._id}`)
      setCustomers((l) => l.filter((c) => c._id !== deleting._id))
      if (openId === deleting._id) setOpenId(null)
      notify('Customer deleted')
      setDeleting(null)
    } catch (e) { notify(errMsg(e, 'Could not delete customer'), 'error'); setDeleting(null) } finally { setDeleteBusy(false) }
  }

  return (
    <div className="space-y-5">
      {noticeNode}
      <PageTitle icon="users" title="Customers" crumb="CRM / Customers" subtitle="Buyers registered on the website or converted from CRM leads."
        actions={<>
          <Button variant="secondary" icon="refresh" onClick={load} disabled={loading}>Refresh</Button>
          <Button icon="upload" onClick={exportCsv} disabled={!filtered.length}>Export CSV</Button>
        </>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="Total customers" value={customers.length} icon="users" tone="bg-red-50 text-[#F41703]" hint={`+${stats.newThisMonth} this month`} active={tab === ''} onClick={() => setTab('')} />
        <StatCard label="Pending approval" value={counts.pending || 0} icon="alert" tone="bg-amber-50 text-amber-600" hint={counts.pending ? 'Click to review' : 'All caught up'} active={tab === 'pending'} onClick={() => setTab(tab === 'pending' ? '' : 'pending')} />
        <StatCard label="Buyers" value={stats.buyersN} icon="bag" tone="bg-sky-50 text-sky-600" hint={`${stats.repeat} repeat · ${stats.open} open orders`} active={buyers === 'yes'} onClick={() => setBuyers(buyers === 'yes' ? '' : 'yes')} />
        <StatCard label="Delivered value" value={moneyShort(stats.revenue)} icon="money" tone="bg-emerald-50 text-emerald-600" hint={stats.buyersN ? `avg ${moneyShort(stats.revenue / stats.buyersN)} per buyer` : 'No delivered orders yet'} />
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        <div className="flex gap-1 overflow-x-auto border-b border-gray-100 px-3">
          {TABS.map((t) => (
            <button key={t.key || 'all'} type="button" onClick={() => setTab(t.key)}
              className={`flex items-center gap-1.5 whitespace-nowrap border-b-2 px-3 py-3 text-sm font-medium transition ${tab === t.key ? 'border-[#F41703] text-[#F41703]' : 'border-transparent text-gray-500 hover:text-gray-800'}`}>
              {t.tone && <span className={`h-1.5 w-1.5 rounded-full ${TONES[t.tone].dot}`} />}
              {t.label}
              <span className={`rounded-full px-1.5 py-0.5 text-[11px] tabular-nums ${tab === t.key ? 'bg-red-50 text-[#F41703]' : 'bg-gray-100 text-gray-600'}`}>{counts[t.key] || 0}</span>
            </button>
          ))}
        </div>

        <div className="grid grid-cols-2 gap-2 border-b border-gray-100 p-3 md:grid-cols-12">
          <div className="relative col-span-2 md:col-span-4">
            <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"><Icon name="search" /></span>
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search name, company, email, phone, city, GST…" className={`${CONTROL} pl-9`} aria-label="Search customers" />
          </div>
          <select value={manager} onChange={(e) => setManager(e.target.value)} className={`${CONTROL} md:col-span-2`} aria-label="Account manager">
            <option value="">Any manager</option>
            <option value="me">My customers</option>
            <option value="none">No manager</option>
            {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}</option>)}
          </select>
          <select value={buyers} onChange={(e) => setBuyers(e.target.value)} className={`${CONTROL} md:col-span-2`} aria-label="Orders">
            <option value="">Orders: any</option>
            <option value="yes">Has ordered</option>
            <option value="open">Has open orders</option>
            <option value="no">No orders yet</option>
          </select>
          <select value={source} onChange={(e) => setSource(e.target.value)} className={`${CONTROL} md:col-span-2`} aria-label="Source">
            <option value="">Any source</option>
            {SOURCES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <div className="col-span-2 flex gap-2 md:col-span-2">
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={CONTROL} aria-label="Sort">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="spent">Top value</option>
              <option value="orders">Most orders</option>
              <option value="recent">Recently ordered</option>
              <option value="name">Name A–Z</option>
            </select>
            {hasFilters && <button type="button" onClick={clear} className="whitespace-nowrap px-1 text-sm font-medium text-gray-500 hover:text-[#F41703]">Clear</button>}
          </div>
        </div>

        {error ? (
          <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>
        ) : loading && !customers.length ? (
          <TableSkeleton rows={7} cols={6} />
        ) : !filtered.length ? (
          <EmptyState icon="users" title={customers.length ? 'No customers match' : 'No customers yet'} text={customers.length ? 'Try another tab or clear the filters.' : 'Customers appear here when they sign up on the website or a lead is won.'}>
            {hasFilters && <Button variant="secondary" onClick={() => { clear(); setTab('') }}>Clear filters</Button>}
          </EmptyState>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3">Customer</th>
                  <th className="hidden px-4 py-3 lg:table-cell">Contact</th>
                  <th className="px-4 py-3 text-right">Orders</th>
                  <th className="hidden px-4 py-3 text-right sm:table-cell">Value</th>
                  <th className="hidden px-4 py-3 xl:table-cell">Manager</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="hidden px-4 py-3 text-right md:table-cell">Joined</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((c) => {
                  const pending = approvalOf(c) === 'pending'
                  return (
                    <tr key={c._id} data-row={c._id} onClick={() => setOpenId(c._id)} className={`cursor-pointer transition hover:bg-orange-50/40 ${pending ? 'bg-amber-50/40' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <Avatar name={fullName(c)} />
                          <div className="min-w-0">
                            <p className="max-w-[220px] truncate font-semibold text-gray-900">{fullName(c)}</p>
                            <p className="max-w-[220px] truncate text-xs text-gray-500">{[c.companyName, c.city].filter(Boolean).join(' · ') || <span className="text-gray-400">Individual</span>}</p>
                          </div>
                        </div>
                      </td>
                      <td className="hidden px-4 py-3 lg:table-cell">
                        <p className="max-w-[220px] truncate text-gray-700">{c.email}</p>
                        <p className="text-xs text-gray-500">{c.phone || <span className="text-gray-300">No phone</span>}</p>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right">
                        <p className="font-semibold tabular-nums text-gray-900">{c.totalOrders || 0}</p>
                        {c.activeOrders > 0 && <p className="text-[11px] font-medium text-amber-600">{c.activeOrders} open</p>}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-right sm:table-cell">
                        <p className="font-semibold tabular-nums text-gray-900">{c.totalSpent ? moneyShort(c.totalSpent) : <span className="font-normal text-gray-300">—</span>}</p>
                        {c.lastOrderAt && <p className="text-[11px] text-gray-500">last {timeAgo(c.lastOrderAt)}</p>}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 xl:table-cell">
                        {c.assignedTo && typeof c.assignedTo === 'object'
                          ? <span className="inline-flex items-center gap-2 text-gray-700"><Avatar name={personName(c.assignedTo)} size="h-6 w-6 text-[10px]" />{personName(c.assignedTo)}</span>
                          : <span className="text-xs text-gray-400">—</span>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3" onClick={(e) => pending && canEdit && e.stopPropagation()}>
                        {pending && canEdit ? (
                          <div className="flex items-center gap-1.5">
                            <button type="button" onClick={() => setApproval({ customer: c, status: 'approved' })} className="rounded-lg bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 hover:bg-emerald-100">Approve</button>
                            <button type="button" onClick={() => setApproval({ customer: c, status: 'rejected' })} className="rounded-lg px-2 py-1 text-xs font-semibold text-red-600 hover:bg-red-50">Reject</button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5">
                            <Pill {...STATUS[statusOf(c)]} />
                            {approvalOf(c) !== 'approved' && <Pill {...APPROVAL[approvalOf(c)]} />}
                          </div>
                        )}
                      </td>
                      <td className="hidden whitespace-nowrap px-4 py-3 text-right text-xs text-gray-500 md:table-cell" title={fmtDateTime(c.createdAt)}>{fmtDay(c.createdAt)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}

        {filtered.length > PAGE && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
            <p>Showing <b>{(page - 1) * PAGE + 1}</b>–<b>{Math.min(page * PAGE, filtered.length)}</b> of <b>{filtered.length}</b></p>
            <div className="flex gap-2">
              <Button variant="secondary" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>Previous</Button>
              <Button variant="secondary" disabled={page >= pages} onClick={() => setPage((p) => p + 1)}>Next</Button>
            </div>
          </div>
        )}
      </div>

      {open && !editing && (
        <CustomerDrawer key={open._id} customer={open} canEdit={canEdit} canDelete={canDelete} busy={approvalBusy}
          onClose={() => setOpenId(null)} onEdit={() => setEditing(open)} onDelete={() => setDeleting(open)}
          onApproval={(status) => setApproval({ customer: open, status })} />
      )}
      {editing && (
        <EditCustomerModal customer={editing} employees={employees} onClose={() => setEditing(null)}
          onSaved={(u) => { replace(u); setEditing(null); notify('Customer saved') }} />
      )}
      {deleting && (
        <ConfirmDialog title="Delete this customer?" message={`${fullName(deleting)} — ${deleting.email}`}
          hint={deleting.totalOrders ? `They have ${deleting.totalOrders} order(s), so deleting will be refused. Set them to Inactive instead.` : 'Their login is removed. This can\'t be undone.'}
          busy={deleteBusy} onConfirm={doDelete} onCancel={() => setDeleting(null)} />
      )}
      {approval && (
        <Modal title={approval.status === 'approved' ? 'Approve customer' : 'Reject customer'} subtitle={fullName(approval.customer)} icon={approval.status === 'approved' ? 'checkCircle' : 'alert'} size="max-w-md"
          onClose={() => !approvalBusy && setApproval(null)}
          footer={<>
            <Button variant="secondary" onClick={() => setApproval(null)} disabled={approvalBusy}>Cancel</Button>
            <Button variant={approval.status === 'approved' ? 'primary' : 'danger'} onClick={doApproval} disabled={approvalBusy}>
              {approvalBusy ? 'Saving…' : approval.status === 'approved' ? 'Approve' : 'Reject'}
            </Button>
          </>}>
          <p className="p-6 text-sm text-gray-600">
            {approval.status === 'approved'
              ? <>{fullName(approval.customer)} ({approval.customer.email}) will be able to request quotes, samples and services on the website.</>
              : <>{fullName(approval.customer)} won't be able to place requests on the website. You can approve them later.</>}
          </p>
        </Modal>
      )}
    </div>
  )
}

export default AdminCustomers
