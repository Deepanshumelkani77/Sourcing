import React, { useEffect, useRef, useState } from 'react'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { fmtDate } from '../../utils/supplierOptions'
import { GiftIcon, OfferMonths, freeMonthsText } from './OfferBanner'

// First-purchase offer, shown once per browser when a visitor first opens the supplier
// page. Signed-in suppliers never see it: the portal shows them the offer only while
// they can still use it. A native <dialog> keeps it above the navbar and chat button,
// and handles the focus trap and the Esc key.

const SEEN_KEY = 'supplier_offer_seen'
const SHOW_AFTER_MS = 800

const alreadySeen = () => {
  try { return Boolean(localStorage.getItem(SEEN_KEY)) } catch { return false }
}
const markSeen = () => {
  try { localStorage.setItem(SEEN_KEY, '1') } catch { /* storage is blocked: nothing to remember */ }
}

const OfferPopup = ({ offer, onSeePlans }) => {
  const { supplierAccount, supplierLoading, authModal, openSupplierAuth } = useSupplierAuth()
  const [open, setOpen] = useState(false)
  const dialog = useRef(null)

  const eligible = Boolean(offer) && !supplierLoading && !supplierAccount && !authModal.open

  useEffect(() => {
    if (!eligible || alreadySeen()) return undefined
    const timer = setTimeout(() => { markSeen(); setOpen(true) }, SHOW_AFTER_MS)
    return () => clearTimeout(timer)
  }, [eligible])

  useEffect(() => {
    if (!open) return undefined
    dialog.current?.showModal()
    dialog.current?.focus() // start on the box itself, not with a ring around the close button
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = original }
  }, [open])

  if (!open || !offer) return null

  // Closing the dialog first hands focus back to the page before the next step runs
  const closeThen = (next) => { dialog.current?.close(); next() }

  return (
    <dialog
      ref={dialog}
      tabIndex={-1}
      aria-labelledby="supplier-offer-title"
      onClose={() => setOpen(false)}
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto outline-none max-h-[92vh] w-[calc(100%-2rem)] max-w-md overflow-y-auto rounded-2xl bg-white p-0 shadow-2xl backdrop:bg-gray-950/60 transition duration-200 starting:translate-y-3 starting:opacity-0 motion-reduce:transition-none"
    >
      <div className="relative bg-[#1d3b5c] px-6 pb-6 pt-6 text-white sm:px-8">
        <button
          type="button"
          onClick={() => dialog.current?.close()}
          aria-label="Close offer"
          className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white focus-visible:outline-2 focus-visible:outline-[#e6cd9c]"
        >
          <svg className="h-5 w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6 6 18" /></svg>
        </button>
        <span className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#e6cd9c] text-[#1d3b5c]">
          <GiftIcon />
        </span>
        <p className="mt-4 text-sm font-semibold text-[#e6cd9c]">First-purchase offer for suppliers</p>
        <h2 id="supplier-offer-title" className="mt-1 text-balance text-2xl font-bold leading-tight sm:text-3xl">Buy any plan, get {freeMonthsText(offer.freeMonths)}</h2>
      </div>

      <div className="px-6 py-6 sm:px-8">
        <OfferMonths freeMonths={offer.freeMonths} />
        <p className="mt-4 text-sm leading-relaxed text-gray-600">
          Pay for your first month and the same plan continues through the next month at no charge. It is added automatically when your payment is confirmed.
        </p>
        <div className="mt-5 flex flex-col gap-2.5 sm:flex-row">
          <button type="button" onClick={() => closeThen(() => openSupplierAuth('signup'))} className="inline-flex flex-1 items-center justify-center rounded-lg bg-[#F41703] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#d10f02]">
            Register to claim
          </button>
          <button type="button" onClick={() => closeThen(onSeePlans)} className="inline-flex flex-1 items-center justify-center rounded-lg bg-white px-4 py-3 text-sm font-semibold text-[#1d3b5c] ring-1 ring-[#1d3b5c]/25 transition hover:bg-gray-50">
            See plans
          </button>
        </div>
        <p className="mt-4 text-center text-xs text-gray-500">
          {offer.endsAt ? <>Offer ends <b className="text-gray-700">{fmtDate(offer.endsAt)}</b>. </> : null}
          Once per supplier, on your first paid plan.
        </p>
      </div>
    </dialog>
  )
}

export default OfferPopup
