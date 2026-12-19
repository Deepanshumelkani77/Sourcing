import React, { useEffect, useRef, useState } from 'react'
import { fmtDate } from '../../utils/supplierOptions'
import { freeMonthsText } from './OfferBanner'

// The first-purchase offer box, over a blurred page. A native <dialog> keeps it above the
// navbar and chat button, and handles the focus trap and the Esc key.
//
// actions → [{ label, onClick, primary }]; the box closes before onClick runs
// The countdown only appears when the offer has a last day set in the admin panel.

const DAY = 86400
const two = (n) => String(n).padStart(2, '0')

const Countdown = ({ endsAt, onEnd }) => {
  const secondsLeft = () => Math.max(0, Math.floor((new Date(endsAt) - Date.now()) / 1000))
  const [left, setLeft] = useState(secondsLeft)

  useEffect(() => {
    const timer = setInterval(() => setLeft(secondsLeft()), 1000)
    return () => clearInterval(timer)
  }, [endsAt]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (left === 0) onEnd()
  }, [left]) // eslint-disable-line react-hooks/exhaustive-deps

  const days = Math.floor(left / DAY)
  return (
    <div className="mt-4">
      <p role="timer" className="text-3xl font-semibold tabular-nums text-[#a11208]">
        {days > 0 && `${days} day${days === 1 ? '' : 's'} `}
        {two(Math.floor((left % DAY) / 3600))}:{two(Math.floor((left % 3600) / 60))}:{two(left % 60)}
      </p>
      <p className="mt-1 text-sm text-gray-600">Hurry! This offer ends on {fmtDate(endsAt)}.</p>
    </div>
  )
}

const OfferDialog = ({ offer, actions, onClose }) => {
  const dialog = useRef(null)

  useEffect(() => {
    dialog.current?.showModal()
    dialog.current?.focus() // start on the box itself, not with a ring around the close button
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = original }
  }, [])

  const close = () => dialog.current?.close()

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="supplier-offer-title"
      onClose={onClose}
      onClick={(e) => e.target === e.currentTarget && close()}
      className="m-auto max-h-[92vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-xl bg-white p-0 text-gray-900 shadow-2xl outline-none backdrop:bg-gray-950/45 backdrop:backdrop-blur-md transition duration-200 starting:translate-y-3 starting:opacity-0 motion-reduce:transition-none"
    >
      <div className="p-6 sm:p-8">
        <div className="flex items-center justify-between gap-4">
          <p className="text-lg font-medium">Offer <span aria-hidden="true">🎉</span></p>
          <button
            type="button"
            onClick={close}
            aria-label="Close offer"
            className="-mr-2 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition hover:bg-gray-200 hover:text-gray-900 focus-visible:outline-2 focus-visible:outline-[#F41703]"
          >
            <svg className="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
          </button>
        </div>

        <h2 id="supplier-offer-title" className="mt-5 text-balance text-2xl font-semibold leading-snug sm:text-[1.75rem]">
          Buy any plan for the first time and get {freeMonthsText(offer.freeMonths)}!
        </h2>
        <p className="mt-2 text-base leading-relaxed text-gray-600">
          Pay for your first month, and the same plan continues through the next month at no charge.
        </p>

        {offer.endsAt && <Countdown endsAt={offer.endsAt} onEnd={close} />}

        <p className="mt-5 text-sm leading-relaxed text-gray-600">
          <b className="text-gray-900">Note:</b> The free month is added automatically when your payment is confirmed. Once per supplier, on your first paid plan.
        </p>

        <div className="mt-7 flex flex-col-reverse gap-2.5 sm:flex-row sm:justify-end">
          {actions.map((a) => (
            <button
              key={a.label}
              type="button"
              onClick={() => { close(); a.onClick() }}
              className={`inline-flex items-center justify-center rounded-lg px-5 py-2.5 text-sm font-semibold transition ${a.primary ? 'bg-[#F41703] text-white hover:bg-[#d10f02]' : 'bg-white text-gray-700 ring-1 ring-gray-300 hover:bg-gray-50'}`}
            >
              {a.label}
            </button>
          ))}
        </div>
      </div>
    </dialog>
  )
}

export default OfferDialog
