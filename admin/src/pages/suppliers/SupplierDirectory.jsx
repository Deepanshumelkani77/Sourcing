import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import { apiError, exportSuppliersCsv, getAssignees, getSupplierFilters, listSuppliers } from '../../services/supplierApi'
import { EVALUATION_RECOMMENDATIONS, PLAN_FILTER_OPTIONS, REGISTRATION_CHANNELS, SUBSCRIPTION_PLANS, SUPPLIER_STATUS, SUPPLIER_STATUS_ORDER, SUPPLIER_TYPE_OPTIONS, SUPPLIER_TYPES, effectivePlan, timeAgo, userName } from '../../utils/supplierConstants'
import {
  Avatar,
  Button,
  EmptyState,
  ErrorBanner,
  FilterChips,
  Pagination,
  Rating,
  SearchInput,
  Select,
  Spinner,
  SupplierStatusBadge,
  toast,
  useDebounce,
  useSupplierPerms
} from '../../components/suppliers/ui'

const LIMIT = 20
const SORT_OPTIONS = [
  { value: 'updated', label: 'Recently updated' },
  { value: 'newest', label: 'Newest first' },
  { value: 'name', label: 'Company name (A–Z)' },
  { value: 'rating', label: 'Highest rated' },
  { value: 'code', label: 'Supplier ID' },
  { value: 'plan', label: 'Plan (highest first)' }
]
const RATING_FILTER_OPTIONS = [
  { value: '4.5', label: '★ 4.5 & up (excellent)' },
  { value: '4', label: '★ 4 & up' },
  { value: '3', label: '★ 3 & up' },
  { value: '2', label: '★ 2 & up' }
]
const FILTER_KEYS = ['search', 'status', 'type', 'category', 'province', 'assignedTo', 'archived', 'channel', 'plan', 'minRating', 'sort', 'page']

const SupplierDirectory = () => {
  const { user } = useAuth()
  const perms = useSupplierPerms(user, can)
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()

  // Filters live in the URL so views can be bookmarked and shared
  const filters = useMemo(() => {
    const f = {}
    FILTER_KEYS.forEach((k) => (f[k] = params.get(k) || ''))
    f.page = Number(f.page) || 1
    f.sort = f.sort || 'updated'
    return f
  }, [params])

  const [searchText, setSearchText] = useState(filters.search)
  const debouncedSearch = useDebounce(searchText)
  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [statusCounts, setStatusCounts] = useState({})
  const [options, setOptions] = useState({ categories: [], provinces: [] })
  const [assignees, setAssignees] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [exporting, setExporting] = useState(false)

  const setFilter = useCallback(
    (patch) => {
      const next = new URLSearchParams(params)
      Object.entries(patch).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
      if (!('page' in patch)) next.delete('page')
      setParams(next, { replace: true })
    },
    [params, setParams]
  )

  useEffect(() => {
    if (debouncedSearch !== filters.search) setFilter({ search: debouncedSearch })
  }, [debouncedSearch]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    getSupplierFilters().then((r) => setOptions(r.data)).catch(() => {})
    getAssignees().then((r) => setAssignees(r.data || [])).catch(() => {})
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await listSuppliers({ ...filters, limit: LIMIT })
      setRows(res.data)
      setPagination(res.pagination)
      setStatusCounts(res.statusCounts || {})
    } catch (e) {
      setError(apiError(e, 'Failed to load suppliers'))
    } finally {
      setLoading(false)
    }
  }, [filters])

  useEffect(() => { load() }, [load])

  const handleExport = async () => {
    setExporting(true)
    try {
      const { page: _page, ...rest } = filters
      await exportSuppliersCsv(rest)
      toast('Export downloaded')
    } catch (e) {
      toast(apiError(e, 'Export failed'), 'error')
    } finally {
      setExporting(false)
    }
  }

  const activeFilterCount = ['type', 'category', 'province', 'assignedTo', 'archived', 'channel', 'plan', 'minRating'].filter((k) => filters[k]).length
  const statusChips = [
    { value: '', label: 'All', count: statusCounts.all },
    ...SUPPLIER_STATUS_ORDER.map((s) => ({ value: s, label: SUPPLIER_STATUS[s].label, count: statusCounts[s] || 0 }))
  ]

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Supplier Directory</h2>
          <p className="mt-1 text-gray-600">Search and filter every supplier record by product, location, type, status and contact details</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {perms.export && (
            <Button variant="secondary" icon="download" loading={exporting} onClick={handleExport}>Export CSV</Button>
          )}
          {perms.create && (
            <Link to="/suppliers/new"><Button icon="plus">Add supplier</Button></Link>
          )}
        </div>
      </div>

      {/* Filters */}
      <div className="space-y-4 rounded-xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="flex flex-col gap-3 lg:flex-row">
          <SearchInput
            className="flex-1"
            value={searchText}
            onChange={setSearchText}
            placeholder="Search company, supplier ID, product, contact, phone, WeChat, city..."
          />
          <Select className="lg:w-52" value={filters.sort} onChange={(e) => setFilter({ sort: e.target.value === 'updated' ? '' : e.target.value })} options={SORT_OPTIONS} />
        </div>
        <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
          <Select value={filters.type} onChange={(e) => setFilter({ type: e.target.value })} placeholder="All types" options={SUPPLIER_TYPE_OPTIONS} />
          <Select value={filters.category} onChange={(e) => setFilter({ category: e.target.value })} placeholder="All categories" options={options.categories} />
          <Select value={filters.province} onChange={(e) => setFilter({ province: e.target.value })} placeholder="All provinces" options={options.provinces} />
          <Select value={filters.assignedTo} onChange={(e) => setFilter({ assignedTo: e.target.value })} placeholder="Any owner">
            <option value="me">Assigned to me</option>
            <option value="unassigned">Unassigned</option>
            {assignees.map((a) => <option key={a._id} value={a._id}>{userName(a)}</option>)}
          </Select>
          <Select value={filters.channel} onChange={(e) => setFilter({ channel: e.target.value })} placeholder="Any source" options={Object.entries(REGISTRATION_CHANNELS).map(([value, label]) => ({ value, label }))} />
          <Select value={filters.plan} onChange={(e) => setFilter({ plan: e.target.value })} placeholder="Any plan" options={PLAN_FILTER_OPTIONS} />
          <Select value={filters.minRating} onChange={(e) => setFilter({ minRating: e.target.value })} placeholder="Any rating" options={RATING_FILTER_OPTIONS} />
          <Select value={filters.archived} onChange={(e) => setFilter({ archived: e.target.value })}>
            <option value="">Active records</option>
            <option value="only">Archived only</option>
            <option value="all">Active + archived</option>
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <FilterChips options={statusChips} value={filters.status} onChange={(v) => setFilter({ status: v })} />
          {(activeFilterCount > 0 || filters.search || filters.status) && (
            <button
              onClick={() => { setSearchText(''); setParams(new URLSearchParams(), { replace: true }) }}
              className="text-xs font-semibold text-gray-500 hover:text-[#F41703]"
            >
              Clear all filters
            </button>
          )}
        </div>
      </div>

      <ErrorBanner message={error} onRetry={load} />

      {/* Table */}
      <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading && rows.length > 0 && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60"><Spinner className="h-8 w-8" /></div>
        )}
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                {['Supplier', 'Type', 'Location', 'Categories', 'Primary contact', 'Status', 'Rating', 'Owner', 'Updated'].map((h) => (
                  <th key={h} className="whitespace-nowrap px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-200">
              {rows.map((s) => {
                const contact = s.primaryContact
                const cats = s.capabilities?.categories || []
                return (
                  <tr key={s._id} onClick={() => navigate(`/suppliers/${s._id}`)} className="cursor-pointer hover:bg-gray-50">
                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3">
                        <Avatar name={s.companyName} size="sm" />
                        <div className="min-w-0">
                          <Link to={`/suppliers/${s._id}`} onClick={(e) => e.stopPropagation()} className="block max-w-[260px] truncate text-sm font-semibold text-gray-900 hover:text-[#F41703]">
                            {s.companyName}
                          </Link>
                          <p className="truncate text-xs text-gray-500">
                            {s.registrationChannel === 'supplier_portal' && (
                              <span title={`Self-registered on the website · profile ${s.portal?.profileCompletion ?? 0}% complete`} className="mr-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-indigo-700">
                                Portal
                              </span>
                            )}
                            {effectivePlan(s) !== 'free' && (
                              <span title="Subscription plan" className={`mr-1.5 rounded px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${SUBSCRIPTION_PLANS[effectivePlan(s)].badge}`}>
                                {SUBSCRIPTION_PLANS[effectivePlan(s)].label}
                              </span>
                            )}
                            <span className="font-mono">{s.supplierCode}</span>
                            {s.companyNameChinese && <span> · {s.companyNameChinese}</span>}
                          </p>
                        </div>
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-700">{SUPPLIER_TYPES[s.supplierType] || '—'}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-700">
                      {[s.city, s.province].filter(Boolean).join(', ') || '—'}
                      {s.country && s.country !== 'China' && <span className="block text-xs text-gray-400">{s.country}</span>}
                    </td>
                    <td className="px-6 py-4">
                      <div className="flex max-w-[220px] flex-wrap gap-1">
                        {cats.slice(0, 2).map((c) => <span key={c} className="rounded bg-red-50 px-2 py-0.5 text-xs text-red-700">{c}</span>)}
                        {cats.length > 2 && <span className="rounded bg-gray-100 px-2 py-0.5 text-xs text-gray-600">+{cats.length - 2}</span>}
                        {!cats.length && <span className="text-sm text-gray-400">—</span>}
                      </div>
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm">
                      {contact ? (
                        <>
                          <p className="font-medium text-gray-900">{contact.name}</p>
                          <p className="text-xs text-gray-500">{contact.phone || contact.email || (contact.wechatId && `WeChat: ${contact.wechatId}`) || ''}</p>
                        </>
                      ) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4"><SupplierStatusBadge status={s.status} archived={s.isArchived} /></td>
                    <td className="whitespace-nowrap px-6 py-4">
                      <Rating value={s.rating?.average} count={s.rating?.count || undefined} />
                      {EVALUATION_RECOMMENDATIONS[s.rating?.recommendation] && (
                        <p className="mt-0.5 text-xs text-gray-500">{EVALUATION_RECOMMENDATIONS[s.rating.recommendation].short}</p>
                      )}
                    </td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-700">{s.assignedTo ? userName(s.assignedTo) : <span className="text-gray-400">Unassigned</span>}</td>
                    <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-500">{timeAgo(s.updatedAt)}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>

        {loading && rows.length === 0 && <div className="flex h-48 items-center justify-center"><Spinner className="h-10 w-10" /></div>}
        {!loading && rows.length === 0 && !error && (
          <EmptyState
            icon="building"
            title={filters.search || activeFilterCount || filters.status ? 'No suppliers match these filters' : 'No suppliers yet'}
            message={filters.search || activeFilterCount || filters.status ? 'Try a different search term or clear the filters.' : 'Create the first supplier record to build your central supplier database.'}
            action={perms.create && !filters.search && !activeFilterCount && !filters.status ? <Link to="/suppliers/new"><Button icon="plus">Add supplier</Button></Link> : null}
          />
        )}

        <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={LIMIT} onChange={(p) => setFilter({ page: String(p) })} />
      </div>
    </div>
  )
}

export default SupplierDirectory
