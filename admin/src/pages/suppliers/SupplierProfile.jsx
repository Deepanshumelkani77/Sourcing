import React, { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import {
  getSupplier,
  changeSupplierStatus,
  archiveSupplier,
  restoreSupplier,
  deleteSupplierPermanently,
  apiError
} from '../../services/supplierApi'
import { SUBSCRIPTION_PLANS, SUPPLIER_STATUS, SUPPLIER_TYPES, effectivePlan, fmtDate, userName } from '../../utils/supplierConstants'
import {
  PageHeader,
  Card,
  Button,
  Icon,
  Avatar,
  SupplierStatusBadge,
  Rating,
  Alert,
  Tabs,
  ConfirmModal,
  PageLoader,
  ErrorBanner,
  toast,
  useSupplierPerms
} from '../../components/suppliers/ui'
import OverviewTab from './tabs/OverviewTab'
import ProductsTab from './tabs/ProductsTab'
import QuotationsTab from './tabs/QuotationsTab'
import SamplesTab from './tabs/SamplesTab'
import OrdersTab from './tabs/OrdersTab'
import DocumentsTab from './tabs/DocumentsTab'
import CommunicationTab from './tabs/CommunicationTab'
import EvaluationTab, { GradeChip, RecommendationBadge } from './tabs/EvaluationTab'
import VerificationTab from './tabs/VerificationTab'
import HistoryTab from './tabs/HistoryTab'
import SubscriptionTab from './tabs/SubscriptionTab'
import PortalAccountPanel from '../../components/suppliers/PortalAccountPanel'

const TAB_COMPONENTS = {
  overview: OverviewTab,
  products: ProductsTab,
  quotations: QuotationsTab,
  samples: SamplesTab,
  orders: OrdersTab,
  documents: DocumentsTab,
  communication: CommunicationTab,
  evaluation: EvaluationTab,
  verification: VerificationTab,
  subscription: SubscriptionTab,
  history: HistoryTab
}

// Which statuses a user may move a supplier to from the current one
const statusTargets = (current, perms) => {
  if (!perms.edit) return []
  if (current === 'verified' && !perms.approve) return []
  const basic = ['new', 'under_review', 'inactive'].filter((s) => s !== current)
  const approvals = perms.approve ? ['verified', 'rejected'].filter((s) => s !== current) : []
  return [...basic, ...approvals]
}

const StatusMenu = ({ targets, onPick }) => {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  useEffect(() => {
    if (!open) return
    const close = (e) => ref.current && !ref.current.contains(e.target) && setOpen(false)
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])
  if (!targets.length) return null
  return (
    <div className="relative" ref={ref}>
      <Button variant="secondary" onClick={() => setOpen((o) => !o)}>
        Change status
        <Icon name="chevronDown" />
      </Button>
      {open && (
        <div className="absolute right-0 z-30 mt-1 w-56 overflow-hidden rounded-xl border border-gray-200 bg-white py-1 shadow-lg">
          {targets.map((s) => {
            const meta = SUPPLIER_STATUS[s]
            const label = s === 'verified' ? 'Verify supplier' : s === 'rejected' ? 'Reject supplier' : `Mark ${meta.label}`
            return (
              <button
                key={s}
                onClick={() => { setOpen(false); onPick(s) }}
                className="flex w-full items-start gap-2 px-4 py-2 text-left text-sm hover:bg-gray-50"
              >
                <span className={`mt-1.5 h-2 w-2 flex-shrink-0 rounded-full ${meta.dot}`} />
                <span>
                  <span className="block font-semibold text-gray-800">{label}</span>
                  <span className="block text-xs text-gray-500">{meta.hint}</span>
                </span>
              </button>
            )
          })}
        </div>
      )}
    </div>
  )
}

const SupplierProfile = () => {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const perms = useSupplierPerms(user, can)
  const [searchParams, setSearchParams] = useSearchParams()
  const activeTab = TAB_COMPONENTS[searchParams.get('tab')] ? searchParams.get('tab') : 'overview'

  const [supplier, setSupplier] = useState(null)
  const [counts, setCounts] = useState({})
  const [alerts, setAlerts] = useState([])
  const [profileCompletion, setProfileCompletion] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notFound, setNotFound] = useState(false)

  // dialog: null | { type: 'status', status } | { type: 'archive' } | { type: 'delete' }
  const [dialog, setDialog] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true)
    try {
      const res = await getSupplier(id)
      setSupplier(res.data)
      setCounts(res.counts || {})
      setAlerts(res.alerts || [])
      setProfileCompletion(res.profileCompletion || null)
      setError('')
      setNotFound(false)
    } catch (err) {
      if (err?.response?.status === 404) setNotFound(true)
      else if (!silent) setError(apiError(err, 'Failed to load supplier'))
      else toast(apiError(err, 'Failed to refresh supplier'), 'error')
    } finally {
      if (!silent) setLoading(false)
    }
  }, [id])

  useEffect(() => { load() }, [load])

  const onChanged = useCallback(() => load(true), [load])
  const setTab = (key) => setSearchParams(key === 'overview' ? {} : { tab: key }, { replace: true })
  // Opens the Rating tab with the rating form already open
  const rateSupplier = () => setSearchParams({ tab: 'evaluation', rate: '1' }, { replace: true })

  const run = async (fn, successFallback) => {
    setBusy(true)
    try {
      const res = await fn()
      toast(res?.message || successFallback)
      setDialog(null)
      return res
    } catch (err) {
      toast(apiError(err), 'error')
      return null
    } finally {
      setBusy(false)
    }
  }

  const confirmStatus = (reason) =>
    run(() => changeSupplierStatus(id, dialog.status, reason), 'Status updated').then((r) => r && load(true))
  const confirmArchive = (reason) => run(() => archiveSupplier(id, reason), 'Supplier archived').then((r) => r && load(true))
  const doRestore = () => run(() => restoreSupplier(id), 'Supplier restored').then((r) => r && load(true))
  const confirmDelete = () =>
    run(() => deleteSupplierPermanently(id), 'Supplier deleted').then((r) => r && navigate('/suppliers/directory'))

  if (loading) return <PageLoader />

  if (notFound || (error && !supplier)) {
    return (
      <div className="space-y-4">
        <PageHeader title="Supplier" back="/suppliers/directory" />
        <ErrorBanner message={notFound ? 'This supplier does not exist or was permanently deleted.' : error} onRetry={notFound ? undefined : () => load()} />
        <Link to="/suppliers/directory" className="inline-block text-sm font-semibold text-[#F41703] hover:underline">← Back to supplier directory</Link>
      </div>
    )
  }

  const s = supplier
  const primary = s.contacts?.find((c) => c.isPrimary) || s.contacts?.[0]
  const location = [s.city, s.province, s.country].filter(Boolean).join(', ')
  const checks = s.verification?.checks || []
  const passedChecks = checks.filter((c) => c.status === 'passed' || c.status === 'not_applicable').length
  const targets = s.isArchived ? [] : statusTargets(s.status, perms)
  const TabComponent = TAB_COMPONENTS[activeTab]

  const tabs = [
    { key: 'overview', label: 'Overview' },
    { key: 'products', label: 'Products', count: counts.products },
    { key: 'quotations', label: 'Quotations', count: counts.quotations, alert: alerts.some((a) => a.tab === 'quotations') },
    { key: 'samples', label: 'Samples', count: counts.samples },
    { key: 'orders', label: 'Orders', count: counts.orders, alert: alerts.some((a) => a.tab === 'orders' && a.level === 'danger') },
    { key: 'documents', label: 'Documents', count: counts.documents, alert: alerts.some((a) => a.tab === 'documents' && a.level === 'danger') },
    { key: 'communication', label: 'Communication', count: counts.activities, alert: alerts.some((a) => a.tab === 'communication') },
    { key: 'evaluation', label: 'Rating', count: counts.evaluations },
    { key: 'verification', label: 'Verification', count: checks.length ? `${passedChecks}/${checks.length}` : undefined },
    { key: 'subscription', label: 'Plan & billing', alert: !!s.subscription?.pendingInvoice },
    { key: 'history', label: 'History' }
  ]

  const statusDialog = dialog?.type === 'status' ? dialog.status : null

  return (
    <div className="space-y-6">
      <PageHeader
        title={s.companyName}
        back="/suppliers/directory"
        breadcrumb={[
          { label: 'Suppliers', to: '/suppliers' },
          { label: 'Directory', to: '/suppliers/directory' },
          { label: s.companyName }
        ]}
        actions={
          <>
            {perms.edit && !s.isArchived && (
              <Button icon="edit" onClick={() => navigate(`/suppliers/${id}/edit`)}>Edit</Button>
            )}
            {perms.approve && !s.isArchived && (
              <Button variant="secondary" icon="star" onClick={rateSupplier}>Rate supplier</Button>
            )}
            <StatusMenu targets={targets} onPick={(status) => setDialog({ type: 'status', status })} />
            {perms.remove && !s.isArchived && (
              <Button variant="secondary" icon="archive" onClick={() => setDialog({ type: 'archive' })}>Archive</Button>
            )}
            {perms.remove && s.isArchived && (
              <Button variant="success" icon="restore" loading={busy && !dialog} onClick={doRestore}>Restore</Button>
            )}
            {perms.isMainAdmin && s.isArchived && (
              <Button variant="danger" icon="trash" onClick={() => setDialog({ type: 'delete' })}>Delete permanently</Button>
            )}
          </>
        }
      />

      {s.isArchived && (
        <div className="flex items-start gap-3 rounded-xl border border-gray-300 bg-gray-800 px-5 py-3 text-sm text-white">
          <Icon name="archive" className="mt-0.5 h-5 w-5 flex-shrink-0" />
          <div>
            <p className="font-semibold">This supplier is archived and read-only.</p>
            <p className="text-gray-300">
              Archived {fmtDate(s.archivedAt)}{s.archivedBy ? ` by ${userName(s.archivedBy)}` : ''}
              {s.archiveReason ? ` — ${s.archiveReason}` : ''}. Restore it to make changes.
            </p>
          </div>
        </div>
      )}

      {/* Header card */}
      <Card>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-start">
          <div className="flex min-w-0 flex-1 items-start gap-4">
            <Avatar name={s.companyName} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-md bg-gray-100 px-2 py-0.5 font-mono text-xs font-semibold text-gray-600">{s.supplierCode}</span>
                <SupplierStatusBadge status={s.status} archived={s.isArchived} />
                <span className="text-xs font-semibold uppercase tracking-wide text-gray-500">{SUPPLIER_TYPES[s.supplierType] || s.supplierType}</span>
                <button onClick={() => setTab('subscription')} title="Plan & billing" className={`rounded-full px-2 py-0.5 text-xs font-semibold ${SUBSCRIPTION_PLANS[effectivePlan(s)].badge}`}>
                  {SUBSCRIPTION_PLANS[effectivePlan(s)].label} plan
                </button>
              </div>
              <h3 className="mt-1.5 text-xl font-bold text-gray-900">{s.companyName}</h3>
              {s.companyNameChinese && <p className="text-sm text-gray-600">{s.companyNameChinese}</p>}
              <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-600">
                {location && <span className="flex items-center gap-1"><Icon name="location" className="h-4 w-4 text-gray-400" />{location}</span>}
                {s.website && (
                  <a href={/^https?:\/\//i.test(s.website) ? s.website : `https://${s.website}`} target="_blank" rel="noopener noreferrer" className="flex items-center gap-1 text-blue-600 hover:underline">
                    <Icon name="globe" className="h-4 w-4" />{s.website.replace(/^https?:\/\//i, '')}
                  </a>
                )}
              </div>
              {s.status === 'verified' && s.verification?.verifiedAt && (
                <p className="mt-2 flex items-center gap-1 text-xs font-medium text-emerald-700">
                  <Icon name="shield" className="h-4 w-4" />
                  Verified by {userName(s.verification.verifiedBy)} on {fmtDate(s.verification.verifiedAt)}
                </p>
              )}
              {s.status === 'rejected' && (
                <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                  <b>Rejected</b>{s.verification?.rejectedBy ? ` by ${userName(s.verification.rejectedBy)}` : ''}
                  {s.verification?.rejectedAt ? ` on ${fmtDate(s.verification.rejectedAt)}` : ''}
                  {s.verification?.rejectionReason ? `: ${s.verification.rejectionReason}` : ''}
                </p>
              )}
              {s.status !== 'rejected' && s.statusReason && (
                <p className="mt-2 text-xs text-gray-500">Status note: {s.statusReason}</p>
              )}
            </div>
          </div>

          <div className="grid flex-shrink-0 gap-4 border-t border-gray-100 pt-4 text-sm sm:grid-cols-3 lg:w-[460px] lg:grid-cols-1 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0 xl:w-[520px] xl:grid-cols-3">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Primary contact</p>
              {primary ? (
                <div className="mt-1 space-y-0.5">
                  <p className="font-semibold text-gray-900">{primary.name}</p>
                  {primary.designation && <p className="text-xs text-gray-500">{primary.designation}</p>}
                  {primary.phone && <p className="text-xs text-gray-600">{primary.phone}</p>}
                  {primary.email && <a href={`mailto:${primary.email}`} className="block truncate text-xs text-blue-600 hover:underline">{primary.email}</a>}
                  {primary.wechatId && <p className="text-xs text-gray-600">WeChat: {primary.wechatId}</p>}
                </div>
              ) : (
                <p className="mt-1 text-gray-400">No contact</p>
              )}
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Assigned to</p>
              <p className="mt-1 font-semibold text-gray-900">{s.assignedTo ? userName(s.assignedTo) : <span className="font-normal text-gray-400">Unassigned</span>}</p>
            </div>
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">Rating</p>
              <button type="button" onClick={() => setTab('evaluation')} title="View rating details" className="mt-1 flex flex-wrap items-center gap-1.5 text-left">
                <Rating value={s.rating?.average} count={s.rating?.count || undefined} />
                <GradeChip value={s.rating?.average} />
              </button>
              {s.rating?.recommendation && <RecommendationBadge value={s.rating.recommendation} className="mt-1.5" />}
              {s.rating?.lastEvaluatedAt && <p className="mt-1 text-xs text-gray-400">Last rated {fmtDate(s.rating.lastEvaluatedAt)}</p>}
              {perms.approve && !s.isArchived && !s.rating?.count && (
                <button type="button" onClick={rateSupplier} className="mt-1 text-xs font-semibold text-[#F41703] hover:underline">Rate now →</button>
              )}
            </div>
          </div>
        </div>
      </Card>

      <PortalAccountPanel supplier={s} completion={profileCompletion} perms={perms} onChanged={onChanged} />

      {alerts.length > 0 && (
        <div className="grid gap-2 md:grid-cols-2">
          {alerts.map((a, i) => (
            <Alert key={i} level={a.level} onClick={a.tab ? () => setTab(a.tab) : undefined}>
              {a.message}
            </Alert>
          ))}
        </div>
      )}

      <div>
        <Tabs tabs={tabs} active={activeTab} onChange={setTab} />
        <div className="pt-6">
          <TabComponent
            key={`${activeTab}-${s._id}`}
            supplier={s}
            counts={counts}
            perms={perms}
            readOnly={!!s.isArchived}
            onChanged={onChanged}
          />
        </div>
      </div>

      <ConfirmModal
        open={statusDialog === 'verified'}
        title="Verify supplier"
        tone="success"
        confirmLabel="Verify supplier"
        busy={busy}
        message={
          <div className="space-y-2">
            <p>Marking <b>{s.companyName}</b> as verified records you as the authorized reviewer.</p>
            <p>All verification checks must be passed or marked N/A, with at least one passed and none failed ({passedChecks}/{checks.length} resolved). Review the checklist in the Verification tab first.</p>
          </div>
        }
        onConfirm={() => confirmStatus('')}
        onClose={() => setDialog(null)}
      />
      <ConfirmModal
        open={statusDialog === 'rejected'}
        title="Reject supplier"
        confirmLabel="Reject supplier"
        busy={busy}
        message={<p>The supplier did not pass review. The reason is stored in the record and audit history.</p>}
        reasonLabel="Reason for rejection"
        reasonRequired
        onConfirm={confirmStatus}
        onClose={() => setDialog(null)}
      />
      <ConfirmModal
        open={!!statusDialog && !['verified', 'rejected'].includes(statusDialog)}
        title={statusDialog ? `Mark as ${SUPPLIER_STATUS[statusDialog]?.label}` : ''}
        tone="primary"
        confirmLabel="Update status"
        busy={busy}
        message={
          <p>
            Change status from <b>{SUPPLIER_STATUS[s.status]?.label}</b> to <b>{SUPPLIER_STATUS[statusDialog]?.label}</b>.
            {s.status === 'verified' && ' This withdraws the supplier\'s verified status.'}
          </p>
        }
        reasonLabel="Note (optional)"
        onConfirm={confirmStatus}
        onClose={() => setDialog(null)}
      />
      <ConfirmModal
        open={dialog?.type === 'archive'}
        title="Archive supplier"
        tone="danger"
        confirmLabel="Archive"
        busy={busy}
        message={<p>Archived suppliers are hidden from the directory and become read-only. All history is kept and the record can be restored later.</p>}
        reasonLabel="Reason (optional)"
        onConfirm={confirmArchive}
        onClose={() => setDialog(null)}
      />
      <ConfirmModal
        open={dialog?.type === 'delete'}
        title="Delete supplier permanently"
        tone="danger"
        confirmLabel="Delete permanently"
        busy={busy}
        message={
          <p>
            This permanently deletes <b>{s.companyName}</b> with all its products, quotations, samples, orders, documents, evaluations and notes.
            This cannot be undone. The audit trail entry is kept.
          </p>
        }
        onConfirm={confirmDelete}
        onClose={() => setDialog(null)}
      />
    </div>
  )
}

export default SupplierProfile
