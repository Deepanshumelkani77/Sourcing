import React from 'react'
import { formatMoney } from '../../utils/supplierPlans'
import { useSupplierText } from '../../utils/useSupplierText'

// Subscription plan table, laid out like the approved plan sheet: plan, price and
// audience on the left, included benefits on the right. Shown to signed-in
// suppliers, on the supplier page and inside the supplier portal.
//
// renderAction(plan) → optional node shown under the plan's price (e.g. a button)
// currentPlan        → highlights the supplier's current plan
// offer              → first-purchase offer, shown on the paid plans

const Check = () => (
  <svg viewBox="0 0 20 20" fill="currentColor" className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#b8955a]" aria-hidden="true">
    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
  </svg>
)

const PlanTable = ({ plans = [], currentPlan, offer, renderAction, subtitle }) => {
  const { t, server } = useSupplierText()
  return (
  <div>
    {subtitle && <p className="mb-5 text-sm text-gray-500">{subtitle}</p>}
    <div className="space-y-4">
      {plans.map((p) => {
        const current = currentPlan === p.key
        return (
          <article
            key={p.key}
            className={`relative grid overflow-hidden rounded-xl border bg-white shadow-sm transition md:grid-cols-[minmax(240px,38%)_1fr] ${
              current ? 'border-[#1d3b5c] ring-2 ring-[#1d3b5c]/15' : p.recommended ? 'border-[#b8955a]/60' : 'border-gray-200'
            }`}
          >
            <div className="flex flex-col bg-[#eef3f8] px-5 py-5 md:border-r-2 md:border-[#c9a96e] sm:px-6">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="text-lg font-extrabold uppercase tracking-wide text-[#1d3b5c]">{server(p.name)}</h3>
                {current && <span className="rounded-full bg-[#1d3b5c] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">{t('plans.current')}</span>}
                {!current && p.recommended && <span className="rounded-full bg-[#c9a96e] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">{t('plans.recommended')}</span>}
              </div>
              <p className="mt-3 text-3xl font-bold text-[#24527f] sm:text-[2rem]">
                {formatMoney(p.price, p.currency)}
                <span className="text-xl font-semibold"> {t('plans.perMonth')}</span>
              </p>
              {offer && p.price > 0 && (
                <p className="mt-2 text-sm text-[#1d3b5c]">
                  <span className="mr-1.5 inline-block rounded bg-[#1d3b5c] px-2 py-0.5 text-xs font-semibold text-[#e6cd9c]">+ {t('offer.freeMonths', { count: offer.freeMonths })}</span>
                  {t('plans.payGet', { price: formatMoney(p.price * (p.billingPeriods?.[0] || 1), p.currency), months: (p.billingPeriods?.[0] || 1) + offer.freeMonths })}
                </p>
              )}
              <dl className="mt-3 space-y-1 text-sm">
                {p.setupFee > 0 && (
                  <div className="flex justify-between gap-3"><dt className="text-gray-500">{t('plans.setupFee')}</dt><dd className="font-semibold text-[#1d3b5c]">{formatMoney(p.setupFee, p.currency)}</dd></div>
                )}
                {p.commissionPercent > 0 && (
                  <div className="flex justify-between gap-3"><dt className="text-gray-500">{t('plans.commission')}</dt><dd className="font-semibold text-[#1d3b5c]">{t('plans.commissionValue', { n: p.commissionPercent })}</dd></div>
                )}
                {p.price > 0 && p.billingPeriods?.length > 0 && (
                  <div className="flex justify-between gap-3"><dt className="text-gray-500">{t('plans.billed')}</dt><dd className="font-semibold text-[#1d3b5c]">{t('plans.billedValue', { periods: p.billingPeriods.join(' / ') })}</dd></div>
                )}
              </dl>
              <p className="mt-3 text-sm italic text-gray-500">{server(p.audience)}</p>
              {renderAction && <div className="mt-auto pt-5">{renderAction(p)}</div>}
            </div>
            <div className="px-5 py-5 sm:px-6">
              <p className="text-sm font-bold text-gray-800">{t('plans.benefits')}</p>
              <ul className="mt-2 grid gap-1.5 text-sm text-gray-700">
                {p.benefits.map((b) => (
                  <li key={b} className="flex gap-2">
                    <Check />
                    <span>{server(b)}</span>
                  </li>
                ))}
              </ul>
            </div>
          </article>
        )
      })}
    </div>
  </div>
  )
}

export default PlanTable
