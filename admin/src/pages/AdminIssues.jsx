import React from 'react'
import { Link } from 'react-router-dom'
import api from '../config/axios'
import RequestInbox, { Section, Field, personName, fmtDateTime, timeAgo } from '../components/inbox/RequestInbox'
import { LABEL, Icon } from '../components/ops/OpsUI'

const TYPES = {
  wrong_item: { label: 'Wrong item', cls: 'bg-violet-50 text-violet-700' },
  missing_items: { label: 'Missing items', cls: 'bg-sky-50 text-sky-700' },
  damaged: { label: 'Damaged', cls: 'bg-red-50 text-red-700' },
  quantity: { label: 'Wrong quantity', cls: 'bg-amber-50 text-amber-700' },
  quality: { label: 'Quality issue', cls: 'bg-orange-50 text-orange-700' },
  other: { label: 'Other', cls: 'bg-gray-100 text-gray-700' }
}
const PRIORITY = {
  urgent: { label: 'Urgent', cls: 'bg-red-600 text-white' },
  high: { label: 'High', cls: 'bg-orange-100 text-orange-700' },
  normal: { label: 'Normal', cls: 'bg-gray-100 text-gray-600' },
  low: { label: 'Low', cls: 'bg-gray-50 text-gray-400' }
}
const PRIORITY_RANK = { urgent: 0, high: 1, normal: 2, low: 3 }
const STATUS_DOT = { Pending: 'bg-blue-500', 'In Review': 'bg-amber-500', Resolved: 'bg-emerald-500', Closed: 'bg-gray-400' }

const fileUrl = (p) => (/^https?:/.test(p) ? p : `${(api.defaults.baseURL || '').replace(/\/+$/, '')}${p}`)
const customer = (r) => (r.userId && typeof r.userId === 'object' ? r.userId : {})
const hours = (ms) => {
  const h = ms / 3600000
  return h < 1 ? `${Math.max(1, Math.round(h * 60))}m` : h < 48 ? `${Math.round(h)}h` : `${Math.round(h / 24)}d`
}

const TypeChip = ({ type }) => {
  const t = TYPES[type] || TYPES.other
  return <span className={`inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-semibold ${t.cls}`}>{t.label}</span>
}
const PriorityChip = ({ p }) => {
  const m = PRIORITY[p || 'normal']
  return <span className={`inline-block whitespace-nowrap rounded-md px-1.5 py-0.5 text-[11px] font-bold uppercase tracking-wide ${m.cls}`}>{m.label}</span>
}

const config = {
  module: 'complaints',
  title: 'Complaints',
  subtitle: 'Problems customers report on their orders — damaged, missing or wrong items.',
  crumb: 'CRM / Complaints',
  icon: 'alert',
  csvName: 'complaints',
  endpoint: '/api/issues',
  listKey: 'issues',
  leadKey: null,
  notesKey: 'adminNotes',
  newStatus: 'Pending',
  openStatuses: ['Pending', 'In Review'],
  statuses: {
    Pending: { label: 'New', tone: 'blue', hint: 'Not looked at yet' },
    'In Review': { label: 'In review', tone: 'amber', hint: 'Investigating with supplier / logistics' },
    Resolved: { label: 'Resolved', tone: 'green', hint: 'Replacement, refund or fix agreed' },
    Closed: { label: 'Closed', tone: 'gray', hint: 'Finished — nothing more to do' }
  },
  next: {
    Pending: { to: 'In Review', label: 'Start review' },
    'In Review': { to: 'Resolved', label: 'Mark as resolved' },
    Resolved: { to: 'Closed', label: 'Close ticket' }
  },
  topicLabel: 'Problem',
  searchPlaceholder: 'Search ticket, order, customer or description…',
  emptyTitle: 'No complaints',
  emptyText: 'When a customer reports a problem with an order, the ticket will appear here.',
  deleteTitle: 'Delete this complaint?',
  deleteHint: "This can't be undone. Close the ticket instead if you want to keep a record.",
  name: (r) => personName(customer(r)) || 'Customer',
  sub: (r) => customer(r).companyName || customer(r).email,
  email: (r) => customer(r).email,
  phone: (r) => customer(r).phone,
  subject: (r) => `Your complaint ${r.ticketNumber} — order ${r.orderNumber}`,
  topic: (r) => `${r.ticketNumber || 'Ticket'} · Order ${r.orderNumber}`,
  topicSub: (r) => r.description,
  thumb: (r) => <span className="hidden xl:inline"><TypeChip type={r.type} /></span>,
  extraColumn: { label: 'Priority', render: (r) => <PriorityChip p={r.priority} /> },
  extraFilter: {
    label: 'Priority',
    options: [{ v: 'urgent', l: 'Urgent' }, { v: 'high', l: 'High' }, { v: 'normal', l: 'Normal' }, { v: 'low', l: 'Low' }, { v: 'top', l: 'Urgent + high' }],
    test: (r, v) => (v === 'top' ? ['urgent', 'high'].includes(r.priority) : (r.priority || 'normal') === v)
  },
  extraSorts: [{ v: 'priority', l: 'Priority', fn: (a, b) => (PRIORITY_RANK[a.priority || 'normal'] - PRIORITY_RANK[b.priority || 'normal']) || (new Date(a.createdAt) - new Date(b.createdAt)) }],
  searchText: (r) => [r.ticketNumber, r.orderNumber, personName(customer(r)), customer(r).email, customer(r).phone, r.description, TYPES[r.type]?.label, r.resolution, r.adminNotes].join(' '),
  stats: (items, n) => {
    const open = items.filter((r) => ['Pending', 'In Review'].includes(r.status))
    const hot = open.filter((r) => ['urgent', 'high'].includes(r.priority)).length
    const solved = items.filter((r) => r.resolvedAt)
    const avg = solved.length ? solved.reduce((s, r) => s + (new Date(r.resolvedAt) - new Date(r.createdAt)), 0) / solved.length : 0
    const oldest = open.reduce((m, r) => Math.min(m, new Date(r.createdAt).getTime()), Infinity)
    return [
      { label: 'New tickets', value: n.Pending || 0, hint: 'Waiting to be looked at', icon: 'alert', tone: 'bg-blue-50 text-blue-600', tab: 'Pending' },
      { label: 'Open', value: open.length, hint: hot ? `${hot} urgent / high priority` : open.length ? `oldest ${timeAgo(oldest)}` : 'Nothing open', icon: 'clock', tone: hot ? 'bg-red-50 text-red-600' : 'bg-amber-50 text-amber-600', tab: 'open' },
      { label: 'Resolved', value: (n.Resolved || 0) + (n.Closed || 0), hint: avg ? `avg ${hours(avg)} to resolve` : 'Resolution time shows here', icon: 'checkCircle', tone: 'bg-emerald-50 text-emerald-600', tab: 'Resolved' },
      { label: 'Total tickets', value: items.length, hint: `${items.filter((r) => Date.now() - new Date(r.createdAt) < 30 * 864e5).length} in the last 30 days`, icon: 'doc', tone: 'bg-red-50 text-[#F41703]' }
    ]
  },
  toForm: (r) => ({ status: r.status || 'Pending', adminNotes: r.adminNotes || '', priority: r.priority || 'normal' }),
  save: async (id, f) => (await api.put(`/api/issues/${id}/status`, { status: f.status, adminNotes: f.adminNotes, priority: f.priority, assignedTo: f.assignedTo })).data.issue,
  deleteEndpoint: (id) => `/api/issues/${id}`,
  renderForm: ({ form, set, canEdit }) => (
    <div className="sm:col-span-2">
      <label className={LABEL}>Priority</label>
      <div className="grid grid-cols-4 gap-2">
        {['low', 'normal', 'high', 'urgent'].map((p) => (
          <button key={p} type="button" disabled={!canEdit} onClick={() => set('priority')(p)}
            className={`rounded-lg border px-2 py-2 text-xs font-semibold transition disabled:cursor-not-allowed ${form.priority === p ? (p === 'urgent' ? 'border-red-600 bg-red-600 text-white' : p === 'high' ? 'border-orange-400 bg-orange-50 text-orange-700' : 'border-[#F41703] bg-red-50 text-[#F41703]') : 'border-gray-200 bg-white text-gray-600 hover:bg-gray-50'}`}>
            {PRIORITY[p].label}
          </button>
        ))}
      </div>
    </div>
  ),
  renderDetails: (r) => {
    const history = r.history?.length ? r.history : [{ status: 'Pending', note: 'Complaint received', byName: 'Customer', at: r.createdAt }]
    return (
      <>
        <Section title="Complaint" icon="alert" action={<PriorityChip p={r.priority} />}>
          <div className="flex flex-wrap items-center gap-2">
            <TypeChip type={r.type} />
            <span className="rounded-md bg-gray-100 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-gray-700">{r.ticketNumber}</span>
          </div>
          <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-800">{r.description}</p>
          <dl className="mt-3 grid grid-cols-1 gap-x-4 border-t border-gray-100 pt-2 sm:grid-cols-2">
            <Field label="Order">
              <Link to={`/orders?search=${encodeURIComponent(r.orderNumber)}`} className="font-mono font-semibold text-[#F41703] hover:underline">{r.orderNumber}</Link>
              {r.orderId?.status && <span className="ml-1.5 text-xs text-gray-500">· {r.orderId.status}</span>}
            </Field>
            <Field label="Customer wants">{r.resolution && <span className="font-semibold">{r.resolution}</span>}</Field>
            <Field label="Items affected" wide>{(r.itemIds || []).map((i) => i?.productName).filter(Boolean).join(', ')}</Field>
            <Field label="Reported">{fmtDateTime(r.createdAt)}</Field>
            <Field label="Resolved">{r.resolvedAt ? `${fmtDateTime(r.resolvedAt)} (${hours(new Date(r.resolvedAt) - new Date(r.createdAt))})` : ''}</Field>
          </dl>
        </Section>

        {r.files?.length > 0 && (
          <Section title={`Photos (${r.files.length})`} icon="image">
            <div className="grid grid-cols-3 gap-2">
              {r.files.map((f, i) => (
                <a key={i} href={fileUrl(f.path)} target="_blank" rel="noreferrer" className="group relative aspect-square overflow-hidden rounded-xl border border-gray-200 bg-gray-50">
                  <span className="absolute inset-0 flex items-center justify-center text-gray-300"><Icon name="image" className="h-6 w-6" /></span>
                  <img src={fileUrl(f.path)} alt={f.filename || `Photo ${i + 1}`} className="relative h-full w-full object-cover transition group-hover:scale-105"
                    onError={(e) => { e.currentTarget.style.display = 'none' }} />
                </a>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-gray-400">Click a photo to open it full size.</p>
          </Section>
        )}

        <Section title="Timeline" icon="clock">
          <ol className="relative space-y-3 border-l border-gray-200 pl-5">
            {[...history].reverse().map((h, i) => (
              <li key={i} className="relative">
                <span className={`absolute -left-[25px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-white ${STATUS_DOT[h.status] || 'bg-gray-400'}`} />
                <p className="text-sm font-medium text-gray-900">{config.statuses[h.status]?.label || h.status}</p>
                <p className="text-xs text-gray-500">{fmtDateTime(h.at)} · {h.byName || 'Admin'}</p>
                {h.note && <p className="mt-0.5 text-sm text-gray-600">{h.note}</p>}
              </li>
            ))}
          </ol>
        </Section>
      </>
    )
  },
  csv: {
    header: ['Ticket', 'Date', 'Order', 'Customer', 'Email', 'Phone', 'Problem', 'Description', 'Wants', 'Priority', 'Status', 'Handled by', 'Resolved on', 'Notes'],
    row: (r) => [r.ticketNumber, fmtDateTime(r.createdAt), r.orderNumber, personName(customer(r)), customer(r).email, customer(r).phone, TYPES[r.type]?.label, r.description, r.resolution, PRIORITY[r.priority || 'normal'].label, config.statuses[r.status]?.label, personName(r.assignedTo), r.resolvedAt ? fmtDateTime(r.resolvedAt) : '', r.adminNotes]
  }
}

const AdminIssues = () => <RequestInbox config={config} />

export default AdminIssues
