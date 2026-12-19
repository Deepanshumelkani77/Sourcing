import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { apiError, getSupplierProfile } from '../../services/supplierPortalApi'
import { PORTAL_STATUS, SUPPLIER_TYPES } from '../../utils/supplierOptions'
import { FREE_SUBSCRIPTION, formatMoney } from '../../utils/supplierPlans'
import { Badge, Button, ErrorBanner, ICONS, Icon, PlanBadge, Spinner, Toaster, cx } from './portal/ui'
import OverviewSection from './portal/OverviewSection'
import CompanySection from './portal/CompanySection'
import BusinessSection from './portal/BusinessSection'
import CapabilitiesSection from './portal/CapabilitiesSection'
import ProductsSection from './portal/ProductsSection'
import DocumentsSection from './portal/DocumentsSection'
import AccountSection from './portal/AccountSection'
import SubscriptionSection from './portal/SubscriptionSection'
import BrandSection from './portal/BrandSection'
import AnalyticsSection from './portal/AnalyticsSection'
import { tx, msg, Rich, plural, placeText } from '../../utils/portalText'

const SECTIONS = [
  { key: 'overview', label: 'Overview', icon: 'home', Component: OverviewSection },
  { key: 'company', label: 'Company & contacts', icon: 'building', Component: CompanySection },
  { key: 'business', label: 'Business registration', icon: 'briefcase', Component: BusinessSection },
  { key: 'capabilities', label: 'Capabilities & terms', icon: 'cog', Component: CapabilitiesSection },
  { key: 'products', label: 'Product catalogue', icon: 'box', Component: ProductsSection },
  { key: 'brand', label: 'Brand & storefront', icon: 'sparkle', Component: BrandSection },
  { key: 'documents', label: 'Documents', icon: 'file', Component: DocumentsSection },
  { key: 'analytics', label: 'Analytics', icon: 'chart', Component: AnalyticsSection },
  { key: 'subscription', label: 'Plan & billing', icon: 'star', Component: SubscriptionSection },
  { key: 'account', label: 'Account settings', icon: 'user', Component: AccountSection }
]

const UNSAVED_PROMPT = 'You have unsaved changes. Leave this section without saving?'

const SupplierPortal = () => {
  useTranslation() // draws the portal again when the language changes
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const { supplierAccount, supplierLoading, openSupplierAuth, signOut, setSupplierAccount } = useSupplierAuth()

  const active = SECTIONS.find((s) => s.key === params.get('section')) || SECTIONS[0]
  const welcome = params.get('welcome') === '1'

  const [profile, setProfile] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [dirty, setDirty] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await getSupplierProfile()
      setProfile({ ...res.data, subscription: res.data.subscription || FREE_SUBSCRIPTION })
    } catch (err) {
      if (err?.response?.status === 401 || err?.response?.status === 403) {
        await signOut()
        if (err?.response?.status === 403) setError(apiError(err))
        return
      }
      setError(apiError(err, 'Could not load your supplier profile'))
    } finally {
      setLoading(false)
    }
  }, [signOut])

  useEffect(() => {
    if (supplierLoading) return
    if (!supplierAccount) {
      setLoading(false)
      return
    }
    load()
  }, [supplierLoading, supplierAccount?.id]) // eslint-disable-line react-hooks/exhaustive-deps

  // Browser-level guard for unsaved edits
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (e) => {
      e.preventDefault()
      e.returnValue = ''
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const goTo = (key) => {
    if (key === active.key) return
    if (dirty && !window.confirm(tx(UNSAVED_PROMPT))) return
    setDirty(false)
    const next = new URLSearchParams()
    if (key !== 'overview') next.set('section', key)
    setParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // Sections call this after saving so the header, completion and status stay current
  const onProfileChange = useCallback(
    (patch) => {
      setProfile((p) => ({ ...p, ...patch, supplier: patch.supplier || p.supplier, subscription: patch.subscription || p.subscription }))
      if (patch.supplier) {
        setSupplierAccount((a) =>
          a ? { ...a, supplier: { ...a.supplier, companyName: patch.supplier.companyName, status: patch.supplier.status } } : a
        )
      }
    },
    [setSupplierAccount]
  )

  const handleSignOut = async () => {
    if (dirty && !window.confirm(tx(UNSAVED_PROMPT))) return
    await signOut()
    navigate('/supplier')
  }

  /* ---------- states before the portal renders ---------- */
  if (supplierLoading || (supplierAccount && loading)) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center pt-16">
        <Spinner />
      </div>
    )
  }

  if (!supplierAccount) {
    return (
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 pb-16 pt-32 text-center">
        <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-red-50 text-[#F41703]">
          <Icon d={ICONS.lock} className="h-8 w-8" />
        </span>
        <h1 className="mt-5 text-2xl font-bold text-gray-900">{tx('Supplier portal')}</h1>
        <p className="mt-2 text-gray-600">{msg(error) || tx('Sign in to your supplier account to manage your company profile, products and documents.')}</p>
        <div className="mt-6 flex flex-col gap-3 sm:flex-row">
          <Button onClick={() => openSupplierAuth('login', '/supplier/portal')}>{tx('Supplier sign in')}</Button>
          <Button variant="secondary" onClick={() => openSupplierAuth('signup')}>{tx('Register your company')}</Button>
        </div>
        <Link to="/supplier" className="mt-6 text-sm font-medium text-gray-500 hover:text-[#F41703]">{tx('Learn about becoming a supplier →')}</Link>
      </div>
    )
  }

  if (!profile) {
    return (
      <div className="mx-auto max-w-3xl px-4 pb-16 pt-32">
        <ErrorBanner message={error || tx('Could not load your supplier profile')} onRetry={() => { setLoading(true); load() }} />
      </div>
    )
  }

  const { supplier, completion, subscription: sub } = profile
  const status = PORTAL_STATUS[supplier.status] || PORTAL_STATUS.new
  const logo = sub.features.companyLogo && supplier.branding?.logo?.url
  const renewalDue = sub.plan !== 'free' && sub.daysLeft !== null && sub.daysLeft <= 7 && !sub.cancelAtPeriodEnd && !sub.scheduledPlan && !sub.pendingInvoice
  const Section = active.Component

  return (
    <div className="min-h-screen bg-gray-50 pt-16">
      <Toaster />

      {/* Header */}
      <div className="border-b border-gray-200 bg-white">
        <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <div className="flex min-w-0 items-center gap-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#F41703] to-[#b51002] text-xl font-bold text-white shadow-lg shadow-red-100">
                {logo ? <img src={logo} alt="" className="h-full w-full bg-white object-cover" /> : (supplier.companyName || '?').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-xl font-bold text-gray-900 sm:text-2xl">{supplier.companyName}</h1>
                  <Badge className={status.badge}>
                    <span className={cx('h-1.5 w-1.5 rounded-full', status.dot)} />
                    {tx(status.label)}
                  </Badge>
                  {sub.verifiedBadge && (
                    <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
                      <Icon d={ICONS.shield} className="h-3 w-3" strokeWidth={2.2} /> {' '}{tx('Verified supplier')}
                    </Badge>
                  )}
                  <button onClick={() => goTo('subscription')} className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703]" title={tx('Plan & billing')}>
                    <PlanBadge plan={sub.plan} name={sub.planName} />
                  </button>
                </div>
                <p className="mt-0.5 text-sm text-gray-500">
                  <span className="font-mono font-medium text-gray-600">{supplier.supplierCode}</span>
                  {' · '}
                  {tx(SUPPLIER_TYPES[supplier.supplierType] || 'Supplier')}
                  {supplier.country ? ` · ${placeText(supplier)}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4">
              <div className="w-48">
                <div className="flex justify-between text-xs font-medium text-gray-500">
                  <span>{tx('Profile completion')}</span>
                  <span className="font-semibold text-gray-800">{completion.percent}%</span>
                </div>
                <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={completion.percent} aria-valuemin={0} aria-valuemax={100} aria-label={tx('Profile completion')}>
                  <div className={cx('h-full rounded-full transition-all', completion.percent >= 80 ? 'bg-emerald-500' : 'bg-[#F41703]')} style={{ width: `${completion.percent}%` }} />
                </div>
              </div>
              {sub.plan !== 'enterprise' && (
                <Button size="sm" icon="star" onClick={() => goTo('subscription')} className="hidden sm:inline-flex">{tx('Upgrade')}</Button>
              )}
              <Button variant="secondary" size="sm" icon="logout" onClick={handleSignOut}>{tx('Sign out')}</Button>
            </div>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8 lg:py-8">
        {/* Navigation */}
        <nav aria-label={tx('Supplier portal')} className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-2 shadow-sm lg:flex-col [scrollbar-width:none]">
            {SECTIONS.map((s) => {
              const on = s.key === active.key
              const sectionInfo = completion.sections
              const incomplete =
                (s.key === 'company' && sectionInfo.some((x) => ['company', 'contact'].includes(x.key) && !x.complete)) ||
                (s.key === 'capabilities' && sectionInfo.some((x) => x.key === 'capabilities' && !x.complete))
              const locked = s.key === 'analytics' && sub.features.analytics === 'none'
              const billingAlert = s.key === 'subscription' && (!!sub.pendingInvoice || renewalDue)
              return (
                <li key={s.key} className="flex-shrink-0">
                  <button
                    onClick={() => goTo(s.key)}
                    aria-current={on ? 'page' : undefined}
                    className={cx(
                      'flex w-full items-center gap-3 whitespace-nowrap rounded-xl px-3 py-2.5 text-sm font-medium transition',
                      on ? 'bg-red-50 text-[#F41703]' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'
                    )}
                  >
                    <Icon d={ICONS[s.icon]} className="h-[18px] w-[18px] flex-shrink-0" />
                    <span className="flex-1 text-left">{tx(s.label)}</span>
                    {incomplete && <span className="h-2 w-2 rounded-full bg-amber-400" title={tx('Required information missing')} />}
                    {locked && <Icon d={ICONS.lock} className="h-3.5 w-3.5 text-gray-300" />}
                    {billingAlert && <span className="h-2 w-2 rounded-full bg-amber-400" title={tx('Action needed')} />}
                  </button>
                </li>
              )
            })}
          </ul>
        </nav>

        <main className="min-w-0">
          {welcome && active.key === 'overview' && (
            <div className="mb-6 flex items-start justify-between gap-4 rounded-2xl border border-emerald-200 bg-emerald-50 px-5 py-4">
              <div>
                <p className="font-semibold text-emerald-800">{tx('Welcome to IndoChinaBridge, {{name}}!', { name: supplierAccount.firstName })}</p>
                <p className="mt-0.5 text-sm text-emerald-700">
                  <Rich text="Your supplier ID is <b>{{code}}</b>. Complete the steps below and submit your profile for verification." vars={{ code: supplier.supplierCode }} />
                </p>
              </div>
              <button onClick={() => setParams({}, { replace: true })} aria-label={tx('Dismiss')} className="text-emerald-600 hover:text-emerald-800">✕</button>
            </div>
          )}

          {sub.pendingInvoice && active.key !== 'subscription' && (
            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-amber-800">
                <Rich
                  text="Your <b>{{plan}}</b> is awaiting payment of <b>{{amount}}</b> (invoice {{number}})."
                  vars={{ plan: tx(sub.pendingInvoice.planName), amount: formatMoney(sub.pendingInvoice.amount, sub.pendingInvoice.currency), number: sub.pendingInvoice.invoiceNumber }}
                />
                {sub.pendingInvoice.bonusMonths > 0 && <> {tx('Your next month is free with this payment.')}</>}
              </p>
              <Button size="sm" variant="secondary" onClick={() => goTo('subscription')}>{tx('View invoice')}</Button>
            </div>
          )}
          {renewalDue && active.key !== 'subscription' && (
            <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-sky-200 bg-sky-50 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              <p className="text-sm text-sky-800">
                <Rich text="Your <b>{{plan}}</b> ends in {{n}} day{{s}}. Renew to keep your features." vars={{ plan: tx(sub.planName), n: sub.daysLeft, s: plural(sub.daysLeft) }} />
              </p>
              <Button size="sm" icon="refresh" onClick={() => goTo('subscription')}>{tx('Renew')}</Button>
            </div>
          )}

          <Section key={active.key} profile={profile} onProfileChange={onProfileChange} onDirtyChange={setDirty} goTo={goTo} reload={load} />
        </main>
      </div>
    </div>
  )
}

export default SupplierPortal
