import React, { useCallback, useEffect, useMemo, useState } from 'react'
import {
  apiError,
  cancelSubscriptionInvoice,
  getSupplierSubscription,
  markSubscriptionInvoicePaid,
  recordSupplierSetupFee,
  resolveSubscriptionPayment,
  setSupplierPlan,
  syncSubscriptionPayment
} from '../../../services/supplierApi'
import {
  INVOICE_KIND,
  INVOICE_STATUS,
  PAYMENT_METHODS,
  SUBSCRIPTION_PLANS,
  fmtDate,
  fmtINR,
  toInputDate,
  userName
} from '../../../utils/supplierConstants'
import { Badge, Button, Card, Checkbox, ConfirmModal, EmptyState, ErrorBanner, Field, Icon, Input, Modal, PageLoader, Select, Textarea, cx, toast } from '../../../components/suppliers/ui'

const METHOD_OPTIONS = Object.entries(PAYMENT_METHODS)
  .filter(([k]) => k !== 'online_gateway')
  .map(([value, label]) => ({ value, label }))

const RZP_METHOD = { card: 'Card', upi: 'UPI', netbanking: 'Net banking', wallet: 'Wallet', emi: 'EMI', paylater: 'Pay later' }
const ATTENTION_REASON = {
  paid_after_cancel: 'paid after the invoice was cancelled',
  duplicate_payment: 'paid twice (the invoice was already paid)'
}
const razorpayUrl = (paymentId) => `https://dashboard.razorpay.com/app/payments/${paymentId}`

// Online payment provider status, shown to the team
const GatewayStatus = ({ gateway }) => {
  if (!gateway) return null
  if (!gateway.enabled) return <Badge className="bg-gray-100 text-gray-600" title="Set RAZORPAY_KEY_ID and RAZORPAY_KEY_SECRET on the server to accept online payments">Online payments off</Badge>
  return (
    <span className="inline-flex flex-wrap items-center gap-1.5">
      <Badge className={gateway.mode === 'live' ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'}>Razorpay · {gateway.mode === 'live' ? 'Live' : 'Test mode'}</Badge>
      {!gateway.webhookConfigured && <Badge className="bg-red-50 text-red-700" title="Set RAZORPAY_WEBHOOK_SECRET and add the webhook in the Razorpay dashboard so payments confirm even if the supplier closes the browser">Webhook not set</Badge>}
    </span>
  )
}

/* ---------------- resolve a payment flagged for refund ---------------- */
const ResolvePaymentModal = ({ invoice, gatewayEnabled, busy, onSubmit, onClose }) => {
  const [action, setAction] = useState('refund')
  const [note, setNote] = useState('')
  useEffect(() => {
    if (invoice) { setAction(gatewayEnabled ? 'refund' : 'dismiss'); setNote('') }
  }, [invoice, gatewayEnabled])
  const att = invoice?.attention
  return (
    <Modal
      open={!!invoice}
      size="sm"
      title="Payment needs attention"
      subtitle={invoice ? `${invoice.invoiceNumber} · ${invoice.planName}` : ''}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={action === 'refund' ? 'danger' : 'primary'} loading={busy} disabled={action === 'dismiss' && !note.trim()} onClick={() => onSubmit({ action, note })}>
            {action === 'refund' ? `Refund ${fmtINR(att?.amount, invoice?.currency)}` : 'Mark as resolved'}
          </Button>
        </>
      }
    >
      {att && (
        <div className="space-y-4 text-sm">
          <p className="text-gray-700">
            The supplier {ATTENTION_REASON[att.reason] || 'made a payment that could not be applied'}: <b>{fmtINR(att.amount, att.currency || invoice.currency)}</b>,
            Razorpay payment{' '}
            <a href={razorpayUrl(att.paymentId)} target="_blank" rel="noopener noreferrer" className="font-mono text-blue-600 hover:underline">{att.paymentId}</a>.
          </p>
          <div className="space-y-2">
            {gatewayEnabled && (
              <label className="flex items-start gap-2">
                <input type="radio" checked={action === 'refund'} onChange={() => setAction('refund')} className="mt-1 text-[#F41703] focus:ring-[#F41703]" />
                <span><b>Refund through Razorpay</b><span className="block text-xs text-gray-500">The full amount goes back to the supplier's original payment method in 5–7 working days.</span></span>
              </label>
            )}
            <label className="flex items-start gap-2">
              <input type="radio" checked={action === 'dismiss'} onChange={() => setAction('dismiss')} className="mt-1 text-[#F41703] focus:ring-[#F41703]" />
              <span><b>Handled another way</b><span className="block text-xs text-gray-500">e.g. refunded from the Razorpay dashboard, or the plan was set manually with "Set plan".</span></span>
            </label>
          </div>
          <Field label={action === 'refund' ? 'Note (optional)' : 'How was it handled?'} required={action === 'dismiss'}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        </div>
      )}
    </Modal>
  )
}

const freeMonths = (n) => `${n} month${n === 1 ? '' : 's'} free`

const LIMIT_LABELS = [
  ['products', 'Product listings'],
  ['imagesPerProduct', 'Images per product'],
  ['featuredProducts', 'Featured products'],
  ['brochures', 'Brochures'],
  ['highlights', 'Storefront highlights']
]
const FEATURE_LABELS = [
  ['companyLogo', 'Company logo'],
  ['productSpecifications', 'Product specifications'],
  ['verificationBadge', 'Verification badge'],
  ['brandPresentation', 'Enhanced brand presentation'],
  ['featuredPlacement', 'Featured placement'],
  ['promotionalMedia', 'Brochures & promotional media'],
  ['categoryInsights', 'Category visibility insights'],
  ['customStorefront', 'Customized storefront'],
  ['bulkUpload', 'Bulk product upload'],
  ['accountManager', 'Dedicated account manager'],
  ['performanceReview', 'Periodic performance review']
]

const PlanPill = ({ plan, name }) => (
  <Badge className={cx('text-sm', SUBSCRIPTION_PLANS[plan]?.badge)}>
    <Icon name="star" className="mr-1 h-3.5 w-3.5" />
    {name || SUBSCRIPTION_PLANS[plan]?.label || 'Free'}
  </Badge>
)

/* ---------------- record payment ---------------- */
const PaymentModal = ({ invoice, busy, onSubmit, onClose }) => {
  const [v, setV] = useState({ paymentMethod: 'bank_transfer', paymentReference: '', paidAt: toInputDate(new Date()) })
  useEffect(() => {
    if (invoice) setV({ paymentMethod: invoice.amount === 0 ? 'waived' : 'bank_transfer', paymentReference: '', paidAt: toInputDate(new Date()) })
  }, [invoice])
  return (
    <Modal
      open={!!invoice}
      size="sm"
      title="Record payment"
      subtitle={invoice ? `${invoice.invoiceNumber} · ${invoice.planName} · ${fmtINR(invoice.amount, invoice.currency)}` : ''}
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant="success" icon="check" loading={busy} onClick={() => onSubmit(v)}>Mark as paid &amp; activate</Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="Payment method" required>
          <Select value={v.paymentMethod} onChange={(e) => setV({ ...v, paymentMethod: e.target.value })} options={METHOD_OPTIONS} />
        </Field>
        <Field label="Reference" hint="UTR / transaction ID / cheque number">
          <Input value={v.paymentReference} onChange={(e) => setV({ ...v, paymentReference: e.target.value })} maxLength={120} />
        </Field>
        <Field label="Payment date">
          <Input type="date" value={v.paidAt} max={toInputDate(new Date())} onChange={(e) => setV({ ...v, paidAt: e.target.value })} />
        </Field>
        {invoice?.bonusMonths > 0 && (
          <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
            First-purchase offer: {freeMonths(invoice.bonusMonths)} is added after the paid period.
          </p>
        )}
        <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
          The plan activates immediately. Renewals of the same plan extend the current billing period.
        </p>
      </div>
    </Modal>
  )
}

/* ---------------- platform setup fee ---------------- */
const SetupFeeModal = ({ open, due, currency, busy, onSubmit, onClose }) => {
  const [v, setV] = useState({ amount: '', paymentMethod: 'bank_transfer', paymentReference: '', note: '' })
  useEffect(() => {
    if (open) setV({ amount: '', paymentMethod: 'bank_transfer', paymentReference: '', note: '' })
  }, [open])
  const charged = v.amount === '' ? due : Number(v.amount)
  return (
    <Modal
      open={open}
      title="Record setup fee"
      subtitle="One-time platform fee, paid once for life. The supplier's products can be published once it is recorded."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="success"
            icon="check"
            loading={busy}
            onClick={() => onSubmit({ amount: v.amount === '' ? undefined : Number(v.amount), paymentMethod: charged === 0 ? 'waived' : v.paymentMethod, paymentReference: v.paymentReference, note: v.note })}
          >
            Record {fmtINR(charged, currency)}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={`Amount received (${currency} ¥)`} hint={`Setup fee due ${fmtINR(due, currency)}. Enter 0 to waive it.`}>
          <Input type="number" min={0} value={v.amount} placeholder={String(due)} onChange={(e) => setV({ ...v, amount: e.target.value })} />
        </Field>
        <Field label="Payment method">
          <Select value={charged === 0 ? 'waived' : v.paymentMethod} disabled={charged === 0} onChange={(e) => setV({ ...v, paymentMethod: e.target.value })} options={METHOD_OPTIONS} />
        </Field>
        <Field label="Payment reference" className="sm:col-span-2">
          <Input value={v.paymentReference} onChange={(e) => setV({ ...v, paymentReference: e.target.value })} placeholder="UTR / transaction ID" />
        </Field>
        <Field label="Note" className="sm:col-span-2">
          <Textarea rows={2} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder="Optional" />
        </Field>
      </div>
    </Modal>
  )
}

/* ---------------- change plan ---------------- */
const PLAN_PERIODS = [3, 6, 12]
const ChangePlanModal = ({ open, plans, current, offer, setupCovered = 0, busy, onSubmit, onClose }) => {
  const [v, setV] = useState({ plan: 'basic', months: 3, amount: '', paymentMethod: 'bank_transfer', paymentReference: '', note: '', applyOffer: true })
  useEffect(() => {
    if (open) setV({ plan: current === 'enterprise' ? 'enterprise' : 'professional', months: 3, amount: '', paymentMethod: 'bank_transfer', paymentReference: '', note: '', applyOffer: true })
  }, [open, current])

  const plan = plans.find((p) => p.key === v.plan)
  const planPrice = plan ? plan.price * (Number(v.months) || 3) : 0
  // The one-time setup fee still owed for this plan (only the difference if a lower one was paid)
  const setupDue = plan ? Math.max((plan.setupFee || 0) - setupCovered, 0) : 0
  const listPrice = planPrice + setupDue
  const free = v.plan === 'free'
  const charged = v.amount === '' ? listPrice : Number(v.amount)

  return (
    <Modal
      open={open}
      title="Set plan"
      subtitle="For payments received outside the website, complimentary plans, or moving a supplier back to Free."
      onClose={onClose}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant={free ? 'danger' : 'primary'}
            loading={busy}
            disabled={free && !v.note.trim()}
            onClick={() =>
              onSubmit(
                free
                  ? { plan: 'free', note: v.note }
                  : { plan: v.plan, months: Number(v.months) || 3, amount: v.amount === '' ? undefined : Number(v.amount), paymentMethod: charged === 0 ? 'waived' : v.paymentMethod, paymentReference: v.paymentReference, note: v.note, applyOffer: !!offer && charged > 0 && v.applyOffer }
              )
            }
          >
            {free ? 'Move to Free' : `Activate ${plan?.shortName || ''}`}
          </Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Plan" required>
          <Select value={v.plan} onChange={(e) => setV({ ...v, plan: e.target.value, amount: '' })} options={plans.map((p) => ({ value: p.key, label: `${p.name} · ${fmtINR(p.price, p.currency)}/month` }))} />
        </Field>
        {!free && (
          <Field label="Duration (months)" required>
            <Select value={v.months} onChange={(e) => setV({ ...v, months: e.target.value, amount: '' })} options={PLAN_PERIODS.map((m) => ({ value: m, label: `${m} months` }))} />
          </Field>
        )}
        {!free && (
          <>
            <Field label="Amount charged (CNY ¥)" hint={setupDue > 0 ? `Plan ${fmtINR(planPrice)} + one-time setup fee ${fmtINR(setupDue)} = ${fmtINR(listPrice)}. Enter 0 for a complimentary plan.` : `List price ${fmtINR(listPrice)}. Enter 0 for a complimentary plan.`}>
              <Input type="number" min={0} value={v.amount} placeholder={String(listPrice)} onChange={(e) => setV({ ...v, amount: e.target.value })} />
            </Field>
            <Field label="Payment method">
              <Select value={charged === 0 ? 'waived' : v.paymentMethod} disabled={charged === 0} onChange={(e) => setV({ ...v, paymentMethod: e.target.value })} options={METHOD_OPTIONS} />
            </Field>
            <Field label="Payment reference" className="sm:col-span-2">
              <Input value={v.paymentReference} onChange={(e) => setV({ ...v, paymentReference: e.target.value })} placeholder="UTR / transaction ID" />
            </Field>
          </>
        )}
        {!free && offer && charged > 0 && (
          <div className="rounded-lg bg-emerald-50 px-3 py-2 sm:col-span-2">
            <Checkbox
              label={`Add the first-purchase offer (+ ${freeMonths(offer.freeMonths)})`}
              hint="This supplier has not paid for a plan before."
              checked={v.applyOffer}
              onChange={(checked) => setV({ ...v, applyOffer: checked })}
            />
          </div>
        )}
        <Field label={free ? 'Reason' : 'Note'} required={free} className="sm:col-span-2">
          <Textarea rows={2} value={v.note} onChange={(e) => setV({ ...v, note: e.target.value })} placeholder={free ? 'e.g. Payment reversed' : 'Optional, e.g. Trade fair offer'} />
        </Field>
        <p className={cx('rounded-lg px-3 py-2 text-xs sm:col-span-2', free ? 'bg-red-50 text-red-700' : 'bg-indigo-50 text-indigo-800')}>
          {free
            ? 'The supplier loses paid features immediately and any pending invoice is cancelled. Existing products stay listed.'
            : `A paid invoice is recorded and the plan starts today. Any pending invoice is cancelled.${setupDue > 0 ? ' The setup fee is marked as paid.' : ''}`}
        </p>
      </div>
    </Modal>
  )
}

/* ---------------- tab ---------------- */
const SubscriptionTab = ({ supplier, perms, readOnly, onChanged }) => {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState(null)
  const [cancelling, setCancelling] = useState(null)
  const [changing, setChanging] = useState(false)
  const [resolving, setResolving] = useState(null)
  const [recordingSetup, setRecordingSetup] = useState(false)

  const canManage = perms.approve && !readOnly

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await getSupplierSubscription(supplier._id)
      setInfo(res.data)
    } catch (err) {
      setError(apiError(err, 'Could not load the subscription'))
    }
  }, [supplier._id])

  useEffect(() => { load() }, [load])

  const run = async (fn, done) => {
    setBusy(true)
    try {
      const res = await fn()
      toast(res.message)
      setInfo(res.data)
      done()
      onChanged()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const currentPlan = useMemo(() => info?.plans.find((p) => p.key === info.subscription.plan), [info])

  if (!info) return error ? <ErrorBanner message={error} onRetry={load} /> : <PageLoader />

  const { subscription: sub, invoices, plans, gateway, offer } = info
  const pending = sub.pendingInvoice
  const attention = invoices.filter((i) => i.attention?.reason && !i.attention.resolvedAt)
  const hasOnline = (i) => !!i.gateway?.orderId || (i.paymentAttempts || []).length > 0
  const paid = sub.plan !== 'free'
  const setup = sub.setup || { live: true, due: 0, covered: 0 }

  return (
    <div className="space-y-6">
      {attention.map((i) => (
        <div key={i._id} className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 md:flex-row md:items-center md:justify-between">
          <div className="text-sm text-red-800">
            <p className="font-semibold">Payment needs a refund or manual activation</p>
            <p className="mt-0.5">
              {fmtINR(i.attention.amount, i.attention.currency || i.currency)} for <span className="font-mono">{i.invoiceNumber}</span> ({i.planName}) was {ATTENTION_REASON[i.attention.reason] || 'received but not applied'} · {fmtDate(i.attention.at)}
            </p>
          </div>
          {canManage && <Button size="sm" variant="danger" onClick={() => setResolving(i)}>Resolve</Button>}
        </div>
      ))}

      <div className={cx('flex flex-col gap-3 rounded-xl border p-4 md:flex-row md:items-center md:justify-between', setup.live ? 'border-emerald-200 bg-emerald-50' : 'border-amber-200 bg-amber-50')}>
        <div className={cx('text-sm', setup.live ? 'text-emerald-800' : 'text-amber-900')}>
          <p className="font-semibold">{setup.live ? 'Platform setup fee paid · supplier can be live on the website' : `Platform setup fee due: ${fmtINR(setup.due, sub.currency)}`}</p>
          <p className="mt-0.5">
            {setup.live
              ? `One-time, lifetime fee${setup.paidAt ? ` · paid ${fmtDate(setup.paidAt)}` : ''} · ${fmtINR(setup.covered, sub.currency)} covered.`
              : "None of this supplier's products can be published on the website until it is paid. The supplier can pay online from their portal, or record an offline payment here."}
          </p>
        </div>
        {canManage && !setup.live && !paid && (
          <Button size="sm" variant="success" icon="check" className="flex-shrink-0" onClick={() => setRecordingSetup(true)}>Record setup fee</Button>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card
          className="lg:col-span-2"
          title="Current plan"
          actions={canManage && <Button size="sm" icon="edit" onClick={() => setChanging(true)}>Set plan</Button>}
        >
          <div className="flex flex-wrap items-center gap-3">
            <PlanPill plan={sub.plan} name={sub.planName} />
            <span className="text-lg font-bold text-gray-900">{fmtINR(sub.price, sub.currency)}<span className="text-sm font-normal text-gray-500"> / month</span></span>
            {sub.status !== 'active' && <Badge className="bg-gray-100 text-gray-600">{sub.lastPaidPlanName} {sub.status}</Badge>}
          </div>
          <dl className="mt-5 grid gap-4 text-sm sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Billing period</dt>
              <dd className="mt-1 text-gray-900">{paid ? `${fmtDate(sub.currentPeriodStart)} – ${fmtDate(sub.currentPeriodEnd)}` : '—'}</dd>
              {paid && sub.daysLeft !== null && <dd className={cx('text-xs', sub.daysLeft <= 7 ? 'text-amber-600' : 'text-gray-500')}>{sub.daysLeft} days left</dd>}
              {sub.bonusEnd && <dd className="text-xs text-emerald-700">Free month: {fmtDate(sub.bonusStart)} – {fmtDate(sub.bonusEnd)}</dd>}
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Last payment</dt>
              <dd className="mt-1 text-gray-900">{sub.lastPaymentAt ? fmtDate(sub.lastPaymentAt) : '—'}</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Placement priority</dt>
              <dd className="mt-1 text-gray-900">{sub.features.placementPriority} / 3</dd>
            </div>
            <div>
              <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">Transaction commission</dt>
              <dd className="mt-1 text-gray-900">{sub.commissionPercent != null ? `${sub.commissionPercent}% of CIF` : '—'}</dd>
            </div>
          </dl>
          {paid && (sub.cancelAtPeriodEnd || sub.scheduledPlan) && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
              Supplier scheduled a change: the {sub.planName} ends on {fmtDate(sub.currentPeriodEnd)}
              {sub.scheduledPlan ? `, then an invoice is raised for the ${sub.scheduledPlanName}.` : ', then the account moves to Free.'}
            </p>
          )}
          {sub.status !== 'active' && !paid && sub.endedAt && (
            <p className="mt-4 text-sm text-gray-500">The {sub.lastPaidPlanName} ended on {fmtDate(sub.endedAt)}.</p>
          )}
          {offer && (
            <p className="mt-4 rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800">
              Can use the first-purchase offer: the first paid plan comes with {freeMonths(offer.freeMonths)}{offer.endsAt ? `, until ${fmtDate(offer.endsAt)}` : ''}.
            </p>
          )}
          {sub.features.accountManager && (
            <p className="mt-4 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-700">
              <Icon name="users" className="h-4 w-4 text-gray-400" />
              Account manager (shown to the supplier):{' '}
              {supplier.assignedTo ? <b>{userName(supplier.assignedTo)}</b> : <span className="text-amber-700">not assigned. Set an owner on this supplier.</span>}
            </p>
          )}
        </Card>

        <Card title="Plan entitlements" bodyClassName="p-5">
          {currentPlan && (
            <div className="space-y-3 text-sm">
              {LIMIT_LABELS.filter(([k]) => currentPlan.limits[k] > 0).map(([k, label]) => (
                <div key={k} className="flex justify-between"><span className="text-gray-600">{label}</span><span className="font-semibold text-gray-900">{currentPlan.limits[k]}</span></div>
              ))}
              <div className="border-t border-gray-100 pt-3">
                <div className="flex flex-wrap gap-1.5">
                  {FEATURE_LABELS.filter(([k]) => currentPlan.features[k]).map(([k, label]) => (
                    <span key={k} className="rounded bg-emerald-50 px-2 py-0.5 text-xs text-emerald-700">{label}</span>
                  ))}
                  {!FEATURE_LABELS.some(([k]) => currentPlan.features[k]) && <span className="text-xs text-gray-500">Basic presence only</span>}
                </div>
                <p className="mt-2 text-xs text-gray-500">Analytics: {currentPlan.features.analytics} · Support: {currentPlan.features.support}</p>
              </div>
            </div>
          )}
        </Card>
      </div>

      {pending && (
        <div className="flex flex-col gap-4 rounded-xl border border-amber-200 bg-amber-50 p-5 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="font-semibold text-gray-900">
              Awaiting payment: {pending.planName} · <span className="font-mono">{pending.invoiceNumber}</span>
            </p>
            <p className="mt-0.5 text-sm text-gray-700">
              {fmtINR(pending.amount, pending.currency)}
              {pending.credit > 0 && ` (after ${fmtINR(pending.credit, pending.currency)} credit)`}
              {pending.product !== 'setup' && pending.setupFee > 0 && ` · incl. ${fmtINR(pending.setupFee, pending.currency)} setup fee`} · requested {fmtDate(pending.createdAt)}
              {pending.requestedByName ? ` by ${pending.requestedByName}` : ''} · due {fmtDate(pending.dueDate)}
            </p>
            {pending.bonusMonths > 0 && <p className="mt-0.5 text-sm font-medium text-emerald-700">First-purchase offer: + {freeMonths(pending.bonusMonths)} once paid</p>}
            <p className="mt-1 text-xs text-gray-500">
              {gateway?.enabled
                ? 'The supplier can pay online with Razorpay from their portal; the plan then activates automatically. For a bank transfer or other offline payment, record it here.'
                : 'Contact the supplier with payment details, then record the payment here to activate the plan.'}
            </p>
            {(() => {
              const detail = invoices.find((x) => x._id === pending._id)
              const failed = (detail?.paymentAttempts || []).filter((a) => a.status === 'failed')
              return failed.length > 0 && (
                <p className="mt-1 text-xs text-red-700">
                  {failed.length} failed online attempt{failed.length > 1 ? 's' : ''} · last: {failed[failed.length - 1].errorDescription || 'declined'} ({fmtDate(failed[failed.length - 1].at)})
                </p>
              )
            })()}
          </div>
          {canManage && (
            <div className="flex flex-shrink-0 flex-wrap gap-2">
              {gateway?.enabled && hasOnline(invoices.find((x) => x._id === pending._id) || {}) && (
                <Button variant="secondary" icon="refresh" loading={busy} onClick={() => run(() => syncSubscriptionPayment(supplier._id, pending._id), () => {})}>Check Razorpay</Button>
              )}
              <Button variant="secondary" onClick={() => setCancelling(pending)}>Cancel invoice</Button>
              <Button variant="success" icon="check" onClick={() => setPaying(pending)}>Record payment</Button>
            </div>
          )}
        </div>
      )}

      <Card title="Invoices" subtitle="Plan purchases, renewals and payments" actions={<GatewayStatus gateway={gateway} />} noBody>
        {invoices.length === 0 ? (
          <EmptyState compact icon="doc" title="No invoices yet" message="Invoices appear here when the supplier chooses a plan or the team sets one." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                <tr>
                  <th className="px-6 py-3">Invoice</th>
                  <th className="px-4 py-3">Plan</th>
                  <th className="px-4 py-3">Amount</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Payment</th>
                  <th className="px-6 py-3 text-right"><span className="sr-only">Actions</span></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {invoices.map((i) => {
                  const st = INVOICE_STATUS[i.status] || INVOICE_STATUS.pending
                  return (
                    <tr key={i._id} className="align-top">
                      <td className="px-6 py-3">
                        <p className="font-mono font-medium text-gray-900">{i.invoiceNumber}</p>
                        <p className="text-xs text-gray-500">{fmtDate(i.createdAt)} · {INVOICE_KIND[i.kind] || i.kind}{i.requestedByName ? ` · ${i.requestedByName}` : ''}</p>
                      </td>
                      <td className="px-4 py-3 text-gray-700">{i.planName}{i.product !== 'setup' && i.months > 1 ? ` · ${i.months} months` : ''}
                        {i.product !== 'setup' && i.setupFee > 0 && <p className="text-xs text-gray-500">incl. {fmtINR(i.setupFee, i.currency)} setup fee</p>}
                        {i.bonusMonths > 0 && i.status !== 'cancelled' && <p className="text-xs font-medium text-emerald-700">+ {freeMonths(i.bonusMonths)}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3">
                        <p className="font-semibold text-gray-900">{fmtINR(i.amount, i.currency)}</p>
                        {i.credit > 0 && <p className="text-xs text-gray-500">list {fmtINR(i.listPrice, i.currency)}</p>}
                        {i.status === 'paid' && i.gateway?.chargeCurrency && i.gateway.chargeCurrency !== i.currency && (
                          <p className="text-xs text-gray-500" title={i.gateway.exchangeRate ? `1 ${i.currency} = ${i.gateway.exchangeRate} ${i.gateway.chargeCurrency}` : ''}>charged {fmtINR(i.gateway.chargeAmount, i.gateway.chargeCurrency)}</p>
                        )}
                      </td>
                      <td className="px-4 py-3"><Badge className={st.badge}>{st.label}</Badge></td>
                      <td className="px-4 py-3 text-gray-600">
                        {i.status === 'paid' ? (
                          <>
                            <p>
                              {i.gateway?.paymentId && i.paymentMethod === 'online_gateway'
                                ? `Razorpay${i.gateway.method ? ` · ${RZP_METHOD[i.gateway.method] || i.gateway.method}` : ''}`
                                : PAYMENT_METHODS[i.paymentMethod] || i.paymentMethod} · {fmtDate(i.paidAt)}
                            </p>
                            {i.gateway?.paymentId && i.paymentMethod === 'online_gateway' ? (
                              <a href={razorpayUrl(i.gateway.paymentId)} target="_blank" rel="noopener noreferrer" className="font-mono text-xs text-blue-600 hover:underline">{i.gateway.paymentId} ↗</a>
                            ) : i.paymentReference && <p className="text-xs text-gray-500">Ref {i.paymentReference}</p>}
                            <p className="text-xs text-gray-500">{fmtDate(i.periodStart)} – {fmtDate(i.periodEnd)}{i.recordedBy ? ` · by ${userName(i.recordedBy)}` : ''}</p>
                          </>
                        ) : i.status === 'cancelled' ? (
                          <p className="text-xs text-gray-500">{fmtDate(i.cancelledAt)}{i.cancelReason ? ` · ${i.cancelReason}` : ''}</p>
                        ) : (
                          <p className="text-xs">Due {fmtDate(i.dueDate)}</p>
                        )}
                        {(i.paymentAttempts || []).filter((a) => a.status !== 'created').length > 0 && (
                          <p className="mt-0.5 text-[11px] text-gray-400" title={(i.paymentAttempts || []).filter((a) => a.status !== 'created').map((a) => `${fmtDate(a.at)} · ${a.status}${a.method ? ` · ${a.method}` : ''}${a.errorDescription ? ` · ${a.errorDescription}` : ''}`).join('\n')}>
                            {(i.paymentAttempts || []).filter((a) => a.status !== 'created').length} online attempt(s)
                          </p>
                        )}
                        {i.attention?.resolvedAt && <p className="mt-0.5 text-[11px] text-gray-500">Extra payment resolved: {i.attention.resolution}</p>}
                      </td>
                      <td className="whitespace-nowrap px-6 py-3 text-right">
                        {canManage && i.status === 'pending' && (
                          <Button size="sm" variant="ghost" icon="check" onClick={() => setPaying(i)}>Record payment</Button>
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

      <PaymentModal
        invoice={paying}
        busy={busy}
        onClose={() => setPaying(null)}
        onSubmit={(v) => run(() => markSubscriptionInvoicePaid(supplier._id, paying._id, v), () => setPaying(null))}
      />
      <ConfirmModal
        open={!!cancelling}
        title="Cancel invoice"
        confirmLabel="Cancel invoice"
        busy={busy}
        message={<p>Cancel <b>{cancelling?.invoiceNumber}</b> for the {cancelling?.planName}? The supplier stays on their current plan.</p>}
        reasonLabel="Reason"
        reasonRequired
        onConfirm={(reason) => run(() => cancelSubscriptionInvoice(supplier._id, cancelling._id, reason), () => setCancelling(null))}
        onClose={() => setCancelling(null)}
      />
      <ResolvePaymentModal
        invoice={resolving}
        gatewayEnabled={!!gateway?.enabled}
        busy={busy}
        onClose={() => setResolving(null)}
        onSubmit={(body) => run(() => resolveSubscriptionPayment(supplier._id, resolving._id, body), () => setResolving(null))}
      />
      <ChangePlanModal
        open={changing}
        plans={plans}
        current={sub.plan}
        offer={offer}
        setupCovered={setup.covered || 0}
        busy={busy}
        onClose={() => setChanging(false)}
        onSubmit={(body) => run(() => setSupplierPlan(supplier._id, body), () => setChanging(false))}
      />
      <SetupFeeModal
        open={recordingSetup}
        due={setup.due}
        currency={sub.currency}
        busy={busy}
        onClose={() => setRecordingSetup(false)}
        onSubmit={(body) => run(() => recordSupplierSetupFee(supplier._id, body), () => setRecordingSetup(false))}
      />
    </div>
  )
}

export default SubscriptionTab
