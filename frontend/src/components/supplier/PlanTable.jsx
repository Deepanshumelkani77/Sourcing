import React from 'react'
import { formatMoney } from '../../utils/supplierPlans'
import { freeMonthsText } from './OfferBanner'

// Subscription plan table, laid out like the approved plan sheet: plan, price and
// audience on the left, included benefits on the right. Used on the public
// supplier page and inside the supplier portal.
//
// renderAction(plan) → optional node shown under the plan's price (e.g. a button)
// currentPlan        → highlights the supplier's current plan
// offer              → first-purchase offer, shown on the paid plans

const Check = () => (
  <svg viewBox="0 0 20 20" fill="currentColor" className="mt-0.5 h-4 w-4 flex-shrink-0 text-[#b8955a]" aria-hidden="true">
    <path fillRule="evenodd" d="M16.7 5.3a1 1 0 0 1 0 1.4l-8 8a1 1 0 0 1-1.4 0l-4-4a1 1 0 1 1 1.4-1.4L8 12.6l7.3-7.3a1 1 0 0 1 1.4 0Z" clipRule="evenodd" />
  </svg>
)

const PlanTable = ({ plans = [], currentPlan, offer, renderAction, title = 'Recommended Subscription Plans', subtitle }) => (
  <div>
    {title && (
      <div className="mb-5">
        <h2 className="text-2xl font-bold tracking-tight text-[#1d3b5c] sm:text-3xl">{title}</h2>
        {subtitle && <p className="mt-1 text-sm text-gray-500">{subtitle}</p>}
      </div>
    )}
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
                <h3 className="text-lg font-extrabold uppercase tracking-wide text-[#1d3b5c]">{p.name}</h3>
                {current && <span className="rounded-full bg-[#1d3b5c] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">Current plan</span>}
                {!current && p.recommended && <span className="rounded-full bg-[#c9a96e] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-white">Recommended</span>}
              </div>
              <p className="mt-3 text-3xl font-bold text-[#24527f] sm:text-[2rem]">
                {formatMoney(p.price, p.currency)}
                <span className="text-xl font-semibold"> / month</span>
              </p>
              {offer && p.price > 0 && (
                <p className="mt-2 text-sm text-[#1d3b5c]">
                  <span className="mr-1.5 inline-block rounded bg-[#1d3b5c] px-2 py-0.5 text-xs font-semibold text-[#e6cd9c]">+ {freeMonthsText(offer.freeMonths)}</span>
                  Pay {formatMoney(p.price, p.currency)}, get {offer.freeMonths + 1} months
                </p>
              )}
              <p className="mt-3 text-sm italic text-gray-500">{p.audience}</p>
              {renderAction && <div className="mt-auto pt-5">{renderAction(p)}</div>}
            </div>
            <div className="px-5 py-5 sm:px-6">
              <p className="text-sm font-bold text-gray-800">Included benefits</p>
              <ul className="mt-2 grid gap-1.5 text-sm text-gray-700">
                {p.benefits.map((b) => (
                  <li key={b} className="flex gap-2">
                    <Check />
                    <span>{b}</span>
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

export default PlanTable
