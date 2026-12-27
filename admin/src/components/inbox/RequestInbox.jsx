// Shared inbox layout for website enquiries: contact submissions, product requests and service requests.
// Each page passes a config (endpoint, statuses, how to show and save a request); this file does the rest.
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../../config/axios'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import {
  BRAND, CONTROL, LABEL, Icon, Modal, Drawer, ConfirmDialog, Button, EmptyState, TableSkeleton,
  ErrorBanner, useNotice, useDebounced
} from '../ops/OpsUI'
import PhoneInput, { isValidPhone } from '../suppliers/PhoneInput'

/* ---------- helpers ---------- */
export const personName = (p) => (p ? [p.firstName, p.middleName, p.lastName].filter(Boolean).join(' ') || p.name || p.email || '' : '')
export const idOf = (v) => (v && typeof v === 'object' ? v._id : v) || ''
const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback

export const timeAgo = (d) => {
  if (!d) return ''
  const s = Math.max(0, (Date.now() - new Date(d).getTime()) / 1000)
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 86400 * 7) return `${Math.floor(s / 86400)}d ago`
  return new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}
export const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—')

const digits = (p) => String(p || '').replace(/\D/g, '')
const csvCell = (v) => { const s = String(v ?? ''); return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s }
export const downloadCsv = (name, header, rows) => {
  const blob = new Blob(['\uFEFF' + [header, ...rows].map((r) => r.map(csvCell).join(',')).join('\n')], { type: 'text/csv;charset=utf-8' })
  const a = document.createElement('a')
  a.href = URL.createObjectURL(blob)
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  URL.revokeObjectURL(a.href)
}

export const TONES = {
  blue: { pill: 'bg-blue-50 text-blue-700 ring-blue-600/20', dot: 'bg-blue-500', bar: 'bg-blue-500' },
  amber: { pill: 'bg-amber-50 text-amber-700 ring-amber-600/20', dot: 'bg-amber-500', bar: 'bg-amber-400' },
  violet: { pill: 'bg-violet-50 text-violet-700 ring-violet-600/20', dot: 'bg-violet-500', bar: 'bg-violet-500' },
  indigo: { pill: 'bg-indigo-50 text-indigo-700 ring-indigo-600/20', dot: 'bg-indigo-500', bar: 'bg-indigo-500' },
  green: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20', dot: 'bg-emerald-500', bar: 'bg-emerald-500' },
  red: { pill: 'bg-red-50 text-red-700 ring-red-600/20', dot: 'bg-red-500', bar: 'bg-red-500' },
  gray: { pill: 'bg-gray-100 text-gray-600 ring-gray-500/20', dot: 'bg-gray-400', bar: 'bg-gray-300' }
}

export const StatusBadge = ({ meta }) => {
  const t = TONES[meta?.tone] || TONES.gray
  return (
    <span className={`inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-medium ring-1 ring-inset ${t.pill}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${t.dot}`} />{meta?.label || '—'}
    </span>
  )
}

const AVATAR_TONES = ['from-rose-500 to-orange-400', 'from-sky-500 to-indigo-500', 'from-emerald-500 to-teal-400', 'from-violet-500 to-fuchsia-500', 'from-amber-500 to-orange-500']
export const Avatar = ({ name, size = 'h-9 w-9 text-xs' }) => {
  const parts = String(name || '?').trim().split(/\s+/)
  const ini = ((parts[0]?.[0] || '') + (parts.length > 1 ? parts[parts.length - 1][0] : '')).toUpperCase() || '?'
  const tone = AVATAR_TONES[[...String(name || '')].reduce((a, c) => a + c.charCodeAt(0), 0) % AVATAR_TONES.length]
  return <span className={`flex flex-shrink-0 items-center justify-center rounded-full bg-gradient-to-br font-semibold text-white ${tone} ${size}`}>{ini}</span>
}

export const StatCard = ({ label, value, hint, icon, tone = 'bg-red-50 text-[#F41703]', active, onClick }) => (
  <button type="button" onClick={onClick} disabled={!onClick}
    className={`group rounded-2xl border bg-white p-4 text-left shadow-sm transition ${onClick ? 'hover:-translate-y-0.5 hover:shadow-md' : 'cursor-default'} ${active ? 'border-[#F41703]/40 ring-2 ring-[#F41703]/15' : 'border-gray-100'}`}>
    <div className="flex items-start justify-between gap-2">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon name={icon} className="h-[18px] w-[18px]" /></span>
    </div>
    <p className="mt-1 text-2xl font-bold tabular-nums text-gray-900">{value ?? '—'}</p>
    {hint && <p className="mt-0.5 truncate text-xs text-gray-500">{hint}</p>}
  </button>
)

export const PageTitle = ({ icon, title, subtitle, crumb, actions }) => (
  <div className="flex flex-wrap items-center justify-between gap-4">
    <div className="flex min-w-0 items-center gap-3">
      <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-2xl text-white shadow-md shadow-orange-500/20 ${BRAND}`}><Icon name={icon} className="h-5 w-5" /></span>
      <div className="min-w-0">
        {crumb && <p className="text-xs font-medium text-gray-400">{crumb}</p>}
        <h1 className="text-xl font-bold text-gray-900 sm:text-2xl">{title}</h1>
        {subtitle && <p className="text-sm text-gray-500">{subtitle}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </div>
)

export const QuickContact = ({ email, phone, subject }) => {
  const wa = digits(phone)
  const items = [
    phone && { label: 'Call', icon: 'user', href: `tel:${String(phone).replace(/[^\d+]/g, '')}`, cls: 'text-sky-700 bg-sky-50 hover:bg-sky-100' },
    wa.length >= 8 && { label: 'WhatsApp', icon: 'note', href: `https://wa.me/${wa.length === 10 ? '91' + wa : wa}`, cls: 'text-emerald-700 bg-emerald-50 hover:bg-emerald-100', ext: true },
    email && { label: 'Email', icon: 'doc', href: `mailto:${email}${subject ? `?subject=${encodeURIComponent('Re: ' + subject)}` : ''}`, cls: 'text-violet-700 bg-violet-50 hover:bg-violet-100' }
  ].filter(Boolean)
  if (!items.length) return null
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((i) => (
        <a key={i.label} href={i.href} target={i.ext ? '_blank' : undefined} rel={i.ext ? 'noreferrer' : undefined}
          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${i.cls}`}>
          <Icon name={i.icon} className="h-3.5 w-3.5" />{i.label}
        </a>
      ))}
    </div>
  )
}

export const Section = ({ title, icon, children, action }) => (
  <section className="rounded-2xl border border-gray-100 bg-white shadow-sm">
    <div className="flex items-center gap-2 border-b border-gray-100 px-4 py-2.5">
      {icon && <span className="text-[#F41703]"><Icon name={icon} /></span>}
      <h4 className="flex-1 text-xs font-bold uppercase tracking-wider text-gray-500">{title}</h4>
      {action}
    </div>
    <div className="p-4">{children}</div>
  </section>
)

export const Field = ({ label, children, wide }) => (
  <div className={`py-1.5 ${wide ? 'sm:col-span-2' : ''}`}>
    <dt className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">{label}</dt>
    <dd className="mt-0.5 text-sm text-gray-800 [overflow-wrap:anywhere]">{children || <span className="text-gray-300">—</span>}</dd>
  </div>
)

/* ---------- convert to lead ---------- */
export const ConvertToLeadModal = ({ endpoint, item, phone: initialPhone, onClose, onDone }) => {
  const [phone, setPhone] = useState(initialPhone || '')
  const [askPhone, setAskPhone] = useState(!initialPhone)
  const [duplicate, setDuplicate] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const send = async (extra = {}) => {
    if (askPhone && (!digits(phone) || !isValidPhone(phone))) { setError('Enter a valid phone number — every lead needs one.'); return }
    setBusy(true); setError('')
    try {
      const res = await api.post(endpoint, { ...(askPhone ? { phone } : {}), ...extra })
      onDone(res.data)
    } catch (e) {
      const d = e?.response?.data || {}
      if (d.needPhone) { setAskPhone(true); setError('This request has no phone number. Add one to create the lead.') }
      else if (d.duplicate) setDuplicate(d.duplicate)
      else if (d.lead) onDone({ success: true, linked: true, lead: d.lead, already: true })
      else setError(errMsg(e, 'Could not create the lead'))
    } finally { setBusy(false) }
  }

  return (
    <Modal title="Convert to lead" subtitle={item} icon="arrowRight" onClose={() => !busy && onClose()} size="max-w-md"
      footer={duplicate ? (
        <>
          <Button variant="secondary" onClick={() => send({ force: true })} disabled={busy}>Create new anyway</Button>
          <Button onClick={() => send({ linkLeadId: duplicate._id })} disabled={busy} icon="link">{busy ? 'Linking…' : `Link to ${duplicate.leadNumber || 'this lead'}`}</Button>
        </>
      ) : (
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>Cancel</Button>
          <Button onClick={() => send()} disabled={busy} icon="check">{busy ? 'Creating…' : 'Create lead'}</Button>
        </>
      )}>
      <div className="space-y-4 p-6">
        {duplicate ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">A lead with this email or phone already exists</p>
            <p className="mt-1">{duplicate.leadNumber} · {duplicate.customerName}{duplicate.status ? ` · ${duplicate.status}` : ''}</p>
            <p className="mt-2 text-xs text-amber-800">Link this request to that lead to keep one record per customer, or create a separate lead.</p>
          </div>
        ) : (
          <p className="text-sm text-gray-600">A new lead will be created in the CRM with this customer's details and requirement, and linked to this request. Source is set to <b>Website</b>.</p>
        )}
        {askPhone && !duplicate && (
          <div>
            <label className={LABEL}>Phone number <span className="text-red-500">*</span></label>
            <PhoneInput value={phone} onChange={setPhone} defaultCountry="in" placeholder="Phone number" ariaLabel="Lead phone number" />
          </div>
        )}
        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
      </div>
    </Modal>
  )
}

export const LinkedLead = ({ lead }) => (
  <Link to={`/crm/leads?open=${idOf(lead)}`}
    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20 transition hover:bg-emerald-100">
    <Icon name="link" className="h-3.5 w-3.5" />Lead {lead.leadNumber || ''}{lead.status ? ` · ${lead.status}` : ''}
  </Link>
)

export const useEmployees = () => {
  const [employees, setEmployees] = useState([])
  useEffect(() => {
    api.get('/api/crm/employees?forAssignment=true').then((r) => setEmployees(r.data?.data || [])).catch(() => {})
  }, [])
  return employees
}

/* ---------- the inbox ---------- */
const RANGES = [{ v: '', l: 'Any time' }, { v: '1', l: 'Today' }, { v: '7', l: 'Last 7 days' }, { v: '30', l: 'Last 30 days' }, { v: '90', l: 'Last 90 days' }]

/*
 config: {
   module, title, subtitle, icon, crumb, csvName,
   endpoint, listKey, statuses: {key:{label,tone,hint}}, newStatus, openStatuses: [],
   leadKey, convertEndpoint(id), deleteEndpoint(id),
   name(r), sub(r), topic(r), topicSub(r), thumb(r), searchText(r),
   extraColumn?: {label, render(r)}, stats(items) => [...cards],
   toForm(r), validate(form), save(id, form) => promise<updated doc>,
   renderDetails(r), renderForm({form,set,r,canEdit}), phone(r), email(r), subject(r),
   csv: {header:[], row(r)}
 }
*/
const RequestInbox = ({ config: c }) => {
  const { user } = useAuth()
  const canEdit = can(user, c.module, 'edit')
  const canDelete = can(user, c.module, 'delete')
  const canConvert = canEdit && !!c.convertEndpoint && can(user, 'leads', 'create')
  const employees = useEmployees()
  const [notify, noticeNode] = useNotice()

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [tab, setTab] = useState('')
  const [search, setSearch] = useState('')
  const q = useDebounced(search, 250).trim().toLowerCase()
  const [range, setRange] = useState('')
  const [owner, setOwner] = useState('')
  const [leadFilter, setLeadFilter] = useState('')
  const [extraVal, setExtraVal] = useState('')
  const [sort, setSort] = useState('newest')
  const [page, setPage] = useState(1)
  const [openId, setOpenId] = useState(null)
  const PAGE = 15

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const res = await api.get(c.endpoint)
      setItems(res.data?.[c.listKey] || [])
      setError('')
    } catch (e) {
      setError(errMsg(e, 'Could not load requests'))
    } finally { setLoading(false) }
  }, [c.endpoint, c.listKey])
  useEffect(() => { load() }, [load])

  const replace = (doc) => setItems((list) => list.map((x) => (x._id === doc._id ? { ...x, ...doc } : x)))

  const counts = useMemo(() => {
    const m = { '': items.length, open: 0 }
    items.forEach((r) => { m[r.status] = (m[r.status] || 0) + 1; if (c.openStatuses.includes(r.status)) m.open++ })
    return m
  }, [items, c.openStatuses])

  const filtered = useMemo(() => {
    const since = range ? Date.now() - (range === '1' ? (Date.now() - new Date().setHours(0, 0, 0, 0)) : Number(range) * 86400000) : 0
    const list = items.filter((r) => {
      if (tab === 'open' ? !c.openStatuses.includes(r.status) : tab && r.status !== tab) return false
      if (since && new Date(r.createdAt).getTime() < since) return false
      if (owner === 'none' ? idOf(r.assignedTo) : owner === 'me' ? idOf(r.assignedTo) !== (user?._id || user?.id) : owner && idOf(r.assignedTo) !== owner) return false
      if (leadFilter === 'yes' && !r[c.leadKey]) return false
      if (leadFilter === 'no' && r[c.leadKey]) return false
      if (extraVal && c.extraFilter && !c.extraFilter.test(r, extraVal)) return false
      if (q && !c.searchText(r).toLowerCase().includes(q)) return false
      return true
    })
    const t = (r) => new Date(r.createdAt).getTime()
    if (sort === 'oldest') list.sort((a, b) => t(a) - t(b))
    else if (sort === 'name') list.sort((a, b) => c.name(a).localeCompare(c.name(b)))
    else if (c.extraSorts?.find((s) => s.v === sort)) list.sort(c.extraSorts.find((s) => s.v === sort).fn)
    else list.sort((a, b) => t(b) - t(a))
    return list
  }, [items, tab, range, owner, leadFilter, extraVal, q, sort, c, user])

  useEffect(() => { setPage(1) }, [tab, range, owner, leadFilter, extraVal, q, sort])
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE))
  const shown = filtered.slice((page - 1) * PAGE, page * PAGE)
  const hasFilters = !!(search || range || owner || leadFilter || extraVal)
  const open = items.find((x) => x._id === openId)

  const tabs = [
    { key: '', label: 'All' },
    ...(c.openStatuses.length > 1 ? [{ key: 'open', label: 'Open' }] : []),
    ...Object.entries(c.statuses).map(([k, v]) => ({ key: k, label: v.label, tone: v.tone }))
  ]

  const exportCsv = () => downloadCsv(c.csvName, c.csv.header, filtered.map(c.csv.row))

  return (
    <div className="space-y-5">
      {noticeNode}
      <PageTitle icon={c.icon} title={c.title} subtitle={c.subtitle} crumb={c.crumb}
        actions={<>
          <Button variant="secondary" icon="refresh" onClick={load} disabled={loading}>Refresh</Button>
          <Button icon="upload" onClick={exportCsv} disabled={!filtered.length}>Export CSV</Button>
        </>} />

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {c.stats(items, counts).map((s) => (
          <StatCard key={s.label} {...s} active={s.tab != null && tab === s.tab} onClick={s.tab != null ? () => setTab(tab === s.tab ? '' : s.tab) : undefined} />
        ))}
      </div>

      <div className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
        {/* status distribution */}
        {items.length > 0 && (
          <div className="flex h-1.5 w-full overflow-hidden bg-gray-100">
            {Object.entries(c.statuses).map(([k, v]) => counts[k] ? (
              <span key={k} title={`${v.label}: ${counts[k]}`} className={TONES[v.tone]?.bar} style={{ width: `${(counts[k] / items.length) * 100}%` }} />
            ) : null)}
          </div>
        )}
        <div className="flex gap-1 overflow-x-auto border-b border-gray-100 px-3">
          {tabs.map((t) => (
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
            <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={c.searchPlaceholder || 'Search name, email, company…'} className={`${CONTROL} pl-9`} aria-label="Search" />
          </div>
          <select value={range} onChange={(e) => setRange(e.target.value)} className={`${CONTROL} md:col-span-2`} aria-label="Date range">
            {RANGES.map((r) => <option key={r.v} value={r.v}>{r.l}</option>)}
          </select>
          {!c.noOwner && (
            <select value={owner} onChange={(e) => setOwner(e.target.value)} className={`${CONTROL} md:col-span-2`} aria-label="Handled by">
              <option value="">Anyone</option>
              <option value="me">Assigned to me</option>
              <option value="none">Unassigned</option>
              {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}</option>)}
            </select>
          )}
          {c.leadKey ? (
            <select value={leadFilter} onChange={(e) => setLeadFilter(e.target.value)} className={`${CONTROL} col-span-2 md:col-span-2`} aria-label="Lead">
              <option value="">Lead: any</option>
              <option value="yes">Converted to lead</option>
              <option value="no">Not a lead yet</option>
            </select>
          ) : c.extraFilter && (
            <select value={extraVal} onChange={(e) => setExtraVal(e.target.value)} className={`${CONTROL} ${c.noOwner ? 'md:col-span-4' : 'col-span-2 md:col-span-2'}`} aria-label={c.extraFilter.label}>
              <option value="">{c.extraFilter.label}: any</option>
              {c.extraFilter.options.map((o) => <option key={o.v} value={o.v}>{o.l}</option>)}
            </select>
          )}
          <div className="col-span-2 flex gap-2 md:col-span-2">
            <select value={sort} onChange={(e) => setSort(e.target.value)} className={CONTROL} aria-label="Sort">
              <option value="newest">Newest first</option>
              <option value="oldest">Oldest first</option>
              <option value="name">Name A–Z</option>
              {(c.extraSorts || []).map((s) => <option key={s.v} value={s.v}>{s.l}</option>)}
            </select>
            {hasFilters && (
              <button type="button" onClick={() => { setSearch(''); setRange(''); setOwner(''); setLeadFilter(''); setExtraVal('') }} className="whitespace-nowrap px-1 text-sm font-medium text-gray-500 hover:text-[#F41703]">Clear</button>
            )}
          </div>
        </div>

        {error ? (
          <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>
        ) : loading && !items.length ? (
          <TableSkeleton rows={6} cols={5} />
        ) : !filtered.length ? (
          <EmptyState icon={c.icon} title={items.length ? 'Nothing matches these filters' : c.emptyTitle} text={items.length ? 'Try another status tab or clear the filters.' : c.emptyText}>
            {hasFilters && <Button variant="secondary" onClick={() => { setSearch(''); setRange(''); setOwner(''); setLeadFilter(''); setExtraVal(''); setTab('') }}>Clear filters</Button>}
          </EmptyState>
        ) : (
          <div className={`overflow-x-auto ${loading ? 'opacity-60' : ''}`}>
            <table className="min-w-full text-sm">
              <thead className="bg-gray-50/80 text-left text-[11px] font-semibold uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-4 py-3">From</th>
                  <th className="px-4 py-3">{c.topicLabel}</th>
                  {c.extraColumn && <th className="hidden px-4 py-3 lg:table-cell">{c.extraColumn.label}</th>}
                  {!c.noOwner && <th className="hidden px-4 py-3 md:table-cell">Handled by</th>}
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3 text-right">Received</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {shown.map((r) => {
                  const isNew = r.status === c.newStatus
                  return (
                    <tr key={r._id} onClick={() => setOpenId(r._id)} data-row={r._id}
                      className={`cursor-pointer transition hover:bg-orange-50/40 ${isNew ? 'bg-blue-50/30' : ''}`}>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-3">
                          <div className="relative">
                            <Avatar name={c.name(r)} />
                            {isNew && <span className="absolute -right-0.5 -top-0.5 h-2.5 w-2.5 rounded-full bg-blue-500 ring-2 ring-white" title="New" />}
                          </div>
                          <div className="min-w-0">
                            <p className={`max-w-[200px] truncate text-gray-900 ${isNew ? 'font-bold' : 'font-medium'}`}>{c.name(r) || 'Unknown'}</p>
                            <p className="max-w-[200px] truncate text-xs text-gray-500">{c.sub(r)}</p>
                          </div>
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex items-center gap-2.5">
                          {c.thumb && c.thumb(r)}
                          <div className="min-w-0">
                            <p className="max-w-[280px] truncate font-medium text-gray-800">{c.topic(r)}</p>
                            <p className="max-w-[280px] truncate text-xs text-gray-500">{c.topicSub(r)}</p>
                          </div>
                        </div>
                      </td>
                      {c.extraColumn && <td className="hidden whitespace-nowrap px-4 py-3 text-gray-700 lg:table-cell">{c.extraColumn.render(r)}</td>}
                      {!c.noOwner && (
                        <td className="hidden whitespace-nowrap px-4 py-3 md:table-cell">
                          {r.assignedTo && typeof r.assignedTo === 'object'
                            ? <span className="inline-flex items-center gap-2 text-gray-700"><Avatar name={personName(r.assignedTo)} size="h-6 w-6 text-[10px]" />{personName(r.assignedTo)}</span>
                            : <span className="text-xs text-gray-400">Unassigned</span>}
                        </td>
                      )}
                      <td className="whitespace-nowrap px-4 py-3">
                        <div className="flex items-center gap-1.5">
                          <StatusBadge meta={c.statuses[r.status]} />
                          {c.leadKey && r[c.leadKey] && <span className="rounded bg-emerald-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-emerald-700" title={`Lead ${r[c.leadKey].leadNumber || ''}`}>Lead</span>}
                        </div>
                      </td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-gray-500" title={fmtDateTime(r.createdAt)}>{timeAgo(r.createdAt)}</td>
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

      {open && (
        <RequestDrawer key={open._id} c={c} r={open} employees={employees} canEdit={canEdit} canDelete={canDelete} canConvert={canConvert}
          notify={notify} onClose={() => setOpenId(null)} onUpdated={replace} onReload={load}
          onDeleted={() => { setItems((l) => l.filter((x) => x._id !== open._id)); setOpenId(null); notify('Request deleted') }} />
      )}
    </div>
  )
}

const RequestDrawer = ({ c, r, employees, canEdit, canDelete, canConvert, notify, onClose, onUpdated, onReload, onDeleted }) => {
  const base = useMemo(() => ({ ...c.toForm(r), ...(c.noOwner ? {} : { assignedTo: idOf(r.assignedTo) }) }), [c, r])
  const [form, setForm] = useState(base)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [converting, setConverting] = useState(false)
  const [confirmDel, setConfirmDel] = useState(false)
  const [deleting, setDeleting] = useState(false)
  useEffect(() => { setForm(base) }, [base])

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e && e.target ? e.target.value : e }))
  const dirty = JSON.stringify(form) !== JSON.stringify(base)
  const lead = c.leadKey ? r[c.leadKey] : null

  const save = async (override) => {
    const f = { ...form, ...override }
    const v = c.validate?.(f)
    if (v) { setError(v); return }
    setSaving(true); setError('')
    try {
      const doc = await c.save(r._id, c.noOwner ? f : { ...f, assignedTo: f.assignedTo || null })
      onUpdated(doc)
      notify('Changes saved')
    } catch (e) { setError(errMsg(e, 'Could not save')) } finally { setSaving(false) }
  }

  const remove = async () => {
    setDeleting(true)
    try { await api.delete(c.deleteEndpoint(r._id)); onDeleted() } catch (e) { notify(errMsg(e, 'Could not delete'), 'error'); setDeleting(false); setConfirmDel(false) }
  }

  const statusKeys = Object.keys(c.statuses)
  const nextStatus = c.next?.[r.status]

  return (
    <Drawer title={c.name(r) || 'Request'} onClose={onClose}
      subtitle={
        <div className="flex flex-wrap items-center gap-2 text-xs text-gray-500">
          <StatusBadge meta={c.statuses[r.status]} />
          <span>Received {fmtDateTime(r.createdAt)}</span>
          {r.handledAt && <span>· First handled {timeAgo(r.handledAt)}</span>}
        </div>
      }
      actions={(canEdit || canDelete) && (
        <div className="flex w-full items-center justify-between gap-2">
          {canDelete ? <Button variant="ghost" icon="trash" className="!text-red-600 hover:!bg-red-50" onClick={() => setConfirmDel(true)}>Delete</Button> : <span />}
          {canEdit && (
            <div className="flex gap-2">
              <Button variant="secondary" onClick={() => { setForm(base); setError('') }} disabled={!dirty || saving}>Discard</Button>
              <Button onClick={() => save()} disabled={!dirty || saving}>{saving ? 'Saving…' : 'Save changes'}</Button>
            </div>
          )}
        </div>
      )}>
      <div className="space-y-4">
        {/* contact card */}
        <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
          <div className="flex items-start gap-3">
            <Avatar name={c.name(r)} size="h-12 w-12 text-sm" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-base font-bold text-gray-900">{c.name(r)}</p>
              <p className="truncate text-sm text-gray-500">{c.sub(r)}</p>
              <div className="mt-1 space-y-0.5 text-sm">
                {c.email(r) && <a href={`mailto:${c.email(r)}`} className="block truncate text-[#F41703] hover:underline">{c.email(r)}</a>}
                {c.phone(r) && <a href={`tel:${String(c.phone(r)).replace(/[^\d+]/g, '')}`} className="block text-gray-700 hover:underline">{c.phone(r)}</a>}
              </div>
            </div>
          </div>
          {(c.email(r) || c.phone(r)) && (
            <div className="mt-3 border-t border-gray-100 pt-3"><QuickContact email={c.email(r)} phone={c.phone(r)} subject={c.subject?.(r)} /></div>
          )}
        </div>

        {/* next step + lead */}
        {((canEdit && (nextStatus || canConvert)) || lead) && (
          <div className="flex flex-wrap items-center gap-2 rounded-2xl border border-orange-100 bg-gradient-to-r from-orange-50/80 to-white p-3">
            {canEdit && nextStatus && (
              <Button icon="check" onClick={() => save({ status: nextStatus.to })} disabled={saving}>{nextStatus.label}</Button>
            )}
            {lead ? <LinkedLead lead={lead} /> : canConvert && (
              <Button variant="secondary" icon="arrowRight" onClick={() => setConverting(true)}>Convert to lead</Button>
            )}
          </div>
        )}

        {c.renderDetails(r)}

        <Section title="Handling" icon="cog">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className={LABEL}>Status</label>
              <select value={form.status} onChange={set('status')} disabled={!canEdit} className={CONTROL}>
                {statusKeys.map((k) => <option key={k} value={k}>{c.statuses[k].label}</option>)}
              </select>
              {c.statuses[form.status]?.hint && <p className="mt-1 text-[11px] text-gray-400">{c.statuses[form.status].hint}</p>}
            </div>
            {!c.noOwner && (
              <div>
                <label className={LABEL}>Handled by</label>
                <select value={form.assignedTo} onChange={set('assignedTo')} disabled={!canEdit} className={CONTROL}>
                  <option value="">Unassigned</option>
                  {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}</option>)}
                </select>
              </div>
            )}
            {c.renderForm?.({ form, set, r, canEdit })}
            <div className="sm:col-span-2">
              <label className={LABEL}>{c.notesLabel || 'Internal notes'}</label>
              <textarea rows={3} value={form[c.notesKey] || ''} onChange={set(c.notesKey)} disabled={!canEdit} maxLength={c.notesMax || 4000}
                className={`${CONTROL} resize-y`} placeholder={c.notesPlaceholder || 'Only your team sees this — calls made, what was promised, next step…'} />
              {c.notesHint && <p className="mt-1 text-[11px] text-gray-400">{c.notesHint}</p>}
            </div>
          </div>
          {error && <p className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}
        </Section>
      </div>

      {converting && (
        <ConvertToLeadModal endpoint={c.convertEndpoint(r._id)} item={c.name(r)} phone={c.phone(r)} onClose={() => setConverting(false)}
          onDone={(res) => {
            setConverting(false)
            notify(res.already ? 'Already linked to a lead' : res.linked ? `Linked to lead ${res.lead?.leadNumber || ''}` : `Lead ${res.lead?.leadNumber || ''} created`)
            if (res.lead) onUpdated({ _id: r._id, [c.leadKey]: res.lead })
            onReload()
          }} />
      )}
      {confirmDel && (
        <ConfirmDialog title={c.deleteTitle || "Delete this request?"} message={`${c.name(r)} — ${c.topic(r)}`} hint={c.deleteHint || "This can't be undone. A lead already created from it is kept."}
          busy={deleting} onConfirm={remove} onCancel={() => setConfirmDel(false)} />
      )}
    </Drawer>
  )
}

export default RequestInbox
