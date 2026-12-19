import React, { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { getSupplierPlans, getSupplierSubscription } from '../../services/supplierPortalApi'
import PlanTable from '../../components/supplier/PlanTable'
import { VisitorOfferPopup } from '../../components/supplier/OfferPopup'
import { useSupplierText } from '../../utils/useSupplierText'

const PLANS_PAGE = '/supplier/portal?section=subscription'

const HERO_IMAGE = 'https://images.unsplash.com/photo-1581091226825-a6a2a5aee158?auto=format&fit=crop&w=1800&q=80'
const SIDE_IMAGE = 'https://images.unsplash.com/photo-1565793298595-6a879b1d9492?auto=format&fit=crop&w=1200&q=80'

const Svg = ({ d, className = 'h-6 w-6' }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {[].concat(d).map((p) => <path key={p} d={p} />)}
  </svg>
)

// The text for each of these is in the locale files, under supplierPage
const BENEFITS = [
  { key: 'demand', icon: ['M17 20h5v-2a3 3 0 0 0-5.36-1.86', 'M9 20H2v-2a3 3 0 0 1 5.36-1.86', 'M15 7a3 3 0 1 1-6 0 3 3 0 0 1 6 0Z', 'M7 20v-2c0-.66.13-1.29.36-1.86a5 5 0 0 1 9.28 0c.23.57.36 1.2.36 1.86v2'] },
  { key: 'verified', icon: ['M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7l8-4Z', 'm9 12 2 2 4-4'] },
  { key: 'profile', icon: ['M4 4h16v16H4z', 'M4 9h16', 'M9 20V9'] },
  { key: 'plan', icon: ['M12 2v20', 'M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6'] }
]
const STEPS = ['account', 'profile', 'documents', 'verified']
const FAQ = ['free', 'change', 'time', 'privacy', 'update', 'existing']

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

const PrimaryCta = ({ supplierAccount, openSupplierAuth, className = '' }) => {
  const { t } = useSupplierText()
  return supplierAccount ? (
    <Link to="/supplier/portal" className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#F41703] px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-[#d10f02] ${className}`}>
      {t('common.goPortal')}
      <Svg d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4" />
    </Link>
  ) : (
    <button onClick={() => openSupplierAuth('signup')} className={`inline-flex items-center justify-center gap-2 rounded-lg bg-[#F41703] px-6 py-3 font-semibold text-white shadow-sm transition hover:bg-[#d10f02] ${className}`}>
      {t('common.register')}
      <Svg d="M5 12h14M13 6l6 6-6 6" className="h-4 w-4" />
    </button>
  )
}

const SupplierLanding = () => {
  const { t, server, date } = useSupplierText()
  const { supplierAccount, supplierLoading, openSupplierAuth } = useSupplierAuth()
  const [plans, setPlans] = useState([])
  const [currentPlan, setCurrentPlan] = useState(null)
  const [offer, setOffer] = useState(null)
  const accountId = supplierAccount?._id || supplierAccount?.id || null
  const signedIn = Boolean(supplierAccount)

  // Plans and prices are only shown to signed-in suppliers, with the offer only while that
  // supplier can still use it. Visitors just get the offer itself.
  useEffect(() => {
    if (supplierLoading) return undefined
    let active = true
    const request = signedIn
      ? getSupplierSubscription().then(({ data }) => ({ plans: data.plans, currentPlan: data.subscription.plan, offer: data.subscription.offer }))
      : getSupplierPlans().then((res) => ({ plans: [], currentPlan: null, offer: res.offer }))
    request
      .catch(() => ({ plans: [], currentPlan: null, offer: null }))
      .then((next) => {
        if (!active) return
        setPlans(next.plans)
        setCurrentPlan(next.currentPlan)
        setOffer(next.offer || null)
      })
    return () => { active = false }
  }, [supplierLoading, signedIn, accountId])

  const planAction = (p) => (
    <Link
      to={PLANS_PAGE}
      className={`inline-flex w-full items-center justify-center rounded-lg px-4 py-2.5 text-sm font-semibold transition sm:w-auto ${p.recommended ? 'bg-[#F41703] text-white hover:bg-[#d10f02]' : 'bg-white text-[#1d3b5c] ring-1 ring-[#1d3b5c]/20 hover:bg-white/70'}`}
    >
      {p.price && p.key !== currentPlan ? t('plans.choose', { plan: server(p.shortName) }) : t('plans.manage')}
    </Link>
  )

  const faq = FAQ.map((key) => ({ key, q: t(`faq.${key}.q`), a: t(`faq.${key}.a`) }))
  if (offer) {
    const ends = offer.endsAt ? ` ${t('offer.faqEnds', { date: date(offer.endsAt) })}` : ''
    faq.splice(1, 0, { key: 'offer', q: t('offer.faqQ'), a: t('offer.faqA', { count: offer.freeMonths }) + ends })
  }

  return (
    <div className="min-h-screen bg-white pt-16">
      <VisitorOfferPopup offer={offer} />

      {/* Hero */}
      <section className="relative overflow-hidden">
        <img src={HERO_IMAGE} alt={t('hero.imageAlt')} className="absolute inset-0 h-full w-full object-cover" />
        <div className="absolute inset-0 bg-gradient-to-r from-gray-950/90 via-gray-900/75 to-gray-900/30" />
        <div className="relative mx-auto max-w-7xl px-4 py-20 sm:px-6 sm:py-28 lg:px-8">
          <div className="max-w-2xl">
            <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold uppercase tracking-wider text-white ring-1 ring-white/20">
              <span className="h-1.5 w-1.5 rounded-full bg-[#F41703]" />
              {t('hero.badge')}
            </span>
            <h1 className="mt-5 text-3xl font-bold leading-tight text-white sm:text-5xl">
              {t('hero.title')}
            </h1>
            <p className="mt-5 text-base leading-relaxed text-white/80 sm:text-lg">
              {t('hero.text')}
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              <PrimaryCta supplierAccount={supplierAccount} openSupplierAuth={openSupplierAuth} />
              {!supplierAccount && (
                <button onClick={() => openSupplierAuth('login')} className="inline-flex items-center justify-center rounded-lg bg-white/10 px-6 py-3 font-semibold text-white ring-1 ring-white/30 backdrop-blur transition hover:bg-white/20">
                  {t('common.signIn')}
                </button>
              )}
            </div>
            <p className="mt-5 text-sm text-white/60">{t('hero.note')}</p>
          </div>
        </div>
      </section>

      {/* Benefits */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
        <div className="max-w-2xl">
          <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">{t('benefits.label')}</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">{t('benefits.title')}</h2>
        </div>
        <div className="mt-10 grid gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {BENEFITS.map((b) => (
            <div key={b.key} className="rounded-2xl border border-gray-200 bg-white p-6 transition hover:border-red-200 hover:shadow-lg hover:shadow-red-50">
              <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-red-50 text-[#F41703]">
                <Svg d={b.icon} />
              </span>
              <h3 className="mt-4 text-lg font-semibold text-gray-900">{t(`benefits.${b.key}.title`)}</h3>
              <p className="mt-2 text-sm leading-relaxed text-gray-600">{t(`benefits.${b.key}.text`)}</p>
            </div>
          ))}
        </div>
      </section>

      {/* How it works */}
      <section className="bg-gray-50">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 sm:py-20 lg:px-8">
          <div className="text-center">
            <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">{t('steps.label')}</p>
            <h2 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">{t('steps.title')}</h2>
          </div>
          <ol className="mt-12 grid gap-8 md:grid-cols-4">
            {STEPS.map((s, i) => (
              <li key={s} className="relative text-center">
                {i < STEPS.length - 1 && <span className="absolute left-[calc(50%+2rem)] top-6 hidden h-px w-[calc(100%-4rem)] bg-gray-300 md:block" aria-hidden="true" />}
                <span className="relative mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-[#F41703] text-lg font-bold text-white shadow-lg shadow-red-200">{i + 1}</span>
                <h3 className="mt-4 font-semibold text-gray-900">{t(`steps.${s}.title`)}</h3>
                <p className="mx-auto mt-2 max-w-[240px] text-sm leading-relaxed text-gray-600">{t(`steps.${s}.text`)}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Requirements */}
      <section className="mx-auto grid max-w-7xl items-center gap-12 px-4 py-16 sm:px-6 sm:py-20 lg:grid-cols-2 lg:px-8">
        <div className="relative overflow-hidden rounded-2xl">
          <img src={SIDE_IMAGE} alt={t('requirements.imageAlt')} className="h-72 w-full object-cover sm:h-96" />
        </div>
        <div>
          <p className="text-sm font-semibold uppercase tracking-wider text-[#F41703]">{t('requirements.label')}</p>
          <h2 className="mt-2 text-2xl font-bold text-gray-900 sm:text-3xl">{t('requirements.title')}</h2>
          <ul className="mt-6 space-y-4">
            {t('requirements.items', { returnObjects: true }).map((r) => (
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

      {/* Plans & pricing: signed-in suppliers only */}
      {signedIn && plans.length > 0 && (
        <section id="plans" className="mx-auto max-w-5xl scroll-mt-24 px-4 pb-16 sm:px-6 sm:pb-20 lg:px-8">
          <h2 className="mb-2 text-sm font-semibold uppercase tracking-wider text-[#F41703]">{t('plans.label')}</h2>
          <PlanTable
            plans={plans}
            currentPlan={currentPlan}
            offer={offer}
            renderAction={planAction}
            subtitle={t('plans.subtitle')}
          />
        </section>
      )}

      {/* FAQ */}
      <section className="bg-gray-50">
        <div className="mx-auto max-w-3xl px-4 py-16 sm:px-6 sm:py-20">
          <h2 className="text-center text-2xl font-bold text-gray-900 sm:text-3xl">{t('faq.title')}</h2>
          <div className="mt-8 border-t border-gray-200">
            {faq.map((f) => <FaqItem key={f.key} q={f.q} a={f.a} />)}
          </div>
        </div>
      </section>

      {/* Final CTA */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="flex flex-col items-start justify-between gap-6 rounded-2xl bg-gradient-to-r from-[#F41703] to-[#c41202] px-8 py-10 text-white sm:flex-row sm:items-center sm:px-12">
          <div>
            <h2 className="text-2xl font-bold">{t('cta.title')}</h2>
            <p className="mt-1 text-white/85">{t('cta.text')}</p>
          </div>
          {supplierAccount ? (
            <Link to="/supplier/portal" className="rounded-lg bg-white px-6 py-3 font-semibold text-[#F41703] shadow-sm transition hover:bg-red-50">{t('cta.open')}</Link>
          ) : (
            <button onClick={() => openSupplierAuth('signup')} className="rounded-lg bg-white px-6 py-3 font-semibold text-[#F41703] shadow-sm transition hover:bg-red-50">{t('cta.register')}</button>
          )}
        </div>
      </section>
    </div>
  )
}

export default SupplierLanding
