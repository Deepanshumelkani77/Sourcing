import React, { useState } from 'react'
import { apiError, submitSupplierProfile } from '../../../services/supplierPortalApi'
import { PORTAL_STATUS, fmtDate } from '../../../utils/supplierOptions'
import { formatMoney } from '../../../utils/supplierPlans'
import { PortalOfferPopup } from '../../../components/supplier/OfferPopup'
import { Badge, Button, Card, ConfirmDialog, ICONS, Icon, PlanBadge, cx, toast } from './ui'
import { tx, list, isZh } from '../../../utils/portalText'

// Which portal section completes each completion group
const SECTION_FOR = {
  company: 'company',
  contact: 'company',
  business: 'business',
  capabilities: 'capabilities',
  commercial: 'capabilities',
  products: 'products',
  documents: 'documents'
}

const OverviewSection = ({ profile, onProfileChange, goTo }) => {
  const { supplier, completion, counts, subscription: sub } = profile
  const status = PORTAL_STATUS[supplier.status] || PORTAL_STATUS.new
  const [confirming, setConfirming] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const canSubmit = ['new', 'rejected'].includes(supplier.status)
  const missingRequired = completion.sections.filter((s) => s.required && !s.complete)

  const submit = async () => {
    setSubmitting(true)
    try {
      const res = await submitSupplierProfile()
      onProfileChange(res.data)
      toast(res.message || 'Submitted for review')
      setConfirming(false)
    } catch (err) {
      toast(apiError(err, 'Could not submit your profile'), 'error')
    } finally {
      setSubmitting(false)
    }
  }

  const steps = [
    { label: 'Account created', done: true, date: supplier.portal?.registeredAt || supplier.createdAt },
    { label: 'Profile completed', done: completion.readyForReview, date: null },
    {
      label: 'Submitted for review',
      done: ['under_review', 'verified'].includes(supplier.status) || (supplier.status === 'rejected' && !!supplier.portal?.submittedForReviewAt),
      date: supplier.portal?.submittedForReviewAt
    },
    { label: 'Verified supplier', done: supplier.status === 'verified', date: supplier.verifiedAt }
  ]

  return (
    <div className="space-y-6">
      <PortalOfferPopup offer={sub.pendingInvoice ? null : sub.offer} onViewPlans={() => goTo('subscription')} />

      {/* Status */}
      <Card>
        <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-xl">
            <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('Verification status')}</p>
            <div className="mt-2 flex items-center gap-2">
              <Badge className={status.badge}>
                <span className={cx('h-1.5 w-1.5 rounded-full', status.dot)} />
                {tx(status.label)}
              </Badge>
            </div>
            <p className="mt-3 text-sm leading-relaxed text-gray-600">{tx(status.message)}</p>
          </div>
          {canSubmit && (
            <div className="flex flex-col items-start gap-2 lg:items-end">
              <Button icon="send" disabled={!completion.readyForReview} onClick={() => setConfirming(true)}>
                {supplier.status === 'rejected' ? tx('Resubmit for review') : tx('Submit for verification')}
              </Button>
              {!completion.readyForReview && (
                <p className="max-w-xs text-xs text-gray-500 lg:text-right">
                  {tx('Complete {{sections}} to submit.', { sections: list(missingRequired.map((s) => (isZh() ? s.label : s.label.toLowerCase()))) })}
                </p>
              )}
            </div>
          )}
        </div>

        {/* Timeline */}
        <ol className="mt-8 grid gap-4 sm:grid-cols-4">
          {steps.map((s, i) => (
            <li key={s.label} className="relative flex items-start gap-3 sm:flex-col sm:items-center sm:text-center">
              {i < steps.length - 1 && (
                <span className={cx('absolute left-[calc(50%+1.25rem)] top-4 hidden h-0.5 w-[calc(100%-2.5rem)] sm:block', steps[i + 1].done ? 'bg-emerald-400' : 'bg-gray-200')} aria-hidden="true" />
              )}
              <span className={cx('relative flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full text-sm font-bold', s.done ? 'bg-emerald-500 text-white' : 'bg-gray-100 text-gray-400 ring-1 ring-gray-200')}>
                {s.done ? <Icon d={ICONS.check} className="h-4 w-4" strokeWidth={3} /> : i + 1}
              </span>
              <div>
                <p className={cx('text-sm font-semibold', s.done ? 'text-gray-900' : 'text-gray-500')}>{tx(s.label)}</p>
                {s.done && s.date && <p className="text-xs text-gray-400">{fmtDate(s.date)}</p>}
              </div>
            </li>
          ))}
        </ol>
      </Card>

      <div className="grid grid-cols-[minmax(0,1fr)] gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        {/* Checklist */}
        <Card title={tx('Complete your profile')} subtitle={tx('Buyers and our sourcing team rely on complete, accurate information.')}>
          <div className="mb-5 flex items-center gap-4">
            <div className="relative h-16 w-16 flex-shrink-0">
              <svg viewBox="0 0 36 36" className="h-16 w-16 -rotate-90">
                <circle cx="18" cy="18" r="15.5" fill="none" stroke="#f3f4f6" strokeWidth="3.5" />
                <circle
                  cx="18" cy="18" r="15.5" fill="none" strokeWidth="3.5" strokeLinecap="round"
                  stroke={completion.percent >= 80 ? '#10b981' : '#F41703'}
                  strokeDasharray={`${(completion.percent / 100) * 97.4} 97.4`}
                />
              </svg>
              <span className="absolute inset-0 flex items-center justify-center text-sm font-bold text-gray-900">{completion.percent}%</span>
            </div>
            <p className="text-sm text-gray-600">
              {completion.percent === 100
                ? tx('Your profile is complete. Keep it up to date as your products and capacity change.')
                : tx('Sections marked Required must be complete before you can submit for verification. The rest help us match you with more buyers.')}
            </p>
          </div>

          <ul className="divide-y divide-gray-100">
            {completion.sections.map((s) => (
              <li key={s.key} className="flex items-center justify-between gap-4 py-3">
                <div className="flex min-w-0 items-start gap-3">
                  <span className={cx('mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full', s.complete ? 'bg-emerald-50 text-emerald-600' : 'bg-gray-100 text-gray-400')}>
                    <Icon d={s.complete ? ICONS.check : ICONS.info} className="h-3.5 w-3.5" strokeWidth={2.5} />
                  </span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-gray-900">
                      {tx(s.label)}
                      {s.required && !s.complete && <span className="rounded bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-amber-700">{tx('Required')}</span>}
                    </p>
                    <p className="truncate text-xs text-gray-500">
                      {s.complete ? tx('{{done}} of {{total}} complete', { done: s.done, total: s.total }) : tx('Missing: {{items}}', { items: list(s.missing) })}
                    </p>
                  </div>
                </div>
                {!s.complete && (
                  <button onClick={() => goTo(SECTION_FOR[s.key])} className="flex-shrink-0 text-sm font-semibold text-[#F41703] hover:underline">
                    {tx('Complete')}
                  </button>
                )}
              </li>
            ))}
          </ul>
        </Card>

        <div className="space-y-6">
          <Card title={tx('At a glance')} bodyClassName="p-5">
            <dl className="grid grid-cols-2 gap-4">
              <button onClick={() => goTo('products')} className="rounded-xl bg-gray-50 p-4 text-left transition hover:bg-gray-100">
                <dt className="text-xs font-medium text-gray-500">{tx('Products listed')}</dt>
                <dd className="mt-1 text-2xl font-bold text-gray-900">{counts.products}</dd>
              </button>
              <button onClick={() => goTo('documents')} className="rounded-xl bg-gray-50 p-4 text-left transition hover:bg-gray-100">
                <dt className="text-xs font-medium text-gray-500">{tx('Documents')}</dt>
                <dd className="mt-1 text-2xl font-bold text-gray-900">{counts.documents}</dd>
                {counts.pendingDocuments > 0 && <dd className="text-xs text-amber-600">{tx('{{n}} awaiting review', { n: counts.pendingDocuments })}</dd>}
              </button>
            </dl>
          </Card>

          <Card title={tx('Your plan')} bodyClassName="p-5">
            <div className="flex items-center justify-between gap-3">
              <PlanBadge plan={sub.plan} name={sub.planName} />
              <span className="text-sm font-semibold text-gray-900">{formatMoney(sub.price, sub.currency)}<span className="font-normal text-gray-500"> {tx('/ month')}</span></span>
            </div>
            <p className="mt-3 text-sm text-gray-600">
              {sub.plan === 'free'
                ? tx('{{n}} product listing. Upgrade for more listings, product images, your logo and analytics.', { n: sub.limits.products })
                : tx('Active until {{date}}. Up to {{n}} product listings.', { date: fmtDate(sub.currentPeriodEnd), n: sub.limits.products })}
            </p>
            {sub.verifiedBadge === false && supplier.status === 'verified' && (
              <p className="mt-2 text-xs text-gray-500">{tx('Your company is verified. Upgrade to Basic or above to show the verification badge to buyers.')}</p>
            )}
            <Button className="mt-4 w-full" variant={sub.plan === 'enterprise' ? 'secondary' : 'primary'} icon={sub.plan === 'enterprise' ? undefined : 'star'} onClick={() => goTo('subscription')}>
              {sub.plan === 'enterprise' ? tx('Manage plan') : sub.plan === 'free' ? tx('View plans') : tx('Upgrade or manage plan')}
            </Button>
          </Card>

          <Card title={tx('Need help?')} bodyClassName="p-5">
            <p className="text-sm text-gray-600">{tx('Our supplier team can help you complete your profile or answer questions about verification.')}</p>
            <div className="mt-4 space-y-2 text-sm">
              <a href="mailto:info@indochinabridge.com" className="flex items-center gap-2 font-medium text-gray-700 hover:text-[#F41703]">
                <Icon d={ICONS.mail} className="h-4 w-4 text-gray-400" /> info@indochinabridge.com
              </a>
              <a href="tel:+919355544553" className="flex items-center gap-2 font-medium text-gray-700 hover:text-[#F41703]">
                <Icon d={ICONS.phone} className="h-4 w-4 text-gray-400" /> +91 93555 44553
              </a>
            </div>
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirming}
        title={supplier.status === 'rejected' ? tx('Resubmit for review') : tx('Submit for verification')}
        tone="primary"
        confirmLabel={tx('Submit')}
        busy={submitting}
        onConfirm={submit}
        onClose={() => setConfirming(false)}
        message={
          <div className="space-y-2">
            <p>{tx('Our sourcing team will review your company details, products and documents. We may contact you for more information or to arrange a factory visit.')}</p>
            <p>{tx('You can keep updating your products and documents while the review is in progress.')}</p>
          </div>
        }
      />
    </div>
  )
}

export default OverviewSection
