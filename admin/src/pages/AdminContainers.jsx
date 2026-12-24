import React, { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { useLocation } from 'react-router-dom'
import { getAllContainers, deleteContainer, updateContainerStatus } from '../services/containerApi'
import CreateContainerModal from '../components/CreateContainerModal'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'
import {
  BRAND, CONTROL, Icon, Modal, Drawer, ConfirmDialog, Button, IconButton, StatusPill, Progress, StatusStepper,
  PageHeader, StagePipeline, Card, InfoRow, EmptyState, TableSkeleton, ErrorBanner, useNotice, useDebounced, formatDate, YEARS
} from '../components/ops/OpsUI'

const CONTAINER_STATUSES = [
  { value: 'Goods Under Stuffing', label: 'Goods Under Stuffing', short: 'Stuffing', tone: 'warn', icon: 'box', hint: 'Goods being loaded at origin' },
  { value: 'Container Loaded', label: 'Container Loaded', short: 'Loaded', tone: 'active', icon: 'anchor', hint: 'Sealed and ready at port of loading' },
  { value: 'Under Shipment', label: 'Under Shipment', short: 'In transit', tone: 'ship', icon: 'ship', hint: 'On the vessel / flight' },
  { value: 'Arrival Port Added', label: 'Arrival Port Added', short: 'At POD', tone: 'early', icon: 'pin', hint: 'Arrived at port of discharge' },
  { value: 'Custom Clearance', label: 'Custom Clearance', short: 'Customs', tone: 'early', icon: 'stamp', hint: 'Clearing customs' },
  { value: 'Under Transportation', label: 'Under Transportation', short: 'Out for delivery', tone: 'ship', icon: 'truck', hint: 'Trucking to the buyer' },
  { value: 'Completed', label: 'Completed', short: 'Delivered', tone: 'done', icon: 'checkCircle', hint: 'Delivered to the buyer' }
]
const STATUS_BY_VALUE = Object.fromEntries(CONTAINER_STATUSES.map((s, i) => [s.value, { ...s, index: i }]))
const statusOf = (v) => STATUS_BY_VALUE[v] || { value: v, label: v || 'Unknown', tone: 'neutral', index: 0 }

const STAGES = [
  { id: 'all', label: 'All containers', icon: 'box', statuses: null },
  { id: 'pol', label: 'At port of loading', icon: 'anchor', statuses: ['Goods Under Stuffing', 'Container Loaded'] },
  { id: 'transit', label: 'In transit', icon: 'ship', statuses: ['Under Shipment'] },
  { id: 'pod', label: 'At port of discharge', icon: 'pin', statuses: ['Arrival Port Added'] },
  { id: 'clearance', label: 'Customs clearance', icon: 'stamp', statuses: ['Custom Clearance'] },
  { id: 'delivery', label: 'Out for delivery', icon: 'truck', statuses: ['Under Transportation'] },
  { id: 'delivered', label: 'Delivered', icon: 'checkCircle', statuses: ['Completed'] }
]

const containerNo = (c) => c.containerNo || c.containerNumber || ''
const shipperCount = (c) => c.noOfShippers || c.shippers?.length || 0
const TONE_DOT = { neutral: 'bg-gray-300', early: 'bg-sky-400', active: 'bg-orange-500', warn: 'bg-amber-400', ship: 'bg-violet-400', done: 'bg-emerald-500' }
const TONE_BORDER = { neutral: 'border-l-gray-300', early: 'border-l-sky-400', active: 'border-l-orange-500', warn: 'border-l-amber-400', ship: 'border-l-violet-400', done: 'border-l-emerald-500' }
const daysUntil = (d) => {
  if (!d) return null
  const ms = new Date(d).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)
  return Math.round(ms / 864e5)
}

// ETA hint: "in 5 days", "today", "3 days late"
const EtaHint = ({ eta, done }) => {
  const n = daysUntil(eta)
  if (n == null || done) return null
  if (n === 0) return <span className="text-[11px] font-semibold text-orange-600">Arrives today</span>
  if (n > 0) return <span className="text-[11px] text-gray-400">in {n} day{n === 1 ? '' : 's'}</span>
  return <span className="text-[11px] font-semibold text-red-600">{-n} day{n === -1 ? '' : 's'} past ETA</span>
}

const Route = ({ c, compact }) => {
  const from = c.pol || c.origin
  const to = c.pod || c.destination
  return (
    <div className={`flex items-center gap-2 ${compact ? '' : 'min-w-[13rem]'}`}>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-gray-800" title={from}>{from || '—'}</p>
        <p className="text-[11px] text-gray-400">ETD {formatDate(c.etd, 'TBD')}</p>
      </div>
      <div className="flex flex-1 items-center text-gray-300" aria-hidden="true">
        <span className="h-px flex-1 border-t border-dashed border-gray-300" />
        <Icon name={c.shippingType === 'Air' ? 'arrowRight' : 'ship'} className="mx-1 h-3.5 w-3.5 text-[#F41703]" />
        <span className="h-px flex-1 border-t border-dashed border-gray-300" />
      </div>
      <div className="min-w-0 text-right">
        <p className="truncate text-sm font-semibold text-gray-800" title={to}>{to || '—'}</p>
        <p className="text-[11px] text-gray-400">ETA {formatDate(c.eta, 'TBD')}</p>
      </div>
    </div>
  )
}

const AdminContainers = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const location = useLocation()
  const [notify, noticeNode] = useNotice()
  const [containers, setContainers] = useState([])
  const [allContainers, setAllContainers] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reloadKey, setReloadKey] = useState(0)
  const [showModal, setShowModal] = useState(false)
  const [showStatusModal, setShowStatusModal] = useState(false)
  const [selectedContainer, setSelectedContainer] = useState(null)
  const [viewContainer, setViewContainer] = useState(null)
  const [containerToDelete, setContainerToDelete] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [savingStatus, setSavingStatus] = useState(false)
  const [newStatus, setNewStatus] = useState('')
  const [blNoFilter, setBlNoFilter] = useState('')
  const [containerNoFilter, setContainerNoFilter] = useState('')
  const [shipperFilter, setShipperFilter] = useState('')
  const [buyerFilter, setBuyerFilter] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [yearFilter, setYearFilter] = useState('')
  const [stageFilter, setStageFilter] = useState('all')
  const [stageCounts, setStageCounts] = useState({})
  const [showBanner, setShowBanner] = useState(true)

  // Text filters wait until typing stops
  const textKey = useDebounced(JSON.stringify({ blNoFilter, containerNoFilter, shipperFilter, buyerFilter }))
  const text = useMemo(() => JSON.parse(textKey), [textKey])

  useEffect(() => {
    // Links from the dashboard
    if (location.state?.fromDashboard) {
      if (location.state.statusFilter === 'active') setStatusFilter('active')
      else if (location.state.statusFilter === 'completed') setStatusFilter('Completed')
    }
  }, [location.state])

  useEffect(() => { fetchStageCounts() }, [reloadKey]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { fetchContainers() }, [text, statusFilter, yearFilter, stageFilter, reloadKey]) // eslint-disable-line react-hooks/exhaustive-deps

  const refresh = () => setReloadKey((k) => k + 1)

  const fetchStageCounts = async () => {
    try {
      const result = await getAllContainers()
      if (result.success) {
        const counts = { all: result.containers.length }
        STAGES.forEach((stage) => {
          if (stage.statuses) counts[stage.id] = result.containers.filter((c) => stage.statuses.includes(c.currentStatus)).length
        })
        setStageCounts(counts)
        setAllContainers(result.containers)
      }
    } catch (err) {
      console.error('Error fetching stage counts:', err)
    }
  }

  const fetchContainers = async () => {
    try {
      setLoading(true)
      const params = {}
      if (text.blNoFilter) params.blNo = text.blNoFilter
      if (text.containerNoFilter) params.containerNo = text.containerNoFilter
      if (text.shipperFilter) params.shipper = text.shipperFilter
      if (text.buyerFilter) params.buyer = text.buyerFilter
      if (statusFilter && statusFilter !== 'active') params.status = statusFilter
      if (yearFilter) params.year = yearFilter

      const result = await getAllContainers(params)
      if (result.success) {
        let list = result.containers
        if (statusFilter === 'active') list = list.filter((c) => c.currentStatus !== 'Completed')
        else if (statusFilter) list = list.filter((c) => c.currentStatus === statusFilter)
        const stage = STAGES.find((s) => s.id === stageFilter)
        if (stage?.statuses) list = list.filter((c) => stage.statuses.includes(c.currentStatus))
        setContainers(list)
        setError('')
        setViewContainer((v) => (v ? result.containers.find((c) => c._id === v._id) || v : v))
      } else {
        setError(result.message || 'Could not load containers')
      }
    } catch (err) {
      console.error('Error fetching containers:', err)
      setError(err?.message || 'Could not load containers')
    } finally {
      setLoading(false)
    }
  }

  const openStatus = (c) => { setSelectedContainer(c); setNewStatus(c.currentStatus); setShowStatusModal(true) }
  const closeStatus = () => { setShowStatusModal(false); setSelectedContainer(null); setNewStatus('') }

  const handleUpdateStatus = async () => {
    const c = selectedContainer
    try {
      setSavingStatus(true)
      const result = await updateContainerStatus(c._id, newStatus)
      if (result.success) {
        closeStatus()
        notify(`${containerNo(c) || 'Container'} moved to “${statusOf(newStatus).short || newStatus}”`)
        refresh()
      } else {
        notify(result.message || 'Could not update the status', 'error')
      }
    } catch (err) {
      console.error('Error updating status:', err)
      notify(err?.message || 'Could not update the status', 'error')
    } finally {
      setSavingStatus(false)
    }
  }

  const confirmDelete = async () => {
    const c = containerToDelete
    try {
      setDeleting(true)
      const result = await deleteContainer(c._id)
      if (result.success) {
        notify(containerNo(c) ? `Container ${containerNo(c)} deleted` : 'Container deleted')
        if (viewContainer?._id === c._id) setViewContainer(null)
        setContainerToDelete(null)
        refresh()
      } else {
        notify(result.message || 'Could not delete the container', 'error')
      }
    } catch (err) {
      notify(err?.message || 'Could not delete the container', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const filtersOn = !!(blNoFilter || containerNoFilter || shipperFilter || buyerFilter || statusFilter || yearFilter || stageFilter !== 'all')
  const clearFilters = () => {
    setBlNoFilter(''); setContainerNoFilter(''); setShipperFilter(''); setBuyerFilter('')
    setStatusFilter(''); setYearFilter(''); setStageFilter('all')
  }

  const summary = useMemo(() => {
    const active = allContainers.filter((c) => c.currentStatus !== 'Completed')
    const arriving = active.filter((c) => { const n = daysUntil(c.eta); return n != null && n >= 0 && n <= 7 }).length
    const late = active.filter((c) => { const n = daysUntil(c.eta); return n != null && n < 0 && ['Goods Under Stuffing', 'Container Loaded', 'Under Shipment'].includes(c.currentStatus) }).length
    return { active: active.length, arriving, late }
  }, [allContainers])

  // List or board, remembered on this device
  const [view, setView] = useState(() => { try { return localStorage.getItem('admin_containers_view') === 'board' ? 'board' : 'list' } catch { return 'list' } })
  const setViewMode = (v) => { setView(v); try { localStorage.setItem('admin_containers_view', v) } catch { /* ignore */ } }

  const canEdit = perm('containers', 'edit')
  const canDelete = perm('containers', 'delete')

  const RowActions = ({ c }) => (
    <div className="flex items-center justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
      <IconButton icon="eye" label={`View ${containerNo(c) || 'container'}`} onClick={() => setViewContainer(c)} />
      {c.currentStatus !== 'Completed' && canEdit && (
        <button type="button" onClick={() => openStatus(c)}
          className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-2.5 text-xs font-semibold text-gray-700 transition hover:border-[#F41703]/40 hover:text-[#F41703]">
          <Icon name="refresh" className="h-3.5 w-3.5" /> Status
        </button>
      )}
      {canDelete && <IconButton icon="trash" tone="danger" label={`Delete ${containerNo(c) || 'container'}`} onClick={() => setContainerToDelete(c)} />}
    </div>
  )

  const FILTERS = [
    ['BL number', blNoFilter, setBlNoFilter, 'doc'],
    ['container number', containerNoFilter, setContainerNoFilter, 'box'],
    ['shipper / exporter', shipperFilter, setShipperFilter, 'factory'],
    ['buyer', buyerFilter, setBuyerFilter, 'user']
  ]

  return (
    <div className="space-y-5">
      {/* ---------- Header ---------- */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
          <h1 className="text-2xl font-bold text-gray-900">Containers</h1>
          <p className="text-sm text-gray-500">
            <b className="text-gray-700">{summary.active}</b> active shipments
            {summary.arriving > 0 && <> · <span className="font-medium text-orange-600">{summary.arriving} arriving within 7 days</span></>}
            {summary.late > 0 && <> · <span className="font-medium text-red-600">{summary.late} past ETA</span></>}
          </p>
        </div>
        {perm('containers', 'create') && (
          <button type="button" onClick={() => setShowModal(true)}
            className={`group inline-flex items-center gap-2 rounded-xl ${BRAND} px-4 py-2.5 text-sm font-semibold text-white shadow-md shadow-orange-500/25 transition hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/30`}>
            <Icon name="plus" className="h-4 w-4 transition-transform group-hover:rotate-90" /> Create container
          </button>
        )}
      </div>

      {showBanner && (location.state?.fromOrder || location.state?.fromDashboard) && (
        <div className="flex items-start gap-3 rounded-xl border border-violet-200 bg-violet-50 px-4 py-3 text-sm text-violet-800">
          <Icon name={location.state?.fromOrder ? 'ship' : 'filter'} className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <span className="flex-1">
            {location.state?.fromOrder
              ? 'The order is now at “Transportation to Shipping Port/Airport”. Create a container or add it to an existing one.'
              : location.state.statusFilter === 'active' ? 'Showing active shipments from the dashboard.'
              : location.state.statusFilter === 'completed' ? 'Showing delivered containers from the dashboard.' : 'Showing all containers from the dashboard.'}
          </span>
          {location.state?.fromOrder && perm('containers', 'create') && <button type="button" onClick={() => setShowModal(true)} className="font-semibold underline">Create container</button>}
          <button type="button" onClick={() => { setShowBanner(false); if (location.state?.fromDashboard) setStatusFilter('') }} aria-label="Dismiss" className="opacity-60 hover:opacity-100"><Icon name="close" className="h-4 w-4" /></button>
        </div>
      )}

      {/* ---------- Pipeline ---------- */}
      <section className="rounded-2xl border border-gray-100 bg-white p-4 shadow-sm">
        <div className="mb-3 flex items-center justify-between px-1">
          <h2 className="text-sm font-bold text-gray-900">Shipment pipeline</h2>
          {stageFilter !== 'all' && <button type="button" onClick={() => setStageFilter('all')} className="text-xs font-semibold text-[#F41703] hover:underline">Show all stages</button>}
        </div>
        <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
          <ol className="flex min-w-[860px] items-stretch">
            {STAGES.map((s, i) => {
              const on = stageFilter === s.id
              const count = stageCounts[s.id]
              return (
                <li key={s.id} className={`flex items-center ${i === 0 ? '' : 'flex-1'}`}>
                  <button type="button" onClick={() => setStageFilter(s.id)} aria-pressed={on}
                    className={`group flex ${i === 0 ? 'w-28' : 'min-w-0 flex-1'} flex-col items-center rounded-2xl px-2 py-3 text-center transition ${on ? 'bg-orange-50 ring-2 ring-[#F41703]/50' : 'hover:bg-gray-50'}`}>
                    <span className={`relative flex h-12 w-12 items-center justify-center rounded-2xl transition duration-200 group-hover:scale-105 ${
                      on ? `${BRAND} text-white shadow-lg shadow-orange-500/30` : s.id === 'delivered' ? 'bg-emerald-50 text-emerald-600' : s.id === 'all' ? 'bg-gray-900 text-white' : 'bg-orange-50 text-[#F41703]'
                    }`}>
                      <Icon name={s.icon} className="h-5 w-5" />
                      <span className={`absolute -right-2 -top-2 flex h-6 min-w-6 items-center justify-center rounded-full px-1.5 text-[11px] font-bold tabular-nums shadow ring-2 ring-white ${on ? 'bg-gray-900 text-white' : count ? 'bg-white text-gray-900' : 'bg-gray-100 text-gray-400'}`}>
                        {count ?? '–'}
                      </span>
                    </span>
                    <span className={`mt-2 text-xs font-semibold leading-tight ${on ? 'text-[#F41703]' : 'text-gray-600'}`}>{s.label}</span>
                  </button>
                  {i > 0 && i < STAGES.length - 1 && (
                    <span className="flex w-5 flex-shrink-0 items-center text-gray-300" aria-hidden="true">
                      <svg viewBox="0 0 24 8" className="h-2 w-5"><path d="M0 4h18m-4-3 4 3-4 3" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </span>
                  )}
                  {i === 0 && <span className="mx-2 h-10 w-px bg-gray-200" aria-hidden="true" />}
                </li>
              )
            })}
          </ol>
        </div>
      </section>

      {/* ---------- Toolbar ---------- */}
      <div className="space-y-3">
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {FILTERS.map(([label, value, set, icon]) => (
            <div key={label} className="relative">
              <span className="pointer-events-none absolute inset-y-0 left-3.5 flex items-center text-gray-400"><Icon name={icon} /></span>
              <input type="search" value={value} onChange={(e) => set(e.target.value)} placeholder={`Search ${label}…`} aria-label={`Search by ${label}`}
                className={`${CONTROL} h-11 rounded-xl pl-10 shadow-sm`} />
            </div>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <div className="w-full sm:w-60">
            <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} aria-label="Filter by status" className={`${CONTROL} h-11 rounded-xl shadow-sm`}>
              <option value="">All statuses</option>
              <option value="active">Active (not delivered)</option>
              {CONTAINER_STATUSES.map((s) => <option key={s.value} value={s.value}>{s.label}</option>)}
            </select>
          </div>
          <div className="w-[calc(50%-0.375rem)] sm:w-36">
            <select value={yearFilter} onChange={(e) => setYearFilter(e.target.value)} aria-label="Filter by year" className={`${CONTROL} h-11 rounded-xl shadow-sm`}>
              <option value="">All years</option>
              {YEARS.map((y) => <option key={y} value={y}>{y}</option>)}
            </select>
          </div>
          <div className="flex h-11 rounded-xl border border-gray-200 bg-white p-1 shadow-sm" role="group" aria-label="View">
            {[['list', 'List', 'note'], ['board', 'Board', 'box']].map(([v, l, ic]) => (
              <button key={v} type="button" onClick={() => setViewMode(v)} aria-pressed={view === v}
                className={`inline-flex items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition ${view === v ? `${BRAND} text-white shadow-sm` : 'text-gray-500 hover:text-gray-800'}`}>
                <Icon name={ic} className="h-3.5 w-3.5" />{l}
              </button>
            ))}
          </div>
          <div className="ml-auto flex items-center gap-3 text-xs text-gray-500">
            <span>Showing <b className="text-gray-800">{containers.length}</b> {containers.length === 1 ? 'container' : 'containers'}{stageFilter !== 'all' && <> in <b className="text-gray-800">{STAGES.find((s) => s.id === stageFilter)?.label}</b></>}</span>
            {filtersOn && <button type="button" onClick={clearFilters} className="inline-flex items-center gap-1 font-semibold text-[#F41703] hover:underline"><Icon name="close" className="h-3.5 w-3.5" /> Clear filters</button>}
          </div>
        </div>
      </div>

      {error && <ErrorBanner message={error} onRetry={refresh} />}

      {/* ---------- Containers ---------- */}
      {loading && containers.length === 0 ? (
        <div className="space-y-3">
          {[0, 1, 2, 3].map((i) => <div key={i} className="h-24 animate-pulse rounded-2xl border border-gray-100 bg-white" />)}
        </div>
      ) : containers.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-gray-200 bg-white">
          <EmptyState icon="ship" title={filtersOn ? 'No containers match these filters' : 'No containers yet'} text={filtersOn ? 'Try another search or clear the filters.' : 'Create a container to start tracking a shipment.'}>
            {filtersOn && <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>}
            {perm('containers', 'create') && <Button icon="plus" onClick={() => setShowModal(true)}>Create container</Button>}
          </EmptyState>
        </div>
      ) : view === 'board' ? (
        /* ----- Board ----- */
        <div className={`overflow-x-auto pb-3 [scrollbar-width:thin] ${loading ? 'opacity-60' : ''}`}>
          <div className="flex min-w-max gap-4">
            {STAGES.filter((s) => s.statuses).map((col) => {
              const list = containers.filter((c) => col.statuses.includes(c.currentStatus))
              const tone = statusOf(col.statuses[col.statuses.length - 1]).tone
              return (
                <div key={col.id} className="flex w-72 flex-shrink-0 flex-col rounded-2xl border border-gray-100 bg-gray-100/60">
                  <div className="flex items-center gap-2 px-4 pb-2 pt-3">
                    <span className={`h-2.5 w-2.5 rounded-full ${TONE_DOT[tone]}`} />
                    <h3 className="flex-1 text-sm font-bold text-gray-800">{col.label}</h3>
                    <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-gray-600 shadow-sm">{list.length}</span>
                  </div>
                  <div className="flex-1 space-y-2.5 px-2.5 pb-3 pt-1">
                    {list.length === 0 && <p className="rounded-xl border border-dashed border-gray-200 px-3 py-6 text-center text-xs text-gray-400">No containers</p>}
                    {list.map((c) => {
                      const st = statusOf(c.currentStatus)
                      const done = c.currentStatus === 'Completed'
                      return (
                        <button key={c._id} type="button" onClick={() => setViewContainer(c)}
                          className={`group w-full rounded-xl border-l-4 bg-white p-3.5 text-left shadow-sm ring-1 ring-gray-100 transition hover:-translate-y-0.5 hover:shadow-md ${TONE_BORDER[st.tone]}`}>
                          <div className="flex items-start justify-between gap-2">
                            <p className="font-mono text-[13px] font-bold text-gray-900 group-hover:text-[#F41703]">{containerNo(c) || 'No number'}</p>
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-gray-500"><Icon name="users" className="h-3 w-3" />{shipperCount(c)}</span>
                          </div>
                          <p className="mt-0.5 truncate text-xs text-gray-500">{[c.blNo && `BL ${c.blNo}`, c.vesselName].filter(Boolean).join(' · ') || 'No BL yet'}</p>
                          <p className="mt-2.5 flex items-center gap-1.5 text-xs font-semibold text-gray-700">
                            <span className="truncate">{c.pol || c.origin || '—'}</span>
                            <Icon name="arrowRight" className="h-3 w-3 flex-shrink-0 text-[#F41703]" />
                            <span className="truncate">{c.pod || c.destination || '—'}</span>
                          </p>
                          <div className="mt-1.5 flex items-center justify-between text-[11px] text-gray-400">
                            <span>ETA {formatDate(c.eta, 'TBD')}</span>
                            <EtaHint eta={c.eta} done={done} />
                          </div>
                          {col.statuses.length > 1 && <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide text-gray-400">{st.short || st.label}</p>}
                        </button>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      ) : (
        /* ----- List ----- */
        <div className={`space-y-3 ${loading ? 'opacity-60' : ''}`}>
          <div className="hidden grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,2fr)_4.5rem_minmax(0,1fr)_auto] gap-4 px-5 text-[11px] font-semibold uppercase tracking-wider text-gray-400 xl:grid">
            <span>Container</span><span>Vessel</span><span>Route</span><span className="text-center">Shippers</span><span>Status</span><span className="w-[7.5rem] text-right">Actions</span>
          </div>
          {containers.map((c) => {
            const st = statusOf(c.currentStatus)
            const done = c.currentStatus === 'Completed'
            return (
              <article key={c._id} onClick={() => setViewContainer(c)}
                className="group relative cursor-pointer overflow-hidden rounded-2xl border border-gray-100 bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-orange-200 hover:shadow-[0_12px_28px_-14px_rgba(249,115,22,0.35)]">
                <span className={`absolute inset-y-0 left-0 w-1 ${TONE_DOT[st.tone]}`} aria-hidden="true" />
                <div className="grid grid-cols-2 items-center gap-4 p-4 pl-5 sm:grid-cols-3 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,2fr)_4.5rem_minmax(0,1fr)_auto]">
                  <div className="flex min-w-0 items-center gap-3">
                    <span className={`flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${done ? 'bg-emerald-50 text-emerald-600' : 'bg-orange-50 text-[#F41703]'}`}><Icon name={c.shippingType === 'Air' ? 'arrowRight' : 'box'} className="h-5 w-5" /></span>
                    <div className="min-w-0">
                      <p className="truncate font-mono text-[13px] font-bold text-gray-900 group-hover:text-[#F41703]">{containerNo(c) || <span className="font-sans text-gray-400">No number</span>}</p>
                      <p className="truncate text-xs text-gray-500" onClick={(e) => c.blUrl && e.stopPropagation()}>
                        {c.blNo ? (c.blUrl ? <a href={c.blUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 hover:text-[#F41703]">BL {c.blNo}<Icon name="link" className="h-3 w-3" /></a> : <>BL {c.blNo}</>) : <span className="text-gray-300">No BL yet</span>}
                      </p>
                      <p className="truncate text-[11px] text-gray-400">{[c.sealNo && `Seal ${c.sealNo}`, c.shippingType].filter(Boolean).join(' · ')}</p>
                    </div>
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-800">{c.vesselName || '—'}</p>
                    <p className="truncate text-xs text-gray-400">{[c.voyageNo && `Voy. ${c.voyageNo}`, c.transitRoute && `via ${c.transitRoute}`].filter(Boolean).join(' · ')}</p>
                  </div>
                  <div className="col-span-2 min-w-0 rounded-xl bg-gray-50/80 px-3 py-2 sm:col-span-1">
                    <Route c={c} compact />
                    <div className="mt-0.5 text-right"><EtaHint eta={c.eta} done={done} /></div>
                  </div>
                  <div className="text-left xl:text-center">
                    <span className="inline-flex items-center gap-1 rounded-full bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-700"><Icon name="users" className="h-3.5 w-3.5" />{shipperCount(c)}</span>
                  </div>
                  <div className="min-w-0">
                    <StatusPill label={st.label} short={st.short} tone={st.tone} />
                    <div className="mt-2 flex gap-0.5" title={`Step ${st.index + 1} of ${CONTAINER_STATUSES.length}`}>
                      {CONTAINER_STATUSES.map((s, i) => (
                        <span key={s.value} className={`h-1 flex-1 rounded-full ${i < st.index ? 'bg-emerald-400' : i === st.index ? (done ? 'bg-emerald-500' : 'bg-[#F41703]') : 'bg-gray-200'}`} />
                      ))}
                    </div>
                  </div>
                  <div className="col-span-2 sm:col-span-3 xl:col-span-1 xl:w-[7.5rem]"><RowActions c={c} /></div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* ---------- Container details ---------- */}
      {viewContainer && (() => {
        const c = viewContainer
        const st = statusOf(c.currentStatus)
        const done = c.currentStatus === 'Completed'
        const history = [...(c.statusHistory || [])].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
        return (
          <Drawer
            title={containerNo(c) || 'Container'}
            subtitle={<div className="flex flex-wrap items-center gap-2 text-xs text-gray-500"><StatusPill label={st.label} short={st.short} tone={st.tone} />{c.blNo && <span>BL {c.blNo}</span>}<span>{c.shippingType || 'Sea'} freight</span></div>}
            onClose={() => setViewContainer(null)}
            actions={<>
              {canDelete && <Button variant="ghost" icon="trash" className="mr-auto text-red-600 hover:bg-red-50" onClick={() => setContainerToDelete(c)}>Delete</Button>}
              {canEdit && !done && <Button icon="refresh" onClick={() => openStatus(c)}>Update status</Button>}
            </>}
          >
            <div className="space-y-5">
              {/* Journey */}
              <Card>
                <Route c={c} />
                <div className="mt-2 text-right"><EtaHint eta={c.eta} done={done} /></div>
                <div className="mt-4 flex gap-1">
                  {CONTAINER_STATUSES.map((s, i) => (
                    <span key={s.value} title={s.label} className={`h-2 flex-1 rounded-full ${i < st.index ? 'bg-emerald-400' : i === st.index ? (done ? 'bg-emerald-500' : BRAND) : 'bg-gray-200'}`} />
                  ))}
                </div>
                <p className="mt-2 text-sm text-gray-600"><b className="text-gray-900">{st.label}</b>{st.hint && ` – ${st.hint}`}</p>
              </Card>

              <Card title="Shipment" icon="ship">
                <InfoRow label="Vessel">{c.vesselName}</InfoRow>
                <InfoRow label="Voyage">{c.voyageNo}</InfoRow>
                <InfoRow label="Bill of lading">{c.blNo && (c.blUrl ? <a href={c.blUrl} target="_blank" rel="noopener noreferrer" className="text-[#F41703] hover:underline">{c.blNo}</a> : c.blNo)}</InfoRow>
                <InfoRow label="Container no.">{containerNo(c)}</InfoRow>
                <InfoRow label="Seal no.">{c.sealNo}</InfoRow>
                <InfoRow label="Transit route">{c.transitRoute}</InfoRow>
                <InfoRow label="Port of loading">{c.pol || c.origin}</InfoRow>
                <InfoRow label="Departure (ETD)">{c.etd && formatDate(c.etd)}</InfoRow>
                <InfoRow label="Port of discharge">{c.pod || c.destination}</InfoRow>
                <InfoRow label="Arrival (ETA)">{c.eta && formatDate(c.eta)}</InfoRow>
              </Card>

              <Card title={`Shippers (${c.shippers?.length || 0})`} icon="users">
                {c.shippers?.length ? (
                  <div className="space-y-3">
                    {c.shippers.map((s, i) => (
                      <div key={s._id || i} className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="font-semibold text-gray-900">{s.name || `Shipper ${i + 1}`}</p>
                            <p className="text-xs text-gray-500">{[s.district, s.province, s.country].filter(Boolean).join(', ')}</p>
                          </div>
                          {s.invoiceNo && <span className="flex-shrink-0 rounded-md bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-600 ring-1 ring-gray-200">Inv. {s.invoiceNo}</span>}
                        </div>
                        {(s.descriptionOfGoods || s.quantity || s.weight) && (
                          <p className="mt-2 text-sm text-gray-700">{[s.descriptionOfGoods, s.quantity && `Qty ${s.quantity}`, s.weight && `${s.weight}`, s.packageType].filter(Boolean).join(' · ')}</p>
                        )}
                        {(s.contactPerson || s.contactNo) && <p className="mt-1 text-xs text-gray-500">{[s.contactPerson, s.contactNo].filter(Boolean).join(' · ')}</p>}
                        {(s.invoiceUrl || s.packingListUrl) && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {s.invoiceUrl && <a href={s.invoiceUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:border-[#F41703]/40 hover:text-[#F41703]"><Icon name="doc" className="h-3.5 w-3.5" />Invoice</a>}
                            {s.packingListUrl && <a href={s.packingListUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-gray-200 bg-white px-2.5 py-1 text-xs font-medium text-gray-700 hover:border-[#F41703]/40 hover:text-[#F41703]"><Icon name="doc" className="h-3.5 w-3.5" />Packing list</a>}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                ) : <p className="text-sm text-gray-500">No shipper details added.</p>}
              </Card>

              {c.goods?.length > 0 && (
                <Card title={`Orders in this container (${c.goods.length})`} icon="bag">
                  <div className="-mx-5 -my-5 divide-y divide-gray-100">
                    {c.goods.map((g, i) => (
                      <div key={g._id || i} className="flex items-center gap-3 px-5 py-3 text-sm">
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-medium text-gray-800">{g.productId?.productName || 'Product'}</p>
                          <p className="truncate text-xs text-gray-400">{[g.orderId?.orderNumber, [g.userId?.firstName, g.userId?.lastName].filter(Boolean).join(' ')].filter(Boolean).join(' · ')}</p>
                        </div>
                        <span className="font-semibold tabular-nums text-gray-900">{Number(g.quantity || 0).toLocaleString()} units</span>
                      </div>
                    ))}
                  </div>
                </Card>
              )}

              <Card title="Status history" icon="clock">
                {history.length ? (
                  <ol className="relative space-y-4 border-l border-gray-200 pl-5">
                    {history.map((h, i) => {
                      const hs = statusOf(h.status)
                      return (
                        <li key={h._id || i} className="relative">
                          <span className={`absolute -left-[1.6rem] top-0.5 flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white ${i === 0 ? BRAND : 'bg-gray-300'}`} />
                          <p className="text-sm font-semibold text-gray-900">{hs.label}</p>
                          <p className="text-xs text-gray-400">{h.createdAt ? new Date(h.createdAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : ''}{h.location && ` · ${h.location}`}</p>
                          {h.notes && <p className="mt-1 text-sm text-gray-600">{h.notes}</p>}
                        </li>
                      )
                    })}
                  </ol>
                ) : <p className="text-sm text-gray-500">No status changes recorded yet.</p>}
              </Card>
            </div>
          </Drawer>
        )
      })()}

      {showModal && createPortal(
        <div className="relative z-[1000]">
          <CreateContainerModal
            isOpen={showModal}
            onClose={() => setShowModal(false)}
            onSuccess={() => { setShowModal(false); notify('Container created'); refresh() }}
          />
        </div>,
        document.body
      )}

      {showStatusModal && selectedContainer && (
        <Modal title="Update container status" subtitle={[containerNo(selectedContainer), selectedContainer.blNo && `BL ${selectedContainer.blNo}`].filter(Boolean).join(' · ')} icon="refresh" onClose={closeStatus}
          footer={<>
            <Button variant="secondary" onClick={closeStatus}>Cancel</Button>
            <Button icon="check" disabled={savingStatus || newStatus === selectedContainer.currentStatus} onClick={handleUpdateStatus}>{savingStatus ? 'Saving…' : 'Update status'}</Button>
          </>}>
          <div className="p-5">
            <StatusStepper steps={CONTAINER_STATUSES} current={selectedContainer.currentStatus} value={newStatus} onChange={setNewStatus} disabled={savingStatus} />
          </div>
        </Modal>
      )}

      {containerToDelete && (
        <ConfirmDialog
          title="Delete container?"
          message={<>Container <b className="text-gray-900">{containerNo(containerToDelete) || '(no number)'}</b>{containerToDelete.blNo && <> on BL <b className="text-gray-900">{containerToDelete.blNo}</b></>} will be permanently deleted with its shipper details.</>}
          hint="This cannot be undone."
          confirmLabel="Delete container"
          busy={deleting}
          onConfirm={confirmDelete}
          onCancel={() => setContainerToDelete(null)}
        />
      )}

      {noticeNode}
    </div>
  )
}

export default AdminContainers
