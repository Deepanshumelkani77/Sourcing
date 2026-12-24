import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { getAllServices, deleteService, createService, updateService, updateServiceStatus } from '../services/serviceApi'
import ServiceForm from '../components/ServiceForm'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'

/* ---------------- small building blocks ---------------- */
const ICON = {
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  plus: 'M12 4v16m8-8H4',
  layers: 'M12 3l9 5-9 5-9-5 9-5zm-9 9l9 5 9-5M3 16l9 5 9-5',
  check: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  tick: 'M5 13l4 4L19 7',
  pause: 'M10 9v6m4-6v6m7-3a9 9 0 11-18 0 9 9 0 0118 0z',
  flag: 'M3 21V4m0 0h13l-2 4 2 4H3',
  edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z',
  trash: 'M19 7l-.9 12.1A2 2 0 0116.1 21H7.9a2 2 0 01-2-1.9L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  gift: 'M9 12h6m-6 4h6M5 8h14a1 1 0 011 1v10a2 2 0 01-2 2H6a2 2 0 01-2-2V9a1 1 0 011-1zm7-4v4',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  sort: 'M3 7h12M3 12h8m-8 5h4m10-9v12m0 0l-3-3m3 3l3-3',
  close: 'M6 18L18 6M6 6l12 12',
  alert: 'M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  chevron: 'M19 9l-7 7-7-7'
}
const Icon = ({ name, className = 'h-4 w-4' }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <path d={ICON[name]} />
  </svg>
)

const CONTROL = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15'
const formatDate = (date) => (date ? new Date(date).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
const num = (v) => (Number.isFinite(parseInt(v, 10)) ? parseInt(v, 10) : 0)

const StatusPill = ({ status }) => {
  const on = status !== 'inactive'
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold ring-1 ${on ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-gray-100 text-gray-600 ring-gray-200'}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-emerald-500' : 'bg-gray-400'}`} />
      {on ? 'Active' : 'Inactive'}
    </span>
  )
}

const StatusSwitch = ({ service, busy, onToggle }) => {
  const on = service.status !== 'inactive'
  return (
    <button type="button" role="switch" aria-checked={on} disabled={busy} onClick={() => onToggle(service)}
      title={on ? 'Shown on the website – click to hide' : 'Hidden – click to show on the website'}
      className="group inline-flex items-center gap-2 text-xs font-medium text-gray-600 disabled:opacity-60">
      <span className={`relative inline-flex h-5 w-9 flex-shrink-0 items-center rounded-full transition-colors ${on ? 'bg-emerald-500' : 'bg-gray-300 group-hover:bg-gray-400'}`}>
        <span className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${on ? 'translate-x-4' : 'translate-x-0.5'}`} />
      </span>
      {busy ? 'Saving…' : on ? 'Live' : 'Hidden'}
    </button>
  )
}

const Modal = ({ children, onClose, size = 'max-w-md' }) =>
  createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${size}`}>{children}</div>
    </div>,
    document.body
  )

// The API returns services grouped by phase; flatten them for filtering
const flatten = (result) => {
  const list = []
  ;(result?.phases || []).forEach((phase) => {
    ;(phase.services || []).forEach((service) => {
      list.push({
        ...service,
        _id: service._id || service.id,
        serviceId: service.serviceId || service.id,
        phaseId: phase.id,
        phaseName: phase.name,
        phaseNumber: phase.number,
        phaseTagline: phase.tagline
      })
    })
  })
  return list
}

/* ---------------- page ---------------- */
const AdminServices = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const canCreate = perm('services', 'create')
  const canEdit = perm('services', 'edit')
  const canDelete = perm('services', 'delete')

  const [services, setServices] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [searchTerm, setSearchTerm] = useState('')
  const [filterPhase, setFilterPhase] = useState('all')
  const [filterStatus, setFilterStatus] = useState('all')
  const [collapsed, setCollapsed] = useState({})
  const [showModal, setShowModal] = useState(false)
  const [editingService, setEditingService] = useState(null)
  const [serviceToDelete, setServiceToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [toggling, setToggling] = useState(null)
  const [notice, setNotice] = useState(null)

  // The server lists one status at a time (active by default), so load both
  useEffect(() => {
    let cancelled = false
    const run = async () => {
      setLoading(true)
      const [active, inactive] = await Promise.all([getAllServices({ status: 'active' }), getAllServices({ status: 'inactive' })])
      if (cancelled) return
      if (active.success) {
        const seen = new Set()
        const all = [...flatten(active), ...(inactive.success ? flatten(inactive) : [])].filter((s) => (seen.has(s._id) ? false : seen.add(s._id)))
        setServices(all)
        setError(inactive.success ? '' : 'Inactive services could not be loaded')
      } else {
        setError(active.message || 'Could not load services')
      }
      setLoading(false)
    }
    run()
    return () => { cancelled = true }
  }, [reloadKey])

  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), 3500)
    return () => clearTimeout(t)
  }, [notice])

  // Phases from every service (the filter keeps all options whatever is selected)
  const phases = useMemo(() => {
    const map = new Map()
    services.forEach((s) => {
      if (!map.has(s.phaseId)) map.set(s.phaseId, { id: s.phaseId, name: s.phaseName || s.phaseId, number: s.phaseNumber, tagline: s.phaseTagline, total: 0, active: 0 })
      const p = map.get(s.phaseId)
      p.total += 1
      if (s.status !== 'inactive') p.active += 1
    })
    return [...map.values()].sort((a, b) => num(a.number) - num(b.number))
  }, [services])

  const counts = useMemo(() => ({
    all: services.length,
    active: services.filter((s) => s.status !== 'inactive').length,
    inactive: services.filter((s) => s.status === 'inactive').length
  }), [services])

  const filtered = useMemo(() => {
    const q = searchTerm.trim().toLowerCase()
    return services
      .filter((s) => filterPhase === 'all' || s.phaseId === filterPhase)
      .filter((s) => filterStatus === 'all' || (filterStatus === 'inactive' ? s.status === 'inactive' : s.status !== 'inactive'))
      .filter((s) => !q || [s.title, s.description, s.phaseName, s.deliverable, ...(s.included || [])].some((x) => String(x || '').toLowerCase().includes(q)))
      .sort((a, b) => num(a.phaseNumber) - num(b.phaseNumber) || num(a.number) - num(b.number) || num(a.order) - num(b.order))
  }, [services, searchTerm, filterPhase, filterStatus])

  const groups = useMemo(() => phases.map((p) => ({ ...p, items: filtered.filter((s) => s.phaseId === p.id) })).filter((g) => g.items.length), [phases, filtered])

  const filtersOn = !!(searchTerm || filterPhase !== 'all' || filterStatus !== 'all')
  const clearFilters = () => { setSearchTerm(''); setFilterPhase('all'); setFilterStatus('all') }

  const openForm = (service = null) => { setEditingService(service); setShowModal(true) }
  const closeForm = () => { setShowModal(false); setEditingService(null) }

  const handleFormSubmit = async (serviceData) => {
    try {
      const result = editingService
        ? await updateService(editingService._id || editingService.id, serviceData)
        : await createService(serviceData)
      if (result.success) {
        setNotice({ type: 'success', text: editingService ? 'Service updated' : 'Service added' })
        closeForm()
        setReloadKey((k) => k + 1)
      } else {
        setNotice({ type: 'error', text: result.message || 'Could not save the service' })
      }
    } catch (err) {
      setNotice({ type: 'error', text: err.message || 'Could not save the service' })
    }
  }

  const handleStatusToggle = async (service) => {
    const newStatus = service.status === 'inactive' ? 'active' : 'inactive'
    setToggling(service._id)
    const result = await updateServiceStatus(service._id, newStatus)
    setToggling(null)
    if (result.success) {
      setServices((list) => list.map((s) => (s._id === service._id ? { ...s, status: newStatus } : s)))
      setNotice({ type: 'success', text: newStatus === 'active' ? `"${service.title}" is now shown on the website` : `"${service.title}" is hidden from the website` })
    } else {
      setNotice({ type: 'error', text: result.message || 'Could not change the status' })
    }
  }

  const confirmDelete = async () => {
    setDeleting(true)
    const result = await deleteService(serviceToDelete._id)
    setDeleting(false)
    if (result.success) {
      setServices((list) => list.filter((s) => s._id !== serviceToDelete._id))
      setNotice({ type: 'success', text: `"${serviceToDelete.title}" deleted` })
      setServiceToDelete(null)
    } else {
      setNotice({ type: 'error', text: result.message || 'Could not delete the service' })
    }
  }

  const STAT_CARDS = [
    { key: 'all', label: 'Total services', value: counts.all, icon: 'layers', tone: 'text-[#F41703] bg-red-50', onClick: () => setFilterStatus('all') },
    { key: 'active', label: 'Live on website', value: counts.active, icon: 'check', tone: 'text-emerald-600 bg-emerald-50', onClick: () => setFilterStatus('active') },
    { key: 'inactive', label: 'Hidden', value: counts.inactive, icon: 'pause', tone: 'text-gray-500 bg-gray-100', onClick: () => setFilterStatus('inactive') },
    { key: 'phases', label: 'Phases', value: phases.length, icon: 'flag', tone: 'text-orange-600 bg-orange-50', onClick: () => setFilterPhase('all') }
  ]

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Services</h1>
          <p className="mt-1 text-sm text-gray-500">The sourcing journey shown on the website – {counts.active} live services across {phases.length} phases.</p>
        </div>
        {canCreate && (
          <button type="button" onClick={() => openForm()}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#F41703] to-[#F97316] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-500/20 transition hover:shadow-lg hover:shadow-orange-500/30">
            <Icon name="plus" /> Add new service
          </button>
        )}
      </div>

      {/* Stats */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {STAT_CARDS.map((c) => {
          const on = c.key !== 'phases' && filterStatus === c.key
          return (
            <button key={c.key} type="button" onClick={c.onClick} aria-pressed={on}
              className={`flex items-center gap-3 rounded-2xl border bg-white p-4 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md ${on ? 'border-[#F41703]/40 ring-2 ring-[#F41703]/10' : 'border-gray-100'}`}>
              <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${c.tone}`}><Icon name={c.icon} className="h-5 w-5" /></span>
              <span className="min-w-0">
                <span className="block text-2xl font-bold leading-tight text-gray-900">{loading && !services.length ? '–' : c.value}</span>
                <span className="block truncate text-xs font-medium text-gray-500">{c.label}</span>
              </span>
            </button>
          )
        })}
      </div>

      {/* Toolbar */}
      <div className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 md:flex-row">
          <div className="relative flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name="search" /></span>
            <input type="search" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search services, included items or deliverables…" aria-label="Search services" className={`${CONTROL} pl-9`} />
          </div>
          <select value={filterPhase} onChange={(e) => setFilterPhase(e.target.value)} aria-label="Filter by phase" className={`${CONTROL} md:w-64`}>
            <option value="all">All phases</option>
            {phases.map((p) => <option key={p.id} value={p.id}>{p.number ? `Phase ${p.number} · ` : ''}{p.name}</option>)}
          </select>
        </div>
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-gray-100 pt-3">
          <div className="flex flex-wrap gap-1.5">
            {[['all', 'All'], ['active', 'Live'], ['inactive', 'Hidden']].map(([k, label]) => (
              <button key={k} type="button" onClick={() => setFilterStatus(k)} aria-pressed={filterStatus === k}
                className={`rounded-full px-3 py-1 text-xs font-semibold transition ${filterStatus === k ? 'bg-[#F41703] text-white shadow-sm' : 'bg-gray-50 text-gray-600 ring-1 ring-gray-200 hover:bg-gray-100'}`}>
                {label} <span className={filterStatus === k ? 'text-white/80' : 'text-gray-400'}>{counts[k]}</span>
              </button>
            ))}
          </div>
          <p className="text-xs text-gray-500">
            Showing <b className="text-gray-800">{filtered.length}</b> of {services.length} services
            {filtersOn && <button type="button" onClick={clearFilters} className="ml-2 font-semibold text-[#F41703] hover:underline">Clear filters</button>}
          </p>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
          <Icon name="alert" className="h-5 w-5 flex-shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => setReloadKey((k) => k + 1)} className="font-semibold underline">Retry</button>
        </div>
      )}

      {/* Content */}
      {loading && !services.length ? (
        <div className="space-y-4">
          {[0, 1].map((g) => (
            <div key={g} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
              <div className="h-5 w-48 animate-pulse rounded bg-gray-100" />
              <div className="mt-4 grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                {[0, 1, 2].map((i) => <div key={i} className="h-44 animate-pulse rounded-xl bg-gray-50" />)}
              </div>
            </div>
          ))}
        </div>
      ) : groups.length === 0 ? (
        <div className="flex flex-col items-center rounded-2xl border border-dashed border-gray-200 bg-white px-6 py-16 text-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#F41703]"><Icon name="layers" className="h-7 w-7" /></span>
          <h3 className="mt-4 text-base font-semibold text-gray-900">{filtersOn ? 'No services match these filters' : 'No services yet'}</h3>
          <p className="mt-1 max-w-sm text-sm text-gray-500">{filtersOn ? 'Try another search or clear the filters.' : 'Add the first service of your sourcing journey.'}</p>
          <div className="mt-5 flex gap-2">
            {filtersOn && <button type="button" onClick={clearFilters} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Clear filters</button>}
            {canCreate && <button type="button" onClick={() => openForm()} className="rounded-lg bg-gradient-to-r from-[#F41703] to-[#F97316] px-4 py-2 text-sm font-semibold text-white">Add service</button>}
          </div>
        </div>
      ) : (
        <div className={`space-y-5 transition-opacity ${loading ? 'opacity-60' : ''}`}>
          {groups.map((g) => {
            const isClosed = !!collapsed[g.id]
            return (
              <section key={g.id} className="overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm">
                <button type="button" onClick={() => setCollapsed((c) => ({ ...c, [g.id]: !c[g.id] }))} aria-expanded={!isClosed}
                  className="flex w-full items-center gap-4 border-b border-gray-100 bg-gradient-to-r from-orange-50/70 via-white to-white px-5 py-4 text-left">
                  <span className="flex h-11 w-11 flex-shrink-0 flex-col items-center justify-center rounded-xl bg-gradient-to-br from-[#F41703] to-[#F97316] text-white shadow-sm shadow-orange-500/20">
                    <span className="text-[9px] font-semibold uppercase leading-none opacity-80">Phase</span>
                    <span className="text-base font-bold leading-tight">{g.number || '–'}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-base font-bold text-gray-900">{g.name}</span>
                    {g.tagline && <span className="block truncate text-xs text-gray-500">{g.tagline}</span>}
                  </span>
                  <span className="hidden text-right text-xs text-gray-500 sm:block">
                    <b className="text-gray-800">{g.items.length}</b> service{g.items.length === 1 ? '' : 's'}
                    <span className="block">{g.active} live</span>
                  </span>
                  <span className={`text-gray-400 transition-transform ${isClosed ? '-rotate-90' : ''}`}><Icon name="chevron" className="h-5 w-5" /></span>
                </button>

                {!isClosed && (
                  <div className="grid gap-5 bg-[#f1ece6] p-5 md:grid-cols-2 xl:grid-cols-3">
                    {g.items.map((service) => {
                      const hidden = service.status === 'inactive'
                      const included = (service.included || []).filter(Boolean)
                      return (
                        <article key={service._id} className={`group relative flex flex-col overflow-hidden rounded-xl border bg-white p-4 pt-5 shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition duration-200 hover:-translate-y-1 hover:shadow-[0_10px_24px_rgba(249,115,22,0.15)] ${hidden ? 'border-dashed border-gray-300' : 'border-gray-200/80 hover:border-orange-300'}`}>
                          <span aria-hidden="true" className={`absolute inset-x-0 top-0 h-1 ${hidden ? 'bg-gray-200' : 'bg-gradient-to-r from-[#F41703] to-[#F97316]'}`} />
                          <div className="flex items-start gap-3">
                            <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-sm font-bold ${hidden ? 'bg-gray-200 text-gray-500' : 'bg-red-50 text-[#F41703] ring-1 ring-red-100'}`}>
                              {service.number || '•'}
                            </span>
                            <div className="min-w-0 flex-1">
                              <h3 className={`line-clamp-2 font-semibold leading-snug ${hidden ? 'text-gray-500' : 'text-gray-900'}`} title={service.title}>{service.title}</h3>
                              <div className="mt-1"><StatusPill status={service.status} /></div>
                            </div>
                          </div>

                          <p className="mt-3 line-clamp-2 text-sm text-gray-500">{service.description || 'No description yet.'}</p>

                          {included.length > 0 && (
                            <ul className="mt-3 space-y-1">
                              {included.slice(0, 3).map((item, i) => (
                                <li key={i} className="flex items-start gap-1.5 text-xs text-gray-600">
                                  <span className="mt-0.5 text-emerald-500"><Icon name="tick" className="h-3.5 w-3.5" /></span>
                                  <span className="line-clamp-1">{item}</span>
                                </li>
                              ))}
                              {included.length > 3 && <li className="pl-5 text-xs font-medium text-gray-400">+{included.length - 3} more included</li>}
                            </ul>
                          )}

                          {service.deliverable && (
                            <p className="mt-3 flex items-start gap-1.5 rounded-lg bg-orange-50/60 px-2.5 py-1.5 text-xs text-gray-700">
                              <span className="mt-0.5 text-orange-500"><Icon name="gift" className="h-3.5 w-3.5" /></span>
                              <span className="line-clamp-2"><b className="font-semibold">Deliverable:</b> {service.deliverable}</span>
                            </p>
                          )}

                          <div className="mb-4 mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-gray-400">
                            <span className="inline-flex items-center gap-1"><Icon name="calendar" className="h-3.5 w-3.5" />{formatDate(service.createdAt)}</span>
                            <span className="inline-flex items-center gap-1"><Icon name="sort" className="h-3.5 w-3.5" />Order {service.order || 0}</span>
                          </div>

                          <div className="mt-auto flex items-center justify-between gap-2 border-t border-gray-100 pt-3">
                            {canEdit ? <StatusSwitch service={service} busy={toggling === service._id} onToggle={handleStatusToggle} /> : <StatusPill status={service.status} />}
                            <div className="flex items-center gap-1.5">
                              {canEdit && (
                                <button type="button" onClick={() => openForm(service)} aria-label={`Edit ${service.title}`}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:border-[#F41703] hover:text-[#F41703]">
                                  <Icon name="edit" /> Edit
                                </button>
                              )}
                              {canDelete && (
                                <button type="button" onClick={() => setServiceToDelete(service)} aria-label={`Delete ${service.title}`} title="Delete"
                                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-400 transition hover:border-red-200 hover:bg-red-50 hover:text-red-600">
                                  <Icon name="trash" />
                                </button>
                              )}
                            </div>
                          </div>
                        </article>
                      )
                    })}
                  </div>
                )}
              </section>
            )
          })}
        </div>
      )}

      {/* Add / edit */}
      {showModal && (
        <Modal onClose={closeForm} size="max-w-4xl">
          <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
            <div>
              <h2 className="text-lg font-bold text-gray-900">{editingService ? 'Edit service' : 'Add new service'}</h2>
              <p className="text-xs text-gray-500">{editingService ? `${editingService.phaseName} · ${editingService.title}` : 'Add a step to the sourcing journey shown on the website.'}</p>
            </div>
            <button type="button" onClick={closeForm} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
          </div>
          <div className="flex-1 overflow-y-auto p-6">
            <ServiceForm service={editingService} onSubmit={handleFormSubmit} onCancel={closeForm} />
          </div>
        </Modal>
      )}

      {/* Delete */}
      {serviceToDelete && (
        <Modal onClose={() => !deleting && setServiceToDelete(null)}>
          <div className="p-6">
            <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600"><Icon name="trash" className="h-6 w-6" /></span>
            <h2 className="mt-4 text-lg font-bold text-gray-900">Delete service?</h2>
            <p className="mt-1 text-sm text-gray-600"><b className="text-gray-900">{serviceToDelete.title}</b> will be removed from {serviceToDelete.phaseName || 'its phase'} and the website. This cannot be undone.</p>
            <p className="mt-2 text-xs text-gray-500">To take it off the website temporarily, switch it to Hidden instead.</p>
          </div>
          <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-6 py-3">
            <button type="button" onClick={() => setServiceToDelete(null)} disabled={deleting} className="rounded-lg border border-gray-200 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">Cancel</button>
            <button type="button" onClick={confirmDelete} disabled={deleting} className="rounded-lg bg-red-600 px-4 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-60">{deleting ? 'Deleting…' : 'Delete service'}</button>
          </div>
        </Modal>
      )}

      {notice && createPortal(
        <div role="status" className={`fixed bottom-5 right-5 z-[1100] flex max-w-sm items-center gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${notice.type === 'error' ? 'bg-red-600 text-white' : 'bg-white text-gray-800 ring-1 ring-gray-200'}`}>
          {notice.type === 'error' ? <Icon name="alert" /> : <span className="text-emerald-600"><Icon name="check" /></span>}
          {notice.text}
        </div>,
        document.body
      )}
    </div>
  )
}

export default AdminServices
