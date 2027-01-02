import React, { useCallback, useEffect, useState } from 'react'
import {
  apiError,
  cancelSupplierInvoice,
  changeSupplierPlan,
  checkoutSupplierInvoice,
  getSupplierPaymentStatus,
  getSupplierSubscription,
  quoteSupplierPlan,
  resumeSupplierPlan,
  verifySupplierPayment
} from '../../../services/supplierPortalApi'
import { PAYMENT_METHOD_LABEL, openRazorpayCheckout } from '../../../utils/razorpay'
import { fmtDate } from '../../../utils/supplierOptions'
import { INVOICE_KIND, INVOICE_STATUS, PAYMENT_METHOD, chargeText, formatMoney } from '../../../utils/supplierPlans'
import PlanTable from '../../../components/supplier/PlanTable'
import OfferBanner, { freeMonthsText } from '../../../components/supplier/OfferBanner'
import { Badge, Button, Card, ConfirmDialog, ErrorBanner, ICONS, Icon, Modal, PlanBadge, Spinner, UsageMeter, cx, toast } from './ui'
import { tx, msg, Rich, plural } from '../../../utils/portalText'

const ACTION_TITLE = {
  subscribe: 'Subscribe',
  upgrade: 'Upgrade plan',
  renewal: 'Renew plan',
  downgrade: 'Change plan at renewal',
  downgrade_free: 'Move to the Free plan',
  resume: 'Keep current plan',
  setup: 'Pay platform setup fee'
}

const ONLINE_ACTIONS = ['subscribe', 'upgrade', 'renewal', 'setup']
// Actions billed for a period the supplier picks (3, 6 or 12 months)
const PERIOD_ACTIONS = ['subscribe', 'upgrade', 'renewal']
const BILLING_PERIODS = [3, 6, 12]
const wait = (ms) => new Promise((r) => setTimeout(r, ms))

const SubscriptionSection = ({ reload }) => {
  const [info, setInfo] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [quote, setQuote] = useState(null)
  const [quoting, setQuoting] = useState('')
  const [confirming, setConfirming] = useState(false)
  const [cancelling, setCancelling] = useState(false)
  const [busy, setBusy] = useState(false)
  const [paying, setPaying] = useState(false)
  // null | { stage: 'confirming' | 'success' | 'failed' | 'refund', message, planName }
  const [payResult, setPayResult] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await getSupplierSubscription()
      setInfo(res.data)
    } catch (err) {
      setError(apiError(err, 'Could not load your subscription'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const refresh = async () => {
    await load()
    reload()
  }

  const choose = async (planKey, months = quote?.months || BILLING_PERIODS[0]) => {
    setQuoting(planKey)
    try {
      const res = await quoteSupplierPlan(planKey, months)
      setQuote(res.data)
    } catch (err) {
      toast(apiError(err, 'Could not prepare this plan change'), 'error')
    } finally {
      setQuoting('')
    }
  }

  const confirmChange = async () => {
    setConfirming(true)
    try {
      const res = await changeSupplierPlan(quote.plan, quote.months)
      setQuote(null)
      const invoice = res.data?.invoice
      if (invoice && invoice.amount > 0 && info?.paymentsEnabled) {
        await refresh()
        await startPayment(invoice)
      } else {
        toast(res.message || 'Plan updated')
        await refresh()
      }
    } catch (err) {
      toast(apiError(err, 'Could not change your plan'), 'error')
    } finally {
      setConfirming(false)
    }
  }

  const resume = async () => {
    setBusy(true)
    try {
      const res = await resumeSupplierPlan()
      toast(res.message || 'Your plan will continue')
      await refresh()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const cancelInvoice = async () => {
    setBusy(true)
    try {
      await cancelSupplierInvoice(info.subscription.pendingInvoice._id)
      toast('Plan request cancelled')
      setCancelling(false)
      await refresh()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  // After checkout: the server may still be confirming with the bank, so poll briefly
  const confirmPayment = async (invoice, first) => {
    let state = first?.state
    let message = first?.message
    for (let i = 0; state === 'pending' && i < 10; i += 1) {
      await wait(3000)
      try {
        const res = await getSupplierPaymentStatus(invoice._id)
        state = res.data.state
        message = res.data.message || message
      } catch {
        // keep polling; the webhook confirms the payment server-side anyway
      }
    }
    if (state === 'paid' || state === 'already_paid') setPayResult({ stage: 'success', planName: invoice.planName, bonusMonths: invoice.bonusMonths, setup: invoice.product === 'setup', message })
    else if (state === 'refund_required') setPayResult({ stage: 'refund', planName: invoice.planName, message })
    else if (state === 'pending') setPayResult({ stage: 'pending', planName: invoice.planName, message: 'Your bank is taking longer than usual to confirm. If money was deducted, your plan activates automatically within a few minutes and you will receive an email receipt.' })
    else setPayResult({ stage: 'failed', planName: invoice.planName, message: message || 'The payment did not go through. No money was taken.' })
    await refresh()
  }

  const startPayment = async (invoice) => {
    if (!invoice) return
    setPaying(true)
    try {
      const res = await checkoutSupplierInvoice(invoice._id)
      if (res.data?.alreadyPaid) {
        toast(res.message || 'This invoice is already paid')
        await refresh()
        return
      }
      const result = await openRazorpayCheckout(res.data)
      if (result.status === 'success') {
        setPayResult({ stage: 'confirming', planName: invoice.planName })
        let first
        try {
          first = (await verifySupplierPayment(invoice._id, result.response)).data
        } catch (err) {
          first = { state: 'pending', message: apiError(err) }
        }
        await confirmPayment(invoice, first)
      } else {
        // Closed the window: it may still have been paid (e.g. a card approved in the bank app)
        const status = await getSupplierPaymentStatus(invoice._id).then((r) => r.data).catch(() => null)
        if (status?.state === 'paid') {
          setPayResult({ stage: 'success', planName: invoice.planName, bonusMonths: invoice.bonusMonths, setup: invoice.product === 'setup', message: status.message })
          await refresh()
        } else {
          toast(result.lastError ? `Payment not completed: ${result.lastError}` : 'Payment cancelled. You can pay any time from this page.', result.lastError ? 'error' : 'success')
          await load()
        }
      }
    } catch (err) {
      toast(apiError(err, err?.message || 'Online payment is not available right now'), 'error')
    } finally {
      setPaying(false)
    }
  }

  if (loading) return <div className="flex h-64 items-center justify-center"><Spinner /></div>
  if (!info) return <ErrorBanner message={error || tx('Could not load your subscription')} onRetry={load} />

  const { subscription: sub, plans, invoices, usage, support, accountManager, nextReviewAt, paymentsEnabled, paymentMode, paymentCharge } = info
  const pending = sub.pendingInvoice
  const pendingDetail = pending ? invoices.find((i) => i._id === pending._id) || pending : null
  const paid = sub.plan !== 'free'
  const setup = sub.setup || { live: true, due: 0 }

  const actionFor = (p) => {
    if (pending?.plan === p.key) return <Button className="w-full sm:w-auto" variant="secondary" disabled>{tx('Awaiting payment')}</Button>
    if (p.key === sub.plan) {
      if (p.key === 'free' && setup.due > 0) return <Button className="w-full sm:w-auto" icon="card" loading={quoting === 'free'} onClick={() => choose('free')}>{tx('Pay setup fee')}</Button>
      if (paid && (sub.cancelAtPeriodEnd || sub.scheduledPlan)) return <Button className="w-full sm:w-auto" loading={busy} onClick={resume}>{tx('Keep this plan')}</Button>
      if (paid && sub.canRenew) return <Button className="w-full sm:w-auto" icon="refresh" loading={quoting === p.key} onClick={() => choose(p.key)}>{tx('Renew plan')}</Button>
      return <Button className="w-full sm:w-auto" variant="secondary" icon="check" disabled>{tx('Your current plan')}</Button>
    }
    if (sub.scheduledPlan === p.key || (p.key === 'free' && sub.cancelAtPeriodEnd && !sub.scheduledPlan)) {
      return <Button className="w-full sm:w-auto" variant="secondary" disabled>{tx('Starts {{date}}', { date: fmtDate(sub.currentPeriodEnd) })}</Button>
    }
    const up = p.rank > sub.rank
    return (
      <Button className="w-full sm:w-auto" variant={up ? 'primary' : 'secondary'} icon={up ? 'star' : undefined} loading={quoting === p.key} onClick={() => choose(p.key)}>
        {up ? (sub.plan === 'free' ? tx('Choose {{plan}}', { plan: tx(p.shortName) }) : tx('Upgrade to {{plan}}', { plan: tx(p.shortName) })) : tx('Switch to {{plan}}', { plan: tx(p.shortName) })}
      </Button>
    )
  }

  return (
    <div className="space-y-6">
      {!pending && <OfferBanner offer={sub.offer} />}

      {/* Not on the website until the one-time setup fee is paid */}
      {!setup.live && (
        <section className="overflow-hidden rounded-2xl border border-[#c9a96e]/50 bg-gradient-to-r from-[#1d3b5c] to-[#24527f] p-5 text-white shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-white/10 text-[#e6cd9c] ring-1 ring-white/20">
                <Icon d={ICONS.lock} className="h-5 w-5" />
              </span>
              <div>
                <p className="text-base font-semibold">{tx('Go live on IndoChinaBridge')}</p>
                <p className="mt-1 max-w-2xl text-sm text-white/80">
                  <Rich
                    text="Your company and products are not shown on the website yet. Pay the one-time platform setup fee of <b>{{amount}}</b> to go live. It is paid once, for life."
                    vars={{ amount: formatMoney(setup.due, sub.currency) }}
                    className="text-[#e6cd9c]"
                  />
                </p>
                {paid && <p className="mt-1 text-xs text-white/70">{tx('It will be added to your next plan invoice.')}</p>}
              </div>
            </div>
            {!paid && !(pending && pending.product === 'setup') && (
              <Button className="flex-shrink-0" icon="card" loading={quoting === 'free'} onClick={() => choose('free')}>
                {tx('Pay setup fee {{amount}}', { amount: formatMoney(setup.due, sub.currency) })}
              </Button>
            )}
          </div>
        </section>
      )}

      {/* Current plan */}
      <Card>
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('Your plan')}</p>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <PlanBadge plan={sub.plan} name={sub.planName} className="px-3 py-1 text-sm" />
              <span className="text-lg font-bold text-gray-900">
                {formatMoney(sub.price, sub.currency)}<span className="text-sm font-medium text-gray-500"> {tx('/ month')}</span>
              </span>
            </div>
            <div className="mt-3 flex flex-wrap gap-2 text-xs">
              <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ring-1', setup.live ? 'bg-emerald-50 text-emerald-700 ring-emerald-200' : 'bg-amber-50 text-amber-800 ring-amber-200')}>
                <Icon d={setup.live ? ICONS.check : ICONS.info} className="h-3.5 w-3.5" strokeWidth={2.2} />
                {setup.live ? tx('Setup fee paid · live on the website') : tx('Setup fee due · not on the website yet')}
              </span>
              {sub.commissionPercent > 0 && (
                <span className="inline-flex items-center rounded-full bg-gray-100 px-2.5 py-1 font-medium text-gray-700 ring-1 ring-gray-200">
                  {tx('Transaction commission: {{n}}% of CIF', { n: sub.commissionPercent })}
                </span>
              )}
            </div>

            {paid ? (
              <p className="mt-3 text-sm text-gray-600">
                <Rich text="Active until <b>{{date}}</b>" vars={{ date: fmtDate(sub.currentPeriodEnd) }} className="text-gray-900" />
                {sub.daysLeft !== null && <> · {tx('{{n}} day{{s}} left', { n: sub.daysLeft, s: plural(sub.daysLeft) })}</>}
                {sub.lastPaymentAt && <> · {tx('last payment {{date}}', { date: fmtDate(sub.lastPaymentAt) })}</>}
                {sub.bonusEnd && (
                  <span className="mt-1 block font-medium text-emerald-700">
                    {tx('Includes your free month: {{start}} – {{end}}', { start: fmtDate(sub.bonusStart), end: fmtDate(sub.bonusEnd) })}
                  </span>
                )}
              </p>
            ) : sub.status !== 'active' && sub.lastPaidPlanName ? (
              <p className="mt-3 text-sm text-gray-600">
                {tx(
                  sub.status === 'cancelled'
                    ? sub.endedAt ? 'Your {{plan}} was cancelled on {{date}}.' : 'Your {{plan}} was cancelled.'
                    : sub.endedAt ? 'Your {{plan}} expired on {{date}}.' : 'Your {{plan}} expired.',
                  { plan: tx(sub.lastPaidPlanName), date: fmtDate(sub.endedAt) }
                )}{' '}
                {tx("You're on the Free plan with its limits.")}
              </p>
            ) : (
              <p className="mt-3 text-sm text-gray-600">{tx('A basic presence on IndoChinaBridge. Upgrade to list more products and unlock brand and analytics features.')}</p>
            )}

            {paid && (sub.cancelAtPeriodEnd || sub.scheduledPlan) && (
              <div className="mt-4 flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-amber-800">
                  <Rich text="Your {{plan}} ends on <b>{{date}}</b>." vars={{ plan: tx(sub.planName), date: fmtDate(sub.currentPeriodEnd) }} />{' '}
                  {sub.scheduledPlan ? tx("You'll then be invoiced for the {{plan}}.", { plan: tx(sub.scheduledPlanName) }) : tx('Your account then moves to the Free plan.')}
                </p>
                <Button size="sm" variant="secondary" loading={busy} onClick={resume}>{tx('Keep {{plan}}', { plan: tx(sub.planName) })}</Button>
              </div>
            )}
            {paid && sub.canRenew && !sub.cancelAtPeriodEnd && !sub.scheduledPlan && !pending && (
              <div className="mt-4 flex flex-col gap-3 rounded-xl border border-sky-200 bg-sky-50 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-sky-800">{tx('Your plan is due for renewal. Renew now to keep your features without interruption.')}</p>
                <Button size="sm" icon="refresh" loading={quoting === sub.plan} onClick={() => choose(sub.plan)}>{tx('Renew now')}</Button>
              </div>
            )}

            <div className="mt-6 grid gap-5 sm:grid-cols-2">
              <UsageMeter
                label={tx('Published on website')}
                used={usage.published ?? 0}
                limit={usage.setupDue > 0 ? usage.planLimit : usage.limit}
                hint={usage.setupDue > 0
                  ? tx('{{n}} product{{s}} saved. They go live once the setup fee is paid.', { n: usage.listed, s: plural(usage.listed) })
                  : tx('{{n}} product{{s}} saved in total. Upgrade to publish more of them.', { n: usage.listed, s: plural(usage.listed) })}
              />
              {usage.featuredLimit > 0 && <UsageMeter label={tx('Featured products')} used={usage.featured} limit={usage.featuredLimit} />}
              {usage.brochureLimit > 0 && <UsageMeter label={tx('Brochures')} used={usage.brochures} limit={usage.brochureLimit} />}
              {usage.imagesPerProduct > 0 && (
                <div className="text-sm">
                  <p className="font-medium text-gray-700">{tx('Product images')}</p>
                  <p className="mt-1 text-gray-500"><Rich text="Up to <b>{{n}}</b> per product" vars={{ n: usage.imagesPerProduct }} className="text-gray-900" /></p>
                </div>
              )}
            </div>
          </div>

          <div className="space-y-3 rounded-xl bg-gray-50 p-4 text-sm">
            <div className="flex items-start gap-3">
              <Icon d={ICONS.mail} className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" />
              <div>
                <p className="font-semibold text-gray-900">{tx('Support')}</p>
                <p className="text-gray-600">{tx(support.label)}</p>
              </div>
            </div>
            {accountManager && (
              <div className="flex items-start gap-3">
                <Icon d={ICONS.user} className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                <div>
                  <p className="font-semibold text-gray-900">{tx('Account manager')}</p>
                  {accountManager.pending ? (
                    <p className="text-gray-600">{tx('We\'re assigning your dedicated account manager. They\'ll contact you shortly.')}</p>
                  ) : (
                    <>
                      <p className="text-gray-700">{tx(accountManager.name)}</p>
                      {accountManager.email && <a href={`mailto:${accountManager.email}`} className="font-medium text-[#F41703] hover:underline">{accountManager.email}</a>}
                    </>
                  )}
                </div>
              </div>
            )}
            {nextReviewAt && (
              <div className="flex items-start gap-3">
                <Icon d={ICONS.chart} className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" />
                <div>
                  <p className="font-semibold text-gray-900">{tx('Next performance review')}</p>
                  <p className="text-gray-600">{fmtDate(nextReviewAt)}</p>
                </div>
              </div>
            )}
            <div className="flex items-start gap-3">
              <Icon d={ICONS.info} className="mt-0.5 h-4 w-4 flex-shrink-0 text-gray-400" />
              <p className="text-gray-600">
                {tx('Questions about billing?')} <a href="mailto:info@indochinabridge.com" className="font-medium text-[#F41703] hover:underline">info@indochinabridge.com</a>
              </p>
            </div>
          </div>
        </div>
      </Card>

      {/* Pending invoice */}
      {pending && (
        <section className="rounded-2xl border border-amber-200 bg-amber-50/60 p-5 shadow-sm sm:p-6">
          <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
            <div className="flex items-start gap-4">
              <span className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl bg-white text-amber-600 shadow-sm ring-1 ring-amber-200">
                <Icon d={ICONS.card} className="h-5 w-5" />
              </span>
              <div>
                <p className="font-semibold text-gray-900">
                  {tx(pending.planName)} · {tx('invoice')} <span className="font-mono">{pending.invoiceNumber}</span>
                </p>
                <p className="mt-0.5 text-sm text-gray-700">
                  <Rich text="<b>{{amount}}</b> due by {{date}}" vars={{ amount: formatMoney(pending.amount, pending.currency), date: fmtDate(pending.dueDate) }} />
                  {pending.credit > 0 && <span className="text-emerald-700"> · {tx('includes {{amount}} credit', { amount: formatMoney(pending.credit, pending.currency) })}</span>}
                  {pending.product !== 'setup' && pending.setupFee > 0 && <span> · {tx('includes {{amount}} one-time setup fee', { amount: formatMoney(pending.setupFee, pending.currency) })}</span>}
                </p>
                {pending.bonusMonths > 0 && (
                  <p className="mt-1 text-sm font-medium text-emerald-700">{tx('First-purchase offer: {{free}} included after your paid period', { free: freeMonthsText(pending.bonusMonths) })}</p>
                )}
                <p className="mt-1 text-sm text-gray-600">
                  {pending.product === 'setup'
                    ? paymentsEnabled ? tx('Pay securely online and your products can go live straight away.') : tx('Our team will contact you with payment details.')
                    : paymentsEnabled
                    ? tx('Pay securely online and your plan activates instantly.')
                    : tx('Our team will contact you with payment details. Your plan starts as soon as the payment is confirmed.')}
                </p>
                {pendingDetail?.lastPaymentError && (
                  <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                    {tx('Last attempt failed: {{reason}}. No money was taken; please try again.', { reason: msg(pendingDetail.lastPaymentError.description) })}
                  </p>
                )}
                {paymentsEnabled && (
                  <p className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-gray-500">
                    <Icon d={ICONS.lock} className="h-3.5 w-3.5" strokeWidth={2.2} />
                    {chargeText(pending.amount, pending.currency, paymentCharge)
                      ? <Rich text="Secured by Razorpay · charged <b>{{inr}}</b> in Indian rupees · UPI, net banking, cards and wallets" vars={{ inr: chargeText(pending.amount, pending.currency, paymentCharge) }} />
                      : tx('Secured by Razorpay · pay in CNY with international credit or debit cards')}
                    {paymentMode === 'test' && <Badge className="bg-amber-100 text-amber-800 ring-amber-300">{tx('Test mode')}</Badge>}
                  </p>
                )}
              </div>
            </div>
            <div className="flex flex-shrink-0 gap-2">
              <Button variant="secondary" onClick={() => setCancelling(true)} disabled={busy || paying}>{tx('Cancel request')}</Button>
              {paymentsEnabled && pending.amount > 0 && (
                <Button icon="card" loading={paying} onClick={() => startPayment(pending)}>{tx('Pay {{amount}}', { amount: formatMoney(pending.amount, pending.currency) })}</Button>
              )}
            </div>
          </div>
        </section>
      )}

      {/* Plans */}
      <Card>
        <PlanTable
          plans={plans}
          currentPlan={sub.plan}
          offer={sub.offer}
          renderAction={actionFor}
          subtitle={tx('Prices are per month, billed for 3, 6 or 12 months upfront. A one-time platform setup fee applies once, for life. Upgrades start once payment is confirmed; downgrades take effect when your current billing period ends.')}
        />
      </Card>

      {/* Billing history */}
      <Card title={tx('Billing history')} subtitle={tx('Plan invoices and payments')} bodyClassName="p-0">
        {invoices.length === 0 ? (
          <p className="px-6 py-10 text-center text-sm text-gray-500">{tx('No invoices yet.')}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                <tr>
                  <th className="px-6 py-3">{tx('Invoice')}</th>
                  <th className="px-4 py-3">{tx('Plan')}</th>
                  <th className="px-4 py-3">{tx('Amount')}</th>
                  <th className="px-4 py-3">{tx('Status')}</th>
                  <th className="px-6 py-3">{tx('Period / payment')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {invoices.map((i) => {
                  const st = INVOICE_STATUS[i.status] || INVOICE_STATUS.pending
                  return (
                    <tr key={i._id} className="align-top">
                      <td className="px-6 py-3.5">
                        <p className="font-mono font-medium text-gray-900">{i.invoiceNumber}</p>
                        <p className="text-xs text-gray-500">{fmtDate(i.createdAt)} · {tx(INVOICE_KIND[i.kind] || 'Plan')}</p>
                      </td>
                      <td className="px-4 py-3.5 text-gray-700">{tx(i.planName)}{i.product !== 'setup' && i.months > 1 ? ` · ${tx('{{n}} months', { n: i.months })}` : ''}
                        {i.product !== 'setup' && i.setupFee > 0 && <p className="text-xs text-gray-500">{tx('incl. {{amount}} setup fee', { amount: formatMoney(i.setupFee, i.currency) })}</p>}
                        {i.bonusMonths > 0 && i.status !== 'cancelled' && <p className="text-xs font-medium text-emerald-600">+ {freeMonthsText(i.bonusMonths)}</p>}
                      </td>
                      <td className="whitespace-nowrap px-4 py-3.5">
                        <p className="font-semibold text-gray-900">{formatMoney(i.amount, i.currency)}</p>
                        {i.credit > 0 && <p className="text-xs text-emerald-600">{tx('{{amount}} credit', { amount: formatMoney(i.credit, i.currency) })}</p>}
                      </td>
                      <td className="px-4 py-3.5"><Badge className={st.badge}>{tx(st.label)}</Badge></td>
                      <td className="px-6 py-3.5 text-gray-600">
                        {i.status === 'paid' ? (
                          <>
                            <p>{fmtDate(i.periodStart)} – {fmtDate(i.periodEnd)}</p>
                            <p className="text-xs text-gray-400">
                              {tx('Paid {{date}}', { date: fmtDate(i.paidAt) })}
                              {i.onlinePayment
                                ? ` · Razorpay${i.onlinePayment.method ? ` (${tx(PAYMENT_METHOD_LABEL[i.onlinePayment.method] || i.onlinePayment.method)})` : ''}`
                                : i.paymentMethod ? ` · ${tx(PAYMENT_METHOD[i.paymentMethod] || i.paymentMethod)}` : ''}
                            </p>
                            {i.onlinePayment?.paymentId && <p className="font-mono text-[11px] text-gray-400">{i.onlinePayment.paymentId}</p>}
                          </>
                        ) : i.status === 'pending' ? (
                          <p>{tx('Due {{date}}', { date: fmtDate(i.dueDate) })}</p>
                        ) : (
                          <p className="text-gray-400">{tx('Cancelled {{date}}', { date: fmtDate(i.cancelledAt) })}</p>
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

      {/* Confirm plan change */}
      <Modal
        open={!!quote}
        size="sm"
        title={quote ? tx(ACTION_TITLE[quote.action] || 'Change plan') : ''}
        onClose={() => !confirming && setQuote(null)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setQuote(null)} disabled={confirming}>{tx('Back')}</Button>
            <Button icon="check" loading={confirming} onClick={confirmChange}>
              {quote && ONLINE_ACTIONS.includes(quote.action)
                ? paymentsEnabled && quote.amount > 0 ? tx('Continue to pay {{amount}}', { amount: formatMoney(quote.amount, quote.currency) }) : tx('Confirm and get invoice')
                : tx('Confirm')}
            </Button>
          </>
        }
      >
        {quote && (
          <div className="space-y-4 text-sm">
            {quote.action !== 'setup' && (
              <div className="flex items-center gap-2">
                <PlanBadge plan={quote.plan} name={quote.planName} />
              </div>
            )}
            {PERIOD_ACTIONS.includes(quote.action) && (
              <div>
                <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{tx('Billing period')}</p>
                <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label={tx('Billing period')}>
                  {BILLING_PERIODS.map((m) => {
                    const active = quote.months === m
                    return (
                      <button
                        key={m}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        disabled={!!quoting || confirming}
                        onClick={() => !active && choose(quote.plan, m)}
                        className={cx(
                          'rounded-xl border px-3 py-2.5 text-center transition disabled:opacity-60',
                          active ? 'border-[#1d3b5c] bg-[#1d3b5c] text-white shadow-sm' : 'border-gray-200 bg-white text-gray-700 hover:border-[#1d3b5c]/40'
                        )}
                      >
                        <span className="block text-sm font-semibold">{tx('{{n}} months', { n: m })}</span>
                        <span className={cx('block text-xs', active ? 'text-white/75' : 'text-gray-500')}>{formatMoney((quote.listPrice / (quote.months || 1)) * m, quote.currency)}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
            <p className="text-gray-600">{msg(quote.message)}</p>
            {['subscribe', 'upgrade', 'renewal', 'downgrade', 'setup'].includes(quote.action) && (
              <dl className="space-y-2 rounded-xl bg-gray-50 p-4">
                {quote.action !== 'setup' && (
                  <div className="flex justify-between"><dt className="text-gray-500">{tx('{{plan}} · {{n}} months', { plan: tx(quote.planName), n: quote.months })}</dt><dd className="font-medium text-gray-900">{formatMoney(quote.listPrice, quote.currency)}</dd></div>
                )}
                {quote.credit > 0 && (
                  <div className="flex justify-between text-emerald-700"><dt>{tx('Credit for unused time')}</dt><dd>− {formatMoney(quote.credit, quote.currency)}</dd></div>
                )}
                {quote.setupFee > 0 && (
                  <div className="flex justify-between"><dt className="text-gray-500">{tx('One-time platform setup fee (lifetime)')}</dt><dd className="font-medium text-gray-900">{formatMoney(quote.setupFee, quote.currency)}</dd></div>
                )}
                {quote.bonusMonths > 0 && (
                  <div className="flex justify-between text-emerald-700"><dt>{tx('First-purchase offer · next month')}</dt><dd className="font-medium">{tx('Free')}</dd></div>
                )}
                <div className="flex justify-between border-t border-gray-200 pt-2 text-base">
                  <dt className="font-semibold text-gray-900">{quote.action === 'downgrade' ? tx('Invoiced at renewal') : tx('Total due')}</dt>
                  <dd className="font-bold text-gray-900">{formatMoney(quote.amount, quote.currency)}</dd>
                </div>
              </dl>
            )}
            {paymentsEnabled && ONLINE_ACTIONS.includes(quote.action) && quote.amount > 0 && (
              <p className="flex items-center gap-1.5 text-xs text-gray-500">
                <Icon d={ICONS.lock} className="h-3.5 w-3.5" strokeWidth={2.2} />
                {chargeText(quote.amount, quote.currency, paymentCharge)
                  ? tx('You\'ll pay {{inr}} (Indian rupees, at 1 CNY = ₹{{rate}}) securely with Razorpay, by UPI, net banking, card or wallet. Your plan activates as soon as the payment succeeds.', { inr: chargeText(quote.amount, quote.currency, paymentCharge), rate: paymentCharge.rate })
                  : tx('You\'ll pay securely in Chinese yuan (CNY) with Razorpay, using an international credit or debit card. Your plan activates as soon as the payment succeeds.')}
              </p>
            )}
            {pending && ['subscribe', 'upgrade', 'renewal', 'downgrade', 'downgrade_free', 'setup'].includes(quote.action) && (
              <p className={cx('rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800')}>{tx('This replaces your pending request for the {{plan}} (invoice {{number}}).', { plan: tx(pending.planName), number: pending.invoiceNumber })}</p>
            )}
          </div>
        )}
      </Modal>

      {/* Payment result */}
      <Modal
        open={!!payResult}
        size="sm"
        title={payResult ? tx({ confirming: 'Confirming your payment', success: 'Payment successful', failed: 'Payment not completed', pending: 'Payment processing', refund: 'Payment received' }[payResult.stage]) : ''}
        onClose={() => payResult?.stage !== 'confirming' && setPayResult(null)}
        footer={payResult && payResult.stage !== 'confirming' && (
          <>
            {payResult.stage === 'failed' && pending && <Button variant="secondary" onClick={() => { setPayResult(null); startPayment(pending) }}>{tx('Try again')}</Button>}
            <Button onClick={() => setPayResult(null)}>{payResult.stage === 'success' ? tx('Done') : tx('Close')}</Button>
          </>
        )}
      >
        {payResult && (
          <div className="flex flex-col items-center py-2 text-center">
            {payResult.stage === 'confirming' ? (
              <Spinner className="h-12 w-12" />
            ) : (
              <span className={cx('flex h-14 w-14 items-center justify-center rounded-full', {
                success: 'bg-emerald-50 text-emerald-600',
                failed: 'bg-red-50 text-red-600',
                pending: 'bg-amber-50 text-amber-600',
                refund: 'bg-sky-50 text-sky-600'
              }[payResult.stage])}>
                <Icon d={payResult.stage === 'success' ? ICONS.check : ICONS.info} className="h-7 w-7" strokeWidth={2.2} />
              </span>
            )}
            <p className="mt-4 text-sm text-gray-700">
              {payResult.stage === 'confirming'
                ? tx('Please keep this page open while we confirm your payment with Razorpay.')
                : payResult.stage === 'success' && payResult.setup
                  ? tx('Your one-time setup fee is paid. Your company and products can now go live on the website. A receipt has been sent to your email.')
                  : payResult.stage === 'success'
                  ? <Rich
                      text={payResult.bonusMonths > 0
                        ? 'Your <b>{{plan}}</b> is now active, and your next month is free. A receipt has been sent to your email.'
                        : 'Your <b>{{plan}}</b> is now active. A receipt has been sent to your email.'}
                      vars={{ plan: tx(payResult.planName) }}
                    />
                  : msg(payResult.message)}
            </p>
          </div>
        )}
      </Modal>

      <ConfirmDialog
        open={cancelling}
        title={tx('Cancel plan request')}
        confirmLabel={tx('Cancel request')}
        busy={busy}
        onConfirm={cancelInvoice}
        onClose={() => setCancelling(false)}
        message={<p><Rich text="Cancel invoice <b>{{number}}</b> for the {{plan}}? You can choose a plan again at any time." vars={{ number: pending?.invoiceNumber, plan: tx(pending?.planName) }} /></p>}
      />
    </div>
  )
}

export default SubscriptionSection
