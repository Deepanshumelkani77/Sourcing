import React from 'react'
import { fmtDate } from '../../utils/supplierOptions'

// First-purchase offer box. `offer` comes from the API ({ freeMonths, endsAt }) and is
// null when the offer isn't running or this supplier has already used it.
//
// action  → optional button or link
// compact → without the month-by-month strip, for narrow places

export const GiftIcon = ({ className = 'h-6 w-6' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 11h16v9H4z" />
    <path d="M3 7h18v4H3z" />
    <path d="M12 7v13" />
    <path d="M12 7S10.5 3 8 3a2 2 0 0 0 0 4h4Zm0 0s1.5-4 4-4a2 2 0 0 1 0 4h-4Z" />
  </svg>
)

export const freeMonthsText = (n) => `${n} month${n === 1 ? '' : 's'} free`

// "Month 1 you pay, month 2 free" strip, shared with the first-visit popup
export const OfferMonths = ({ freeMonths }) => (
  <ol className="grid w-full grid-cols-2 gap-2 text-center">
    <li className="rounded-lg border border-[#1d3b5c]/15 bg-white px-3 py-4">
      <p className="text-xs text-gray-500">Month 1</p>
      <p className="mt-1 text-base font-bold text-[#1d3b5c]">You pay</p>
      <p className="mt-0.5 text-xs text-gray-500">Any paid plan</p>
    </li>
    <li className="rounded-lg bg-[#1d3b5c] px-3 py-4 text-white">
      <p className="text-xs text-white/70">{freeMonths > 1 ? `Months 2–${freeMonths + 1}` : 'Month 2'}</p>
      <p className="mt-1 text-base font-bold text-[#e6cd9c]">Free</p>
      <p className="mt-0.5 text-xs text-white/70">Same plan</p>
    </li>
  </ol>
)

const OfferBanner = ({ offer, action, compact = false, className = '' }) => {
  if (!offer) return null
  const free = freeMonthsText(offer.freeMonths)
  return (
    <section aria-label="First-purchase offer" className={`overflow-hidden rounded-2xl border border-[#c9a96e] bg-white shadow-sm ${className}`}>
      <div className={compact ? '' : 'lg:grid lg:grid-cols-[1fr_minmax(300px,36%)]'}>
        <div className="flex flex-col gap-4 p-5 sm:flex-row sm:p-6">
          <span className="flex h-12 w-12 flex-shrink-0 items-center justify-center rounded-xl bg-[#1d3b5c] text-[#e6cd9c]">
            <GiftIcon />
          </span>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#8a6730]">First-purchase offer</p>
            <h3 className="mt-0.5 text-xl font-bold text-[#1d3b5c] sm:text-2xl">Buy any plan, get {free}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-gray-600">
              Pay for your first month and the same plan continues through the next month at no charge. It is added automatically when your payment is confirmed.
            </p>
            <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
              {action}
              <p className="text-xs text-gray-500">
                {offer.endsAt ? <>Offer ends <b className="text-gray-700">{fmtDate(offer.endsAt)}</b>. </> : null}
                Once per supplier, on your first paid plan.
              </p>
            </div>
          </div>
        </div>
        {!compact && (
          <div className="flex items-center border-t border-[#c9a96e]/50 bg-[#eef3f8] p-5 sm:p-6 lg:border-l lg:border-t-0">
            <OfferMonths freeMonths={offer.freeMonths} />
          </div>
        )}
      </div>
    </section>
  )
}

export default OfferBanner
