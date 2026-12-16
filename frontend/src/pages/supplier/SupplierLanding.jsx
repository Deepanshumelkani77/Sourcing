import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { getSupplierPlans } from '../../services/supplierPortalApi'
import PlanTable from '../../components/supplier/PlanTable'
import OfferBanner, { freeMonthsText } from '../../components/supplier/OfferBanner'
import OfferPopup from '../../components/supplier/OfferPopup'
import { fmtDate } from '../../utils/supplierOptions'

const HERO_IMAGE = 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1800&q=80'
const SIDE_IMAGE = 'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=80'

const Svg = ({ d, className = 'h-6 w-6' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {[].concat(d).map((p) => <path key={p} d={p} />)}
  </svg>
)

const BENEFITS = [
  {
    title: 'Qualified buyer demand',
    text: 'We source for importers, distributors and project buyers in India, the Middle East, Africa and Southeast Asia. Matching requests go to suppliers who can deliver.',
    icon: ['M17 20h5v-2a3 3 0 0 0-5.36-1.86', 'M9 20H2v-2a3 3 0 0 1 5.36-1.86', 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', 'M7 20v-2c0-.66.13-1.29.36-1.86a5 5 0 0 1 9.28 0c.23.57.36 1.2.36 1.86v2']
  },
  {
    title: 'Verified supplier status',
    text: 'Our team reviews your licence, certificates and capabilities. A verified profile tells buyers you have been checked by people on the ground.',
    icon: ['M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7l8-4Z', 'm9 12 2 2 4-4']
  },
  {
    title: 'One profile, always current',
    text: 'Keep your products, MOQs, capacity, lead times and documents in one place. Our sourcing team always works from your latest information.',
    icon: ['M4 4h16v16H4z', 'M4 9h16', 'M9 20V9']
  },
  {
    title: 'Start free, grow with a plan',
    text: 'Create your profile and list your first product free. Upgrade any time for more listings, brand presentation, featured placement and analytics.',
    icon: ['M12 2v20', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6']
  }
]

const STEPS = [
  { title: 'Create your account', text: 'Register with your business email and verify it with a one-time code.' },
  { title: 'Complete your profile', text: 'Add company details, capabilities, commercial terms and your product range.' },
  { title: 'Upload documents', text: 'Share your business licence and any product certificates or test reports.' },
  { title: 'Get verified', text: 'Submit for review. Our sourcing team checks your details and contacts you.' }
]

const REQUIREMENTS = [
  'A registered company (manufacturer, trading company, wholesaler or agent)',
  'A valid business licence (营业执照) or equivalent registration document',
  'Export experience, or the ability to supply to export standards',
  'Clear MOQs, lead times and payment terms for your main products',
  'Product certificates where relevant (CE, ISO, RoHS, BIS and others)'
]

const FAQ = [
  {
    q: 'Is it free to register as a supplier?',
    a: 'Yes. Creating an account, completing your profile and being verified is free, and the Free plan includes one product listing. Paid plans add more listings, product images, featured placement and analytics.'
  },
  {
    q: 'Can I change or cancel my plan?',
    a: 'Yes, from Plan & billing in your supplier portal. Upgrades start as soon as payment is confirmed, with unused time on your current plan credited. Downgrades take effect at the end of your billing period, so you keep what you paid for.'
  },
  {
    q: 'How long does verification take?',
    a: 'Once you submit a complete profile, our team usually reviews it within a few working days. We may contact you by phone, WeChat or email for more details, or arrange a factory visit or third-party inspection.'
  },
  {
    q: 'Who can see my information?',
    a: 'Your company profile, contacts and documents are only visible to the IndoChinaBridge sourcing team. Products you list are reviewed by our team and, once verified, may be published in our website catalogue without your company name or contact details.'
  },
  {
    q: 'Can I update my products and prices later?',
    a: 'Yes. You can add, edit or remove products and update your capabilities, terms and documents at any time from the supplier portal.'
  },
  {
    q: 'I already work with IndoChinaBridge. Should I register?',
    a: 'Yes. Register with the same email address our team has on file for you, and your account will be connected to your existing supplier record.'
  }
]

const offerFaq = (offer) => ({
  q: 'How does the first-purchase offer work?',
  a: `The first time you pay for a Basic, Professional or Enterprise plan, the same plan continues for ${offer.freeMonths === 1 ? 'one more month' : `${offer.freeMonths} more months`} at no charge. It applies once per supplier and is added automatically when your payment is confirmed. If you upgrade before the free month is over, your new plan starts straight away and the rest of the free month ends.${offer.endsAt ? ` The offer ends on ${fmtDate(offer.endsAt)}.` : ''}`
})

const FaqItem = ({ q, a }) => {
  const [open, setOpen] = useState(false)
  return (
    <div className="border-b border-gray-200">
      <button onClick={() => setOpen((o) => !o)} aria-expanded={open} className="flex w-full items-center justify-between gap-4 py-5 text-left">
        <span className="text-base font-semibold text-gray-900">{q}</span>
        <svg className={`h-5 w-5 flex-shrink-0 text-gray-400 transition-transform ${open ? 'rotate-180' : ''}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2"><path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" /></svg>
      </button>
      {open && <p className="-mt-1 pb-5 pr-8 text-sm leading-relaxed text-gray-600">{a}</p>}
    </div>
  )
}

const PrimaryCta = ({ supplierAccount, openSupplierAuth, className = '' }) =>
  supplierAccount ? (
    <Link to="/supplier/portal" className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#F41703] px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-[#d10f02] ${className}`}>
      Go to supplier portal
      <Svg d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4" />
    </Link>
  ) : (
    <button onClick={() => openSupplierAuth('signup')} className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#F41703] px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-[#d10f02] ${className}`}>
      Register your company
      <Svg d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4" />
    </button>
  )

const SupplierLanding = () => {
  const { supplierAccount, openSupplierAuth } = useSupplierAuth()
  const [plans, setPlans] = useState([])
  const [offer, setOffer] = useState(null)

  useEffect(() => {
    getSupplierPlans().then((res) => { setPlans(res.data); setOffer(res.offer || null) }).catch(() => setPlans([]))
  }, [])

  const planAction = (p) =>
    supplierAccount ? (
      <Link
        to="/supplier/portal?section=subscription"
        className={`inline-flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition sm:w-auto ${p.recommended ? 'bg-[#F41703] text-white hover:bg-[#d10f02]' : 'bg-white text-[#1d3b5c] ring-1 ring-[#1d3b5c]/20 hover:bg-white/70'}`}
      >
        {p.price ? `Choose ${p.shortName}` : 'Manage plan'}
      </Link>
    ) : (
      <button
        type="button"
        onClick={() => openSupplierAuth('signup')}
        className={`inline-flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition sm:w-auto ${p.recommended ? 'bg-[#F41703] text-white hover:bg-[#d10f02]' : 'bg-white text-[#1d3b5c] ring-1 ring-[#1d3b5c]/20 hover:bg-white/70'}`}
      >
        {p.price ? `Start with ${p.shortName}` : 'Register free'}
      </button>
    )

  return (
    <div className="min-h-screen bg-white pt-16">
      <OfferPopup offer={offer} onSeePlans={() => document.getElementById('plans')?.scrollIntoView()} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <img src={HERO_IMAGE} alt="Factory production line" className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-gray-950/90 via-gray-900/75 to-gray-900/30" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white ring-1 ring-white/20">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F41703]" />
              For manufacturers & suppliers
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-tight text-white sm:text-5xl">
              Supply to global buyers through IndoChinaBridge
            </h1>
            <p className="mt-5 text-base leading-relaxed text-white/80 sm:text-lg">
              Join our verified supplier network. Show our sourcing team what you make, how much you can produce and on what terms,
              and get matched with buyers looking for exactly that.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <PrimaryCta supplierAccount={supplierAccount} openSupplierAuth={openSupplierAuth} />
              {!supplierAccount && (
                <button onClick={() => openSupplierAuth('login')} className="inline-flex items-center justify-center rounded-lg bg-white/10 px-6 py-3 font-semibold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/20">
                  Supplier sign in
                </button>
              )}
            </div>
            <p className="mt-5 text-sm text-white/60">Free to join · Takes about 10 minutes · Reviewed by our team</p>
            {offer && (
              <a href="#plans" className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-[#e6cd9c] underline-offset-4 hover:underline">
                New: buy any plan, get {freeMonthsText(offer.freeMonths)}
                <Svg d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4" />
              </a>
            )}
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">Why partner with us</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">Built for suppliers who want serious export orders</h2>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((b) => (
            <div key={b.title} className="rounded-2xl border border-gray-200 bg-white p-6 transition hover:border-red-200 hover:shadow-lg hover:shadow-red-50">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#F41703]">
                <Svg d={b.icon} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">{b.title}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{b.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-gray-50">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">How it works</p>
            <h2 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">From registration to verified supplier in four steps</h2>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s.title} className="relative text-center">
                {i < STEPS.length - 1 && <span className="absolute left-[calc(50%+2rem)] top-6 hidden h-px w-[calc(100%-4rem)] bg-gray-300 md:block" aria-hidden="true" />}
                <span className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F41703] text-lg font-bold text-white shadow-lg shadow-red-200">{i + 1}</span>
                <h3 className="mt-4 font-semibold text-gray-900">{s.title}</h3>
                <p className="mx-auto mt-2 max-w-[240px] text-sm leading-relaxed text-gray-600">{s.text}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Requirements */}
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl">
          <img src={SIDE_IMAGE} alt="Quality inspection at a factory" className="h-72 w-full object-cover sm:h-96" />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">What we look for</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">Have these ready to speed up verification</h2>
          <ul className="mt-6 space-y-4">
            {REQUIREMENTS.map((r) => (
              <li key={r} className="flex items-start gap-3 text-gray-700">
                <span className="mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
                  <Svg d="m5 13 4 4L19 7" className="h-4 w-4" />
                </span>
                <span className="text-sm leading-relaxed sm:text-base">{r}</span>
              </li>
            ))}
          </ul>
          <div className="mt-8">
            <PrimaryCta supplierAccount={supplierAccount} openSupplierAuth={openSupplierAuth} />
          </div>
        </div>
      </section>

      {/* Plans & pricing */}
      {plans.length > 0 && (
        <section id="plans" className="mx-auto max-w-5xl scroll-mt-24 px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">Plans & pricing</p>
          <OfferBanner
            className="mb-10 mt-4"
            offer={offer}
            action={
              supplierAccount ? (
                <Link to="/supplier/portal?section=subscription" className="inline-flex items-center justify-center rounded-lg bg-[#F41703] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d10f02]">Choose a plan</Link>
              ) : (
                <button type="button" onClick={() => openSupplierAuth('signup')} className="inline-flex items-center justify-center rounded-lg bg-[#F41703] px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-[#d10f02]">Register to claim</button>
              )
            }
          />
          <PlanTable
            plans={plans}
            offer={offer}
            renderAction={planAction}
            subtitle="Register free, then choose the plan that fits your business. Prices are per month; change or cancel any time from your supplier portal."
          />
        </section>
      )}

      {/* FAQ */}
      <section className="bg-gray-50">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="text-center text-2xl font-bold text-gray-900 sm:text-3xl">Frequently asked questions</h2>
          <div className="mt-8 border-t border-gray-200">
            {(offer ? [FAQ[0], offerFaq(offer), ...FAQ.slice(1)] : FAQ).map((f) => <FaqItem key={f.q} {...f} />)}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-gradient-to-r from-[#F41703] to-[#c41202] px-8 py-10 text-white sm:flex-row sm:items-center sm:px-12">
          <div>
            <h2 className="text-2xl font-bold">Ready to reach new export markets?</h2>
            <p className="mt-1 text-white/85">Create your free supplier account today.</p>
          </div>
          {supplierAccount ? (
            <Link to="/supplier/portal" className="rounded-lg bg-white px-6 py-3 font-semibold text-[#F41703] shadow-sm transition hover:bg-red-50">Open supplier portal</Link>
          ) : (
            <button onClick={() => openSupplierAuth('signup')} className="rounded-lg bg-white px-6 py-3 font-semibold text-[#F41703] shadow-sm transition hover:bg-red-50">Register now</button>
          )}
        </div>
      </section>
    </div>
  )
}

export default SupplierLanding
