import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAuth } from '../../../context/AuthProvider'
import { can } from '../../../utils/permissions'
import { listRecords, apiError } from '../../../services/supplierApi'
import { ORDER_STATUS, fmtDate, fmtMoney, fmtNumber, daysUntil } from '../../../utils/supplierConstants'
import { OrderSupplierModal } from '../../../components/suppliers/OrderSupplier'
import { Button, Card, MapBadge, Badge, EmptyState, Spinner, ErrorBanner, StatCard, Icon, cx } from '../../../components/suppliers/ui'

// Customer orders this supplier fulfils. Orders are created on the Orders page;
// here they are listed, and existing orders can be linked or their supplier details edited.

const TH = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
const TD = 'px-4 py-3 text-sm text-gray-900'

const details = (o) => o.supplierDetails || {}
const isOverdue = (o) => details(o).expectedDeliveryDate && o.status !== 'Delivered' && daysUntil(details(o).expectedDeliveryDate) < 0
const onTime = (o) => {
  const d = details(o)
  if (o.status !== 'Delivered' || !d.actualDeliveryDate || !d.expectedDeliveryDate) return null
  return new Date(d.actualDeliveryDate) <= new Date(d.expectedDeliveryDate)
}
const customerName = (o) => (o.userId ? `${o.userId.firstName || ''} ${o.userId.lastName || ''}`.trim() || o.userId.email : o.shipperInfo?.name) || '—'

const DeliveryCell = ({ o }) => {
  const d = details(o)
  if (!d.actualDeliveryDate) return <span className="text-gray-400">—</span>
  const ok = onTime(o)
  return (
    <div>
      <div>{fmtDate(d.actualDeliveryDate)}</div>
      {ok === true && <Badge className="mt-0.5 bg-emerald-100 text-emerald-700">On time</Badge>}
      {ok === false && <Badge className="mt-0.5 bg-red-100 text-red-700">Late</Badge>}
    </div>
  )
}

const OrdersTab = ({ supplier, readOnly, onChanged }) => {
  const navigate = useNavigate()
  const { user } = useAuth()
  const canCreate = can(user, 'orders', 'create') && !readOnly && !supplier.isArchived
  const canEdit = can(user, 'orders', 'edit') && !readOnly
  const canOpenOrders = can(user, 'orders', 'view')

  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [modal, setModal] = useState(null) // null | { order } | { link: true }
  const [reloadKey, setReloadKey] = useState(0)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    listRecords(supplier._id, 'orders')
      .then((r) => { if (alive) { setItems(r.data || []); setError('') } })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplier._id, reloadKey])

  const stats = useMemo(() => {
    const measured = items.filter((o) => onTime(o) !== null)
    const purchase = items.reduce((m, o) => {
      const d = details(o)
      if (d.purchaseAmount !== null && d.purchaseAmount !== undefined) m[d.currency || 'USD'] = (m[d.currency || 'USD'] || 0) + d.purchaseAmount
      return m
    }, {})
    return {
      total: items.length,
      active: items.filter((o) => o.status !== 'Delivered').length,
      overdue: items.filter(isOverdue).length,
      onTimeRate: measured.length ? Math.round((measured.filter(onTime).length / measured.length) * 100) : null,
      measured: measured.length,
      purchase: Object.entries(purchase)
    }
  }, [items])

  const createOrder = () => navigate(`/orders?create=1&supplier=${supplier._id}`)
  const openInOrders = (o) => navigate(`/orders?search=${encodeURIComponent(o.orderNumber)}`)
  const saved = () => { setModal(null); load(); onChanged?.() }

  const actions = (canCreate || canEdit) && (
    <div className="flex gap-2">
      {canEdit && !supplier.isArchived && <Button size="sm" variant="secondary" icon="link" onClick={() => setModal({ link: true })}>Link existing order</Button>}
      {canCreate && <Button size="sm" icon="plus" onClick={createOrder}>Create order</Button>}
    </div>
  )

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Orders" value={stats.total} icon="doc" />
        <StatCard label="In progress" value={stats.active} sub={stats.overdue ? `${stats.overdue} past agreed date` : 'None overdue'} tone={stats.overdue ? 'red' : 'blue'} icon="truck" />
        <StatCard label="On-time delivery" value={stats.onTimeRate === null ? '—' : `${stats.onTimeRate}%`} sub={`${stats.measured} delivered with an agreed date`} tone="green" icon="clock" />
        <StatCard
          label="Purchase value"
          value={stats.purchase.length ? fmtMoney(stats.purchase[0][1], stats.purchase[0][0], 0) : '—'}
          sub={stats.purchase.length > 1 ? stats.purchase.slice(1).map(([c, v]) => fmtMoney(v, c, 0)).join(' + ') : 'Total paid to this supplier'}
          tone="purple"
          icon="quote"
        />
      </div>

      <Card
        title="Orders"
        subtitle="Customer orders fulfilled by this supplier. Orders are created and their status is updated on the Orders page."
        noBody
        actions={actions}
      >
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
        ) : items.length === 0 ? (
          <EmptyState
            icon="truck"
            title="No orders yet"
            message="Create an order on the Orders page and choose this supplier, or link an order that already exists."
            action={actions}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  <th className={TH}>Order</th><th className={TH}>Customer</th><th className={TH}>Items</th><th className={TH}>Purchase cost</th>
                  <th className={TH}>Agreed delivery</th><th className={TH}>Delivered</th><th className={TH}>Status</th>
                  <th className={TH}><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {items.map((o) => {
                  const d = details(o)
                  const overdue = isOverdue(o)
                  return (
                    <tr key={o._id} className="align-top hover:bg-gray-50">
                      <td className={TD}>
                        <div className="font-semibold">{o.orderNumber}</div>
                        {d.poNumber && <div className="text-xs text-gray-500">PO {d.poNumber}</div>}
                        <div className="text-xs text-gray-400">{fmtDate(o.createdAt)}</div>
                      </td>
                      <td className={TD}>
                        <div className="max-w-[12rem] truncate">{customerName(o)}</div>
                        {o.userId?.email && <div className="max-w-[12rem] truncate text-xs text-gray-500">{o.userId.email}</div>}
                      </td>
                      <td className={TD}>
                        {(o.items || []).length ? (
                          <>
                            <div className="max-w-[14rem] truncate" title={o.items.map((i) => i.productName).join(', ')}>
                              {o.items[0].productName}{o.items.length > 1 && <span className="text-gray-400"> +{o.items.length - 1} more</span>}
                            </div>
                            <div className="text-xs text-gray-500">{fmtNumber(o.totalQuantity)} units · sold {fmtMoney(o.totalAmount, 'USD')}</div>
                          </>
                        ) : <span className="text-gray-400">—</span>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap font-semibold')}>
                        {d.purchaseAmount !== null && d.purchaseAmount !== undefined ? fmtMoney(d.purchaseAmount, d.currency) : <span className="font-normal text-gray-400">—</span>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap')}>
                        {d.expectedDeliveryDate ? (
                          <>
                            <span className={overdue ? 'font-semibold text-red-600' : ''}>{fmtDate(d.expectedDeliveryDate)}</span>
                            {overdue && <div className="text-xs text-red-500">{-daysUntil(d.expectedDeliveryDate)}d overdue</div>}
                          </>
                        ) : <span className="text-gray-400">—</span>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap')}><DeliveryCell o={o} /></td>
                      <td className={TD}><MapBadge map={ORDER_STATUS} value={o.status} fallback={o.status} /></td>
                      <td className="whitespace-nowrap px-4 py-3 text-right text-sm">
                        {canEdit && <button onClick={() => setModal({ order: { ...o, supplier } })} className="mr-3 font-medium text-blue-600 hover:text-blue-900">Edit details</button>}
                        {canOpenOrders && (
                          <button onClick={() => openInOrders(o)} className="inline-flex items-center gap-1 font-medium text-gray-600 hover:text-gray-900" title="Open on the Orders page">
                            Open <Icon name="chevronRight" className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {modal?.order && <OrderSupplierModal order={modal.order} onClose={() => setModal(null)} onSaved={saved} />}
      {modal?.link && (
        <OrderSupplierModal fixedSupplier={{ _id: supplier._id, companyName: supplier.companyName, supplierCode: supplier.supplierCode }} onClose={() => setModal(null)} onSaved={saved} />
      )}
    </div>
  )
}

export default OrdersTab
