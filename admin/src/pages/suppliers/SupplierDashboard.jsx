import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import { apiError, getSupplierDashboard } from '../../services/supplierApi'
import OfferCard from './OfferCard'
import {
  SUPPLIER_STATUS,
  SUPPLIER_STATUS_ORDER,
  SUPPLIER_TYPES,
  SAMPLE_STATUS,
  ORDER_STATUS,
  EVALUATION_MEASURES,
  AUDIT_ACTIONS,
  DOCUMENT_TYPES,
  fmtDate,
  fmtMoney,
  daysUntil,
  timeAgo,
  userName,
  humanize,
  SUBSCRIPTION_PLANS,
  fmtINR
} from '../../utils/supplierConstants'
import { Button, Card, EmptyState, ErrorBanner, Icon, PageHeader, PageLoader, ProgressRow, Rating, StatCard, cx, useSupplierPerms } from '../../components/suppliers/ui'

const WORKFLOW = [
  'Add supplier lead',
  'Collect company details',
  'Review documents',
  'Verify claims',
  'Map products',
  'Quotes & samples',
  'Approve / reject',
  'Monitor performance'
]

const dueLabel = (date) => {
  const d = daysUntil(date)
  if (d === null) return { text: '—', cls: 'text-gray-400' }
  if (d < 0) return { text: `${Math.abs(d)}d overdue`, cls: 'text-red-600 font-semibold' }
  if (d === 0) return { text: 'Due today', cls: 'text-amber-600 font-semibold' }
  return { text: `in ${d}d`, cls: 'text-gray-500' }
}

const SupplierDashboard = () => {
  const { user } = useAuth()
  const perms = useSupplierPerms(user, can)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await getSupplierDashboard()
      setData(res.data)
    } catch (e) {
      setError(apiError(e, 'Failed to load supplier dashboard'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  if (loading) return <PageLoader />
  if (error) return <ErrorBanner message={error} onRetry={load} />

  const { suppliers, categories, quotations, samples, orders, performance, followUps, documents, recentActivity, portal, subscriptions, productReviews } = data
  const verified = suppliers.byStatus.verified || 0
  const sampleTotal = Object.values(samples.byStatus).reduce((a, b) => a + b, 0)

  return (
    <div className="space-y-6">
      <PageHeader
        title="Supplier Management"
        subtitle="Find, verify, compare and manage China-based suppliers across the sourcing lifecycle"
        actions={
          <>
            <Link to="/suppliers/directory"><Button variant="secondary" icon="building">Directory</Button></Link>
            {perms.create && <Link to="/suppliers/new"><Button icon="plus">Add supplier</Button></Link>}
          </>
        }
      />

      {/* Workflow */}
      <div className="rounded-xl border border-gray-200 bg-gradient-to-r from-red-50 via-orange-50 to-amber-50 p-5 shadow-sm">
        <h3 className="mb-3 text-sm font-semibold uppercase tracking-wide text-gray-600">Supplier workflow</h3>
        <ol className="flex flex-wrap items-center gap-x-2 gap-y-2">
          {WORKFLOW.map((step, i) => (
            <li key={step} className="flex items-center gap-2">
              <span className="flex items-center gap-2 rounded-full bg-white/80 px-3 py-1 text-xs font-semibold text-gray-700 shadow-sm">
                <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F41703] text-[10px] font-bold text-white">{i + 1}</span>
                {step}
              </span>
              {i < WORKFLOW.length - 1 && <span className="text-gray-400">→</span>}
            </li>
          ))}
        </ol>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Total suppliers"
          value={suppliers.total}
          sub={`${suppliers.newThisMonth} added this month · ${suppliers.archived} archived`}
          tone="gray"
          icon="building"
          to="/suppliers/directory"
        />
        <StatCard
          label="Verified suppliers"
          value={verified}
          sub={suppliers.total ? `${Math.round((verified / suppliers.total) * 100)}% of active suppliers` : 'No suppliers yet'}
          tone="green"
          icon="shield"
          to="/suppliers/directory?status=verified"
        />
        <StatCard
          label="Open quotations"
          value={quotations.pending}
          sub={`${quotations.receivedThisMonth} received this month · ${quotations.expiringSoon.length} expiring soon`}
          tone="blue"
          icon="quote"
          to="/suppliers/quotations"
        />
        <StatCard
          label="Active purchase orders"
          value={orders.active}
          sub={orders.overdue ? `${orders.overdue} past delivery date` : 'None overdue'}
          tone={orders.overdue ? 'red' : 'purple'}
          icon="truck"
          to="/suppliers/samples-orders?view=orders"
        />
      </div>

      {/* Website supplier portal */}
      {portal && (
        <Card
          title="Website supplier registrations"
          subtitle="Suppliers who signed up through the supplier portal on the website"
          actions={<Link to="/suppliers/directory?channel=supplier_portal" className="text-sm font-semibold text-[#F41703] hover:underline">View all →</Link>}
        >
          <div className="grid gap-6 lg:grid-cols-[260px_1fr]">
            <div className="grid grid-cols-3 gap-3 lg:grid-cols-1">
              <Link to="/suppliers/directory?channel=supplier_portal" className="rounded-lg bg-indigo-50 px-4 py-3 transition hover:bg-indigo-100">
                <p className="text-xs font-medium text-indigo-700">Registered on website</p>
                <p className="text-2xl font-bold text-indigo-700">{portal.total}</p>
              </Link>
              <div className="rounded-lg bg-gray-50 px-4 py-3">
                <p className="text-xs font-medium text-gray-600">New this month</p>
                <p className="text-2xl font-bold text-gray-900">{portal.newThisMonth}</p>
              </div>
              <Link to="/suppliers/directory?channel=portal_access&status=under_review" className={cx('rounded-lg px-4 py-3 transition', portal.awaitingReview ? 'bg-amber-50 hover:bg-amber-100' : 'bg-gray-50 hover:bg-gray-100')}>
                <p className={cx('text-xs font-medium', portal.awaitingReview ? 'text-amber-700' : 'text-gray-600')}>Submitted, awaiting review</p>
                <p className={cx('text-2xl font-bold', portal.awaitingReview ? 'text-amber-700' : 'text-gray-900')}>{portal.awaitingReview}</p>
              </Link>
            </div>
            {portal.recent.length === 0 ? (
              <EmptyState compact icon="users" title="No website registrations yet" message="Suppliers who register on the website appear here automatically." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {portal.recent.map((r) => (
                  <li key={r._id}>
                    <Link to={`/suppliers/${r._id}`} className="flex items-center justify-between gap-4 py-3 hover:bg-gray-50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">{r.companyName}</p>
                        <p className="text-xs text-gray-500">
                          <span className="font-mono">{r.supplierCode}</span>
                          {[r.city, r.country].filter(Boolean).length ? ` · ${[r.city, r.country].filter(Boolean).join(', ')}` : ''}
                          {` · registered ${timeAgo(r.createdAt)}`}
                        </p>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-3">
                        <span className="hidden text-xs text-gray-500 sm:inline">{r.portal?.profileCompletion ?? 0}% complete</span>
                        <span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', SUPPLIER_STATUS[r.status]?.badge)}>{SUPPLIER_STATUS[r.status]?.label}</span>
                      </div>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      {/* Supplier products awaiting verification */}
      {productReviews && productReviews.pending > 0 && (
        <Card
          title={`Products awaiting verification (${productReviews.pending})`}
          subtitle="Products suppliers added on the website. Verify them to publish on the website catalogue."
          actions={<Link to="/suppliers/product-reviews" className="text-sm font-semibold text-[#F41703] hover:underline">Review all →</Link>}
        >
          <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {productReviews.recent.map((p) => (
              <li key={p._id}>
                <Link to={p.supplier ? `/suppliers/${p.supplier._id}?tab=products` : '/suppliers/product-reviews'} className="flex items-center gap-3 rounded-lg border border-gray-200 p-3 transition hover:border-amber-300 hover:bg-amber-50/40">
                  <div className="flex h-11 w-11 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg bg-gray-50">
                    {p.images?.[0] ? <img src={p.images[0].url} alt="" className="h-full w-full object-cover" /> : <Icon name="box" className="h-5 w-5 text-gray-300" />}
                  </div>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-gray-900">{p.productName}</p>
                    <p className="truncate text-xs text-gray-500">{p.supplier?.companyName} · {timeAgo(p.verification?.submittedAt)}</p>
                  </div>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {/* Subscription plans */}
      {subscriptions && (
        <Card
          title="Supplier subscriptions"
          subtitle={subscriptions.gateway?.enabled
            ? `Paid plans and invoices awaiting payment · online payments via Razorpay (${subscriptions.gateway.mode === 'live' ? 'live' : 'test mode'})`
            : 'Paid plans and invoices awaiting payment · online payments are off'}
          actions={<Link to="/suppliers/directory?plan=paid&sort=plan" className="text-sm font-semibold text-[#F41703] hover:underline">Paid suppliers →</Link>}
        >
          {subscriptions.needsAttention?.length > 0 && (
            <div className="mb-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
              <p className="font-semibold">{subscriptions.needsAttention.length} online payment{subscriptions.needsAttention.length > 1 ? 's' : ''} need a refund or manual activation</p>
              <ul className="mt-1 space-y-0.5">
                {subscriptions.needsAttention.map((i) => (
                  <li key={i._id}>
                    <Link to={i.supplier ? `/suppliers/${i.supplier._id}?tab=subscription` : '#'} className="hover:underline">
                      {i.supplier?.companyName || 'Supplier'} · <span className="font-mono">{i.invoiceNumber}</span> · {fmtINR(i.attention?.amount, i.currency)}
                    </Link>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <div className="grid gap-6 lg:grid-cols-[1fr_1fr]">
            <div className="space-y-4">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-lg bg-emerald-50 px-4 py-3">
                  <p className="text-xs font-medium text-emerald-700">Monthly recurring</p>
                  <p className="text-xl font-bold text-emerald-700">{fmtINR(subscriptions.mrr, subscriptions.currency)}</p>
                </div>
                <div className="rounded-lg bg-gray-50 px-4 py-3">
                  <p className="text-xs font-medium text-gray-600">Collected this month</p>
                  <p className="text-xl font-bold text-gray-900">{fmtINR(subscriptions.revenueThisMonth, subscriptions.currency)}</p>
                </div>
                <div className={cx('rounded-lg px-4 py-3', subscriptions.pendingInvoices ? 'bg-amber-50' : 'bg-gray-50')}>
                  <p className={cx('text-xs font-medium', subscriptions.pendingInvoices ? 'text-amber-700' : 'text-gray-600')}>Awaiting payment</p>
                  <p className={cx('text-xl font-bold', subscriptions.pendingInvoices ? 'text-amber-700' : 'text-gray-900')}>{subscriptions.pendingInvoices}</p>
                  {subscriptions.pendingAmount > 0 && <p className="text-xs text-amber-700">{fmtINR(subscriptions.pendingAmount, subscriptions.currency)}</p>}
                </div>
                <div className={cx('rounded-lg px-4 py-3', subscriptions.expiringSoon ? 'bg-orange-50' : 'bg-gray-50')}>
                  <p className={cx('text-xs font-medium', subscriptions.expiringSoon ? 'text-orange-700' : 'text-gray-600')}>Ending in 7 days</p>
                  <p className={cx('text-xl font-bold', subscriptions.expiringSoon ? 'text-orange-700' : 'text-gray-900')}>{subscriptions.expiringSoon}</p>
                </div>
              </div>
              <div className="grid grid-cols-4 gap-2">
                {['free', 'basic', 'professional', 'enterprise'].map((k) => (
                  <Link key={k} to={`/suppliers/directory?plan=${k}`} className={cx('rounded-lg px-3 py-2 text-center transition hover:opacity-80', SUBSCRIPTION_PLANS[k].badge)}>
                    <p className="text-lg font-bold">{subscriptions.byPlan[k] || 0}</p>
                    <p className="text-xs font-medium">{SUBSCRIPTION_PLANS[k].label}</p>
                  </Link>
                ))}
              </div>
            </div>
            {subscriptions.pending.length === 0 ? (
              <EmptyState compact icon="doc" title="No invoices awaiting payment" message="When a supplier chooses a paid plan on the website, its invoice appears here." />
            ) : (
              <ul className="divide-y divide-gray-100">
                {subscriptions.pending.map((i) => (
                  <li key={i._id}>
                    <Link to={i.supplier ? `/suppliers/${i.supplier._id}?tab=subscription` : '#'} className="flex items-center justify-between gap-4 py-3 hover:bg-gray-50">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-semibold text-gray-900">{i.supplier?.companyName || 'Deleted supplier'}</p>
                        <p className="text-xs text-gray-500"><span className="font-mono">{i.invoiceNumber}</span> · {i.planName} · {timeAgo(i.createdAt)}</p>
                      </div>
                      <span className="flex-shrink-0 text-sm font-semibold text-amber-700">{fmtINR(i.amount, i.currency)}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </Card>
      )}

      <OfferCard canManage={perms.approve} />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Verification pipeline */}
        <Card title="Verification pipeline" subtitle="Active (non-archived) suppliers by status">
          {suppliers.total === 0 ? (
            <EmptyState compact icon="shield" title="No suppliers yet" message="Add your first supplier to start the verification workflow." />
          ) : (
            <div className="space-y-4">
              {SUPPLIER_STATUS_ORDER.map((s) => (
                <Link key={s} to={`/suppliers/directory?status=${s}`} className="block rounded-lg transition hover:bg-gray-50">
                  <ProgressRow label={SUPPLIER_STATUS[s].label} value={suppliers.byStatus[s] || 0} total={suppliers.total} color={SUPPLIER_STATUS[s].dot} />
                </Link>
              ))}
              <div className="flex flex-wrap gap-2 border-t border-gray-100 pt-4">
                {Object.entries(SUPPLIER_TYPES).map(([k, label]) =>
                  suppliers.byType[k] ? (
                    <span key={k} className="rounded-full bg-gray-100 px-3 py-1 text-xs font-semibold text-gray-600">
                      {label}: {suppliers.byType[k]}
                    </span>
                  ) : null
                )}
                {suppliers.assignedToMe > 0 && (
                  <Link to="/suppliers/directory?assignedTo=me" className="rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-[#F41703] hover:bg-red-100">
                    Assigned to me: {suppliers.assignedToMe}
                  </Link>
                )}
              </div>
            </div>
          )}
        </Card>

        {/* Category coverage */}
        <Card title="Category coverage" subtitle="Suppliers available per product category">
          {categories.length === 0 ? (
            <EmptyState compact icon="box" title="No categories recorded" message="Add product categories on supplier records to see coverage." />
          ) : (
            <div className="space-y-3">
              {categories.map((c) => (
                <Link key={c.category} to={`/suppliers/directory?category=${encodeURIComponent(c.category)}`} className="block">
                  <div className="mb-1 flex justify-between text-sm">
                    <span className="font-medium text-gray-700">{c.category}</span>
                    <span className="text-gray-500">{c.count} supplier{c.count > 1 ? 's' : ''} · <span className="text-emerald-600">{c.verified} verified</span></span>
                  </div>
                  <div className="flex h-2 w-full overflow-hidden rounded-full bg-gray-100">
                    <div className="h-2 bg-emerald-500" style={{ width: `${(c.verified / categories[0].count) * 100}%` }} />
                    <div className="h-2 bg-red-300" style={{ width: `${((c.count - c.verified) / categories[0].count) * 100}%` }} />
                  </div>
                </Link>
              ))}
              {categories.some((c) => c.verified === 0) && (
                <p className="pt-1 text-xs text-amber-700">
                  Categories with no verified supplier: {categories.filter((c) => c.verified === 0).map((c) => c.category).join(', ')}
                </p>
              )}
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Samples */}
        <Card title="Sample pipeline" actions={<Link to="/suppliers/samples-orders" className="text-xs font-semibold text-[#F41703] hover:underline">View all</Link>}>
          {sampleTotal === 0 ? (
            <EmptyState compact icon="box" title="No samples tracked" />
          ) : (
            <div className="space-y-3">
              {Object.entries(SAMPLE_STATUS).map(([k, s]) => (
                <ProgressRow key={k} label={s.label} value={samples.byStatus[k] || 0} total={sampleTotal} color={s.dot} />
              ))}
            </div>
          )}
        </Card>

        {/* Orders */}
        <Card title="Delivery performance" actions={<Link to="/suppliers/samples-orders?view=orders" className="text-xs font-semibold text-[#F41703] hover:underline">View all</Link>}>
          <div className="mb-4 flex items-end gap-3">
            <p className={cx('text-4xl font-bold', orders.onTimeRate === null ? 'text-gray-300' : orders.onTimeRate >= 85 ? 'text-emerald-600' : orders.onTimeRate >= 60 ? 'text-amber-600' : 'text-red-600')}>
              {orders.onTimeRate === null ? '—' : `${orders.onTimeRate}%`}
            </p>
            <p className="pb-1 text-sm text-gray-500">on-time delivery<br />across {orders.delivered} delivered order{orders.delivered === 1 ? '' : 's'}</p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {Object.entries(ORDER_STATUS).map(([k, s]) =>
              orders.byStatus[k] ? (
                <span key={k} className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', s.badge)}>
                  {s.label}: {orders.byStatus[k]}
                </span>
              ) : null
            )}
            {!Object.keys(orders.byStatus).length && <p className="text-sm text-gray-400">No purchase orders yet</p>}
          </div>
          {orders.overdue > 0 && (
            <Link to="/suppliers/samples-orders?view=orders&status=overdue" className="mt-4 flex items-center gap-2 rounded-lg bg-red-50 px-3 py-2 text-sm font-medium text-red-700 hover:bg-red-100">
              <Icon name="alert" /> {orders.overdue} order{orders.overdue > 1 ? 's are' : ' is'} past the agreed delivery date
            </Link>
          )}
        </Card>

        {/* Performance */}
        <Card title="Supplier performance" subtitle={performance.rated ? `Average across ${performance.rated} evaluated supplier${performance.rated > 1 ? 's' : ''}` : undefined}>
          {!performance.rated ? (
            <EmptyState compact icon="star" title="No evaluations yet" message="Scores appear once reviewers record evaluations." />
          ) : (
            <div className="space-y-4">
              <Rating value={performance.average} size="lg" />
              <div className="space-y-2">
                {Object.entries(EVALUATION_MEASURES).map(([k, m]) =>
                  performance[k] != null ? (
                    <ProgressRow key={k} label={m.label} value={performance[k]} total={5} right={performance[k].toFixed(1)} color="bg-amber-400" />
                  ) : null
                )}
              </div>
              <div className="border-t border-gray-100 pt-3">
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-400">Top rated</p>
                <ul className="space-y-1.5">
                  {performance.topRated.map((s) => (
                    <li key={s._id} className="flex items-center justify-between gap-2 text-sm">
                      <Link to={`/suppliers/${s._id}?tab=evaluation`} className="truncate font-medium text-gray-800 hover:text-[#F41703]">{s.companyName}</Link>
                      <Rating value={s.rating.average} count={s.rating.count} />
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Follow-ups */}
        <Card title="Follow-up reminders" subtitle="Overdue and due in the next 7 days" noBody>
          {followUps.length === 0 ? (
            <EmptyState compact icon="clock" title="All caught up" message="No supplier follow-ups due this week." />
          ) : (
            <ul className="divide-y divide-gray-100">
              {followUps.map((f) => {
                const due = dueLabel(f.followUpDate)
                return (
                  <li key={f._id}>
                    <Link to={`/suppliers/${f.supplier._id}?tab=communication`} className="block px-6 py-3 hover:bg-gray-50">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-gray-900">{f.subject}</p>
                        <span className={cx('flex-shrink-0 text-xs', due.cls)}>{due.text}</span>
                      </div>
                      <p className="truncate text-xs text-gray-500">{f.supplier.companyName} · {userName(f.createdBy)}</p>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        {/* Quotations expiring */}
        <Card title="Quotations expiring soon" subtitle="Open offers valid for 7 days or less" noBody>
          {quotations.expiringSoon.length === 0 ? (
            <EmptyState compact icon="quote" title="Nothing expiring" message="No open quotations expire in the next 7 days." />
          ) : (
            <ul className="divide-y divide-gray-100">
              {quotations.expiringSoon.map((q) => {
                const due = dueLabel(q.validUntil)
                return (
                  <li key={q._id}>
                    <Link to={`/suppliers/${q.supplier?._id}?tab=quotations`} className="block px-6 py-3 hover:bg-gray-50">
                      <div className="flex items-center justify-between gap-2">
                        <p className="truncate text-sm font-medium text-gray-900">{q.productName}</p>
                        <span className={cx('flex-shrink-0 text-xs', due.cls)}>{due.text}</span>
                      </div>
                      <p className="truncate text-xs text-gray-500">{q.supplier?.companyName} · {fmtMoney(q.unitPrice, q.currency)}</p>
                    </Link>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        {/* Documents */}
        <Card title="Document control" noBody>
          <div className="grid grid-cols-2 gap-3 px-6 pt-5">
            <div className={cx('rounded-lg p-3', documents.expired ? 'bg-red-50' : 'bg-gray-50')}>
              <p className={cx('text-2xl font-bold', documents.expired ? 'text-red-600' : 'text-gray-400')}>{documents.expired}</p>
              <p className="text-xs text-gray-500">Expired documents</p>
            </div>
            <div className={cx('rounded-lg p-3', documents.pendingReview ? 'bg-amber-50' : 'bg-gray-50')}>
              <p className={cx('text-2xl font-bold', documents.pendingReview ? 'text-amber-600' : 'text-gray-400')}>{documents.pendingReview}</p>
              <p className="text-xs text-gray-500">Awaiting review</p>
            </div>
          </div>
          <p className="px-6 pb-1 pt-4 text-xs font-semibold uppercase tracking-wide text-gray-400">Expiring within 30 days</p>
          {documents.expiringSoon.length === 0 ? (
            <p className="px-6 pb-5 text-sm text-gray-400">None</p>
          ) : (
            <ul className="divide-y divide-gray-100 pb-2">
              {documents.expiringSoon.map((d) => (
                <li key={d._id}>
                  <Link to={`/suppliers/${d.supplier?._id}?tab=documents`} className="block px-6 py-2.5 hover:bg-gray-50">
                    <div className="flex items-center justify-between gap-2">
                      <p className="truncate text-sm font-medium text-gray-900">{d.title}</p>
                      <span className="flex-shrink-0 text-xs font-semibold text-amber-600">{fmtDate(d.expiryDate)}</span>
                    </div>
                    <p className="truncate text-xs text-gray-500">{d.supplier?.companyName} · {DOCUMENT_TYPES[d.documentType] || 'Document'}</p>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      {/* Recent activity */}
      <Card title="Recent activity" subtitle="Latest changes across all supplier records" noBody>
        {recentActivity.length === 0 ? (
          <EmptyState compact icon="history" title="No activity yet" />
        ) : (
          <ul className="divide-y divide-gray-100">
            {recentActivity.map((a) => {
              const meta = AUDIT_ACTIONS[a.action]
              return (
                <li key={a._id} className="flex items-start gap-3 px-6 py-3">
                  <span className={cx('mt-1.5 h-2 w-2 flex-shrink-0 rounded-full', meta?.color || 'bg-gray-400')} />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm text-gray-800">
                      {a.supplier ? (
                        <Link to={`/suppliers/${a.supplier._id}?tab=history`} className="font-semibold text-gray-900 hover:text-[#F41703]">{a.supplier.companyName}</Link>
                      ) : (
                        <span className="font-semibold">Deleted supplier</span>
                      )}
                      <span className="text-gray-500"> — {a.summary || meta?.label || humanize(a.action)}</span>
                    </p>
                    <p className="text-xs text-gray-400">{a.performedByName} · {timeAgo(a.createdAt)}</p>
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>
    </div>
  )
}

export default SupplierDashboard
