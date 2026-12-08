import React, { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listAllSamples, listAllOrders, apiError } from '../../services/supplierApi'
import { SAMPLE_STATUS, INSPECTION_RESULT, ORDER_STATUS, fmtDate, fmtMoney, fmtNumber, daysUntil } from '../../utils/supplierConstants'
import {
  PageHeader, Card, Tabs, FilterChips, SearchInput, MapBadge, Badge, EmptyState, Spinner, ErrorBanner, Pagination, Icon, useDebounce, cx
} from '../../components/suppliers/ui'

const TH = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
const TD = 'px-4 py-3 text-sm text-gray-900'
const CLOSED = ['delivered', 'cancelled', 'draft']

const SupplierCell = ({ supplier, tab }) =>
  supplier ? (
    <>
      <Link to={`/suppliers/${supplier._id}?tab=${tab}`} className="font-medium text-gray-900 hover:text-[#F41703]">{supplier.companyName}</Link>
      <div className="text-xs text-gray-500">{supplier.supplierCode}</div>
    </>
  ) : <span className="text-gray-400">—</span>

// Shared list loader for both views
const usePagedList = (fetcher, filters) => {
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 25 })
  const [statusCounts, setStatusCounts] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const key = JSON.stringify(filters)

  const [reloadKey, setReloadKey] = useState(0)
  // Re-runs the fetch effect below (e.g. after a change)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    fetcher(JSON.parse(key))
      .then((r) => {
        if (!alive) return
        setItems(r.data || [])
        setPagination(r.pagination || { page: 1, pages: 1, total: 0, limit: 25 })
        setStatusCounts(r.statusCounts || {})
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [fetcher, key, reloadKey])
  return { items, pagination, statusCounts, loading, error, reload: load }
}

const SamplesView = () => {
  const [status, setStatusRaw] = useState('all')
  const [search, setSearchRaw] = useState('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  // Filter changes always return to the first page
  const setStatus = (v) => { setStatusRaw(v); setPage(1) }
  const setSearch = (v) => { setSearchRaw(v); setPage(1) }
  const { items, pagination, statusCounts, loading, error, reload } = usePagedList(listAllSamples, { status, search: debounced, page, limit: 25 })
  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0)
  const chips = [{ value: 'all', label: 'All', count: total }, ...Object.entries(SAMPLE_STATUS).map(([value, v]) => ({ value, label: v.label, count: statusCounts[value] || 0 }))]

  return (
    <Card noBody>
      <div className="space-y-3 border-b border-gray-100 p-4">
        <FilterChips options={chips} value={status} onChange={setStatus} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search product, tracking number or supplier…" className="max-w-md" />
      </div>
      {error && <div className="p-4"><ErrorBanner message={error} onRetry={reload} /></div>}
      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-8 w-8" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon="box" title="No samples found" message="Sample requests are recorded from each supplier's profile." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className={TH}>Supplier</th><th className={TH}>Product</th><th className={TH}>Requested</th><th className={TH}>Shipment</th>
                <th className={TH}>Received</th><th className={TH}>Status</th><th className={TH}>Inspection</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((x) => (
                <tr key={x._id} className="hover:bg-gray-50">
                  <td className={TD}><SupplierCell supplier={x.supplier} tab="samples" /></td>
                  <td className={TD}>
                    <div className="font-medium">{x.productName}</div>
                    <div className="text-xs text-gray-500">Qty {fmtNumber(x.quantity)}{x.cost != null && ` · ${fmtMoney(x.cost, x.currency)}`}</div>
                  </td>
                  <td className={cx(TD, 'whitespace-nowrap')}>{fmtDate(x.requestDate)}</td>
                  <td className={cx(TD, 'whitespace-nowrap')}>
                    {x.courier || x.trackingNumber ? <>{x.courier}{x.trackingNumber && <span className="ml-1 font-mono text-xs text-gray-600">#{x.trackingNumber}</span>}</> : <span className="text-gray-400">—</span>}
                    {x.dispatchedDate && <div className="text-xs text-gray-500">Sent {fmtDate(x.dispatchedDate)}</div>}
                  </td>
                  <td className={cx(TD, 'whitespace-nowrap')}>{fmtDate(x.receivedDate)}</td>
                  <td className={TD}><MapBadge map={SAMPLE_STATUS} value={x.status} /></td>
                  <td className={TD}><MapBadge map={INSPECTION_RESULT} value={x.inspection?.result || 'pending'} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={pagination.limit} onChange={setPage} />
    </Card>
  )
}

const OrdersView = () => {
  const [status, setStatusRaw] = useState('all')
  const [search, setSearchRaw] = useState('')
  const [page, setPage] = useState(1)
  const debounced = useDebounce(search)
  // Filter changes always return to the first page
  const setStatus = (v) => { setStatusRaw(v); setPage(1) }
  const setSearch = (v) => { setSearchRaw(v); setPage(1) }
  const { items, pagination, statusCounts, loading, error, reload } = usePagedList(listAllOrders, { status, search: debounced, page, limit: 25 })
  const total = Object.values(statusCounts).reduce((a, b) => a + b, 0)
  const chips = [
    { value: 'all', label: 'All', count: total },
    { value: 'overdue', label: '⚠ Overdue' },
    ...Object.entries(ORDER_STATUS).map(([value, v]) => ({ value, label: v.label, count: statusCounts[value] || 0 }))
  ]

  return (
    <Card noBody>
      <div className="space-y-3 border-b border-gray-100 p-4">
        <FilterChips options={chips} value={status} onChange={setStatus} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search PO number, product or supplier…" className="max-w-md" />
      </div>
      {error && <div className="p-4"><ErrorBanner message={error} onRetry={reload} /></div>}
      {loading ? (
        <div className="flex justify-center py-12"><Spinner className="h-8 w-8" /></div>
      ) : items.length === 0 ? (
        <EmptyState icon="truck" title={status === 'overdue' ? 'No overdue orders' : 'No purchase orders found'} message="Purchase orders are recorded from each supplier's profile." />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className={TH}>PO</th><th className={TH}>Supplier</th><th className={TH}>Total</th><th className={TH}>Ordered</th>
                <th className={TH}>Agreed delivery</th><th className={TH}>Delivered</th><th className={TH}>Status</th><th className={TH}>Issues</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {items.map((o) => {
                const overdue = o.expectedDeliveryDate && !CLOSED.includes(o.status) && daysUntil(o.expectedDeliveryDate) < 0
                const issues = (o.issues || []).filter((i) => i.status === 'open').length
                return (
                  <tr key={o._id} className="hover:bg-gray-50">
                    <td className={TD}>
                      <div className="font-semibold">{o.poNumber}</div>
                      {o.customerOrder?.orderNumber && <div className="text-xs text-gray-500">Customer order {o.customerOrder.orderNumber}</div>}
                    </td>
                    <td className={TD}><SupplierCell supplier={o.supplier} tab="orders" /></td>
                    <td className={cx(TD, 'whitespace-nowrap font-semibold')}>{fmtMoney(o.totalAmount, o.currency)}</td>
                    <td className={cx(TD, 'whitespace-nowrap')}>{fmtDate(o.orderDate)}</td>
                    <td className={cx(TD, 'whitespace-nowrap')}>
                      <span className={overdue ? 'font-semibold text-red-600' : ''}>{fmtDate(o.expectedDeliveryDate)}</span>
                      {overdue && <div className="text-xs text-red-500">{-daysUntil(o.expectedDeliveryDate)}d overdue</div>}
                    </td>
                    <td className={cx(TD, 'whitespace-nowrap')}>
                      {fmtDate(o.actualDeliveryDate)}
                      {o.deliveredOnTime === true && <Badge className="ml-1 bg-emerald-100 text-emerald-700">On time</Badge>}
                      {o.deliveredOnTime === false && <Badge className="ml-1 bg-red-100 text-red-700">Late</Badge>}
                    </td>
                    <td className={TD}><MapBadge map={ORDER_STATUS} value={o.status} /></td>
                    <td className={TD}>{issues ? <Badge className="bg-amber-100 text-amber-700">{issues} open</Badge> : <span className="text-gray-400">—</span>}</td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}
      <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={pagination.limit} onChange={setPage} />
    </Card>
  )
}

const SupplierSamplesOrders = () => {
  const [params, setParams] = useSearchParams()
  const view = params.get('view') === 'orders' ? 'orders' : 'samples'

  return (
    <div className="space-y-6">
      <PageHeader
        title="Samples & Orders"
        subtitle="Sample pipeline and purchase orders across all suppliers"
        breadcrumb={[{ label: 'Suppliers', to: '/suppliers' }, { label: 'Samples & Orders' }]}
      />
      <Tabs
        tabs={[{ key: 'samples', label: 'Samples' }, { key: 'orders', label: 'Purchase Orders' }]}
        active={view}
        onChange={(k) => setParams(k === 'samples' ? {} : { view: k })}
      />
      <p className="flex items-center gap-1.5 text-xs text-gray-500">
        <Icon name="info" className="h-3.5 w-3.5" /> This is an overview. To add or edit records, open the supplier's profile.
      </p>
      {view === 'samples' ? <SamplesView /> : <OrdersView />}
    </div>
  )
}

export default SupplierSamplesOrders
