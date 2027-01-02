import React, { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { useTranslation } from 'react-i18next'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import { apiError, getSupplierProfile } from '../../services/supplierPortalApi'
import { PORTAL_STATUS, supplierTypeLabel } from '../../utils/supplierOptions'
import { FREE_SUBSCRIPTION, formatMoney } from '../../utils/supplierPlans'
import { Badge, Button, ErrorBanner, ICONS, Icon, Spinner, Toaster, cx, toast } from './portal/ui'
import OverviewSection from './portal/OverviewSection'
import CompanySection from './portal/CompanySection'
import CapabilitiesSection from './portal/CapabilitiesSection'
import ProductsSection from './portal/ProductsSection'
import AccountSection from './portal/AccountSection'
import SubscriptionSection from './portal/SubscriptionSection'
import BrandSection from './portal/BrandSection'
import AnalyticsSection from './portal/AnalyticsSection'
import WarehouseSection from './portal/WarehouseSection'
import SupplierTopBar, { SupplierFooter } from './portal/SupplierTopBar'
import { tx, msg, Rich, plural, placeText } from '../../utils/portalText'
import { buildChecklist } from './portal/profileChecklist'

const SECTIONS = [
  { key: 'overview', label: 'Overview', icon: 'home', Component: OverviewSection },
  { key: 'company', label: 'Company information', icon: 'building', Component: CompanySection },
  { key: 'certificates', label: 'Company certificates', icon: 'shield', Component: CompanySection },
  { key: 'contacts', label: 'Contact / authorized person', icon: 'contact', Component: CompanySection },
  { key: 'locations', label: 'Other locations', icon: 'pin', Component: CompanySection },
  { key: 'capabilities', label: 'Capabilities', icon: 'cog', Component: CapabilitiesSection },
  { key: 'terms', label: 'Agreement terms', icon: 'file', Component: CapabilitiesSection },
  { key: 'products', label: 'Product catalogue', icon: 'box', Component: ProductsSection },
  { key: 'brand', label: 'Brand & storefront', icon: 'sparkle', Component: BrandSection },
  { key: 'warehouse', label: 'Warehouse & samples', icon: 'warehouse', Component: WarehouseSection },
  { key: 'analytics', label: 'Analytics', icon: 'chart', Component: AnalyticsSection },
  { key: 'subscription', label: 'Plan & billing', icon: 'star', Component: SubscriptionSection },
  { key: 'account', label: 'Account settings', icon: 'user', Component: AccountSection }
]

// New suppliers unlock the portal one section at a time, in this order.
// Overview is always shown; Plan & billing can always be opened from upgrade links.
const SETUP_STEPS = ['company', 'certificates', 'contacts', 'locations', 'capabilities', 'terms', 'products', 'brand']
const SETUP_DONE = SETUP_STEPS.length
// Sections with their own Back / Save & next bar
const STEPPED = ['company', 'certificates', 'contacts', 'locations', 'capabilities', 'terms']
const ALWAYS_OPEN = ['overview', 'subscription']
// v5: Capabilities & terms was split into Capabilities and Agreement terms
const setupStorageKey = (id) => `supplier_setup_v5_${id}`
// Progress saved by older versions, moved to today's step numbers.
// v4 added certificates (after company); v5 added Agreement terms (after capabilities, step 4).
const afterTerms = (n) => (n >= 5 ? n + 1 : n)
const LEGACY_KEYS = [
  ['supplier_setup_v4_', (n) => afterTerms(n)],
  ['supplier_setup_v3_', (n) => afterTerms(n >= 1 ? n + 1 : 0)],
  ['supplier_setup_v2_', (n) => afterTerms(n >= 1 ? n + 3 : 0)]
]
const legacySetupStep = (id) => {
  try {
    for (const [prefix, convert] of LEGACY_KEYS) {
      const old = localStorage.getItem(prefix + id)
      if (old === null) continue
      return String(convert(Number(old) || 0))
    }
  } catch { /* private mode */ }
  return null
}

// Which step a supplier has reached. Existing suppliers (submitted, or with the
// required details already filled before this was added) see the full portal.
const resolveSetupStep = (data) => {
  const { supplier, completion, counts = {} } = data
  if (!supplier || supplier.status !== 'new') return SETUP_DONE
  let stored = null
  try { stored = localStorage.getItem(setupStorageKey(supplier._id)) } catch { /* private mode */ }
  if (stored === null) stored = legacySetupStep(supplier._id)
  if (stored === null && completion?.readyForReview) return SETUP_DONE
  // On this browser the menu grows only with the supplier's own "Save & next" clicks
  if (stored !== null) return Math.min(Math.max(Number(stored) || 0, 0), SETUP_DONE)
  // First visit on this browser: work out the step from what was saved on another device.
  // Details created at sign-up (company name, first contact) do not count, so a new
  // supplier starts with only Overview and Company information.
  const s = supplier
  const biz = s.business || {}
  const companyDone = !!(s.companyNameChinese?.trim() && biz.unifiedSocialCreditCode?.trim() && biz.registrationNumber?.trim() && s.city?.trim() && s.address?.trim())
  const capsDone = !!(s.capabilities?.categories?.length && s.capabilities?.mainProducts?.length)
  let step = companyDone ? 1 : 0
  if (biz.certifications?.length) step = Math.max(step, 2)
  if (s.addresses?.length) step = Math.max(step, 4)
  if (capsDone) step = Math.max(step, 5)
  if (capsDone && s.commercial?.paymentTerms) step = Math.max(step, 6)
  if (counts.products > 0) step = Math.max(step, 7)
  return step
}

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
  const [setupStep, setSetupStep] = useState(null)

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await getSupplierProfile()
      setProfile({ ...res.data, subscription: res.data.subscription || FREE_SUBSCRIPTION })
      setSetupStep((s) => Math.max(s ?? 0, resolveSetupStep(res.data)))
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

  const inSetup = setupStep !== null && setupStep < SETUP_DONE
  const isOpen = (key) => !inSetup || ALWAYS_OPEN.includes(key) || (SETUP_STEPS.includes(key) && SETUP_STEPS.indexOf(key) <= setupStep)

  // Remember progress, and keep new suppliers on the step they have reached
  useEffect(() => {
    if (setupStep === null || !profile?.supplier?._id) return
    try { localStorage.setItem(setupStorageKey(profile.supplier._id), String(setupStep)) } catch { /* private mode */ }
  }, [setupStep, profile?.supplier?._id])
  useEffect(() => {
    if (!inSetup) return
    const onOverviewByDefault = active.key === 'overview' && !params.get('section') && !params.get('opened')
    if (onOverviewByDefault || !isOpen(active.key)) {
      setParams({ section: SETUP_STEPS[setupStep] }, { replace: true })
    }
  }, [inSetup, setupStep, active.key]) // eslint-disable-line react-hooks/exhaustive-deps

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

  // force: the section has already saved its changes, so skip the unsaved-changes prompt
  const goTo = (key, { force = false } = {}) => {
    if (key === active.key) return
    if (!isOpen(key)) {
      const label = SECTIONS.find((s) => s.key === SETUP_STEPS[setupStep])?.label
      toast(tx('Finish {{section}} first, then click Next', { section: tx(label) }), 'error')
      key = SETUP_STEPS[setupStep]
      if (key === active.key) return
    }
    if (dirty && !force && !window.confirm(tx(UNSAVED_PROMPT))) return
    setDirty(false)
    const next = new URLSearchParams()
    if (key !== 'overview') next.set('section', key)
    else if (inSetup) next.set('opened', '1')
    setParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }

  // "Next" in setup: unlock the following section and open it
  const goNextStep = () => {
    const i = SETUP_STEPS.indexOf(active.key)
    const nextStep = Math.max(setupStep, i + 1)
    setDirty(false)
    setSetupStep(nextStep)
    const next = new URLSearchParams()
    if (nextStep < SETUP_DONE && i + 1 < SETUP_DONE) next.set('section', SETUP_STEPS[i + 1])
    setParams(next)
    window.scrollTo({ top: 0, behavior: 'smooth' })
    if (nextStep >= SETUP_DONE) toast('Setup complete. Your full supplier portal is now open.')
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

  // Supplier-only layout: its own top bar and footer instead of the website navbar
  const shell = (content) => {
    const s = profile?.supplier
    const logo = profile?.subscription?.features?.companyLogo && s?.branding?.logo?.url
    const menu = supplierAccount && profile
      ? [
          { key: 'overview', label: 'Overview', icon: 'home', onClick: () => goTo('overview') },
          isOpen('subscription') && { key: 'subscription', label: 'Plan & billing', icon: 'star', onClick: () => goTo('subscription') },
          isOpen('account') && { key: 'account', label: 'Account settings', icon: 'user', onClick: () => goTo('account') },
        ].filter(Boolean)
      : []
    return (
      <div className="flex min-h-screen flex-col bg-gray-50">
        <SupplierTopBar
          account={supplierAccount}
          company={s ? { name: s.companyName, code: s.supplierCode, logo } : null}
          menu={menu}
          onSignOut={handleSignOut}
        />
        <div className="flex-1">{content}</div>
        <SupplierFooter />
      </div>
    )
  }

  /* ---------- states before the portal renders ---------- */
  if (supplierLoading || (supplierAccount && loading)) {
    return shell(
      <div className="flex min-h-[60vh] items-center justify-center">
        <Spinner />
      </div>
    )
  }

  if (!supplierAccount) {
    return shell(
      <div className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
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
    return shell(
      <div className="mx-auto max-w-3xl px-4 py-16">
        <ErrorBanner message={error || tx('Could not load your supplier profile')} onRetry={() => { setLoading(true); load() }} />
      </div>
    )
  }

  const { supplier, completion, subscription: sub } = profile
  // Warehouse add-on: listed once the team switches it on, or while a supplier still has it
  const warehouseShown = !!(profile.warehouse?.available || profile.warehouse?.active)
  // Header bar matches the Overview checklist (one row per portal page)
  const progress = buildChecklist(profile).percent
  const status = PORTAL_STATUS[supplier.status] || PORTAL_STATUS.new
  const logo = sub.features.companyLogo && supplier.branding?.logo?.url
  const renewalDue = sub.plan !== 'free' && sub.daysLeft !== null && sub.daysLeft <= 7 && !sub.cancelAtPeriodEnd && !sub.scheduledPlan && !sub.pendingInvoice
  const Section = active.Component

  return shell(
    <>
      <Toaster />

      {/* Company profile card (compact) */}
      <div className="mx-auto max-w-7xl px-4 pt-5 sm:px-6 lg:px-8 lg:pt-6">
        <section className="relative overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div aria-hidden="true" className="absolute inset-y-0 left-0 w-1 bg-gradient-to-b from-[#F41703] to-orange-400" />
          <div className="flex flex-col gap-4 px-5 py-4 lg:flex-row lg:items-center lg:gap-6">
            <div className="flex min-w-0 flex-1 items-center gap-4">
              <div className="flex h-14 w-14 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gradient-to-br from-[#F41703] to-[#b51002] text-xl font-bold text-white shadow-md ring-1 ring-gray-100">
                {logo ? <img src={logo} alt="" className="h-full w-full bg-white object-contain p-1" /> : (supplier.companyName || '?').charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="truncate text-lg font-bold tracking-tight text-gray-900 sm:text-xl">{supplier.companyName}</h1>
                  {/* A verified supplier with the paid badge shows the shield badge only, not the same words twice */}
                  {!(sub.verifiedBadge && supplier.status === 'verified') && (
                    <Badge className={status.badge}>
                      <span className={cx('h-1.5 w-1.5 rounded-full', status.dot)} />
                      {tx(status.label)}
                    </Badge>
                  )}
                  {sub.verifiedBadge && (
                    <Badge className="bg-emerald-50 text-emerald-700 ring-emerald-200">
                      <Icon d={ICONS.shield} className="h-3 w-3" strokeWidth={2.2} /> {' '}{tx('Verified supplier')}
                    </Badge>
                  )}
                  <button type="button" onClick={() => goTo('subscription')} title={tx('Plan & billing')} className="rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703]">
                    <Badge className="bg-amber-50 text-amber-800 ring-amber-200 transition hover:bg-amber-100">
                      <Icon d={sub.plan === 'enterprise' ? ICONS.crown : ICONS.star} className="h-3 w-3" strokeWidth={2.2} />
                      {tx(sub.planName || 'Free Plan')}
                    </Badge>
                  </button>
                </div>
                <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-sm text-gray-500">
                  <span className="font-mono font-medium text-gray-700">{supplier.supplierCode}</span>
                  <span className="inline-flex items-center gap-1"><Icon d={ICONS.building} className="h-3.5 w-3.5 text-gray-400" />{supplierTypeLabel(supplier, tx)}</span>
                  {supplier.country && <span className="inline-flex items-center gap-1"><Icon d={ICONS.pin} className="h-3.5 w-3.5 text-gray-400" />{placeText(supplier)}</span>}
                  <button type="button" onClick={() => goTo('products')} className="inline-flex items-center gap-1 hover:text-[#F41703]"><Icon d={ICONS.box} className="h-3.5 w-3.5 text-gray-400" />{tx('{{n}} products', { n: profile.counts?.products ?? 0 })}</button>
                </p>
              </div>
            </div>

            <div className="flex items-center gap-4 border-t border-gray-100 pt-3 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div className="min-w-0 flex-1 lg:w-52 lg:flex-none">
                <div className="flex items-baseline justify-between text-xs">
                  <span className="font-medium text-gray-500">{progress >= 100 ? tx('Profile complete') : tx('Profile completion')}</span>
                  <span className={cx('text-sm font-bold', progress >= 80 ? 'text-emerald-600' : 'text-[#F41703]')}>{progress}%</span>
                </div>
                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100} aria-label={tx('Profile completion')}>
                  <div className={cx('h-full rounded-full transition-all duration-700', progress >= 80 ? 'bg-gradient-to-r from-emerald-400 to-emerald-600' : 'bg-gradient-to-r from-[#F41703] to-orange-400')} style={{ width: `${progress}%` }} />
                </div>
              </div>
              {sub.plan !== 'enterprise' && (
                <Button size="sm" icon="star" onClick={() => goTo('subscription')} className="flex-shrink-0">{tx('Upgrade')}</Button>
              )}
            </div>
          </div>
        </section>
      </div>

      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)] gap-6 px-4 py-6 sm:px-6 lg:grid-cols-[240px_1fr] lg:px-8 lg:py-8">
        {/* Navigation */}
        <nav aria-label={tx('Supplier portal')} className="lg:sticky lg:top-24 lg:self-start">
          <ul className="flex gap-1 overflow-x-auto rounded-2xl border border-gray-200 bg-white p-2 shadow-sm lg:flex-col [scrollbar-width:none]">
            {SECTIONS.filter((s) => isOpen(s.key) && (s.key !== 'subscription' || !inSetup || active.key === 'subscription') && (s.key !== 'warehouse' || warehouseShown)).map((s) => {
              const on = s.key === active.key
              const sectionInfo = completion.sections
              const incomplete =
                (s.key === 'company' && sectionInfo.some((x) => x.key === 'company' && !x.complete)) ||
                (s.key === 'contacts' && sectionInfo.some((x) => x.key === 'contact' && !x.complete)) ||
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

          <Section
            key={active.key}
            profile={profile}
            onProfileChange={onProfileChange}
            onDirtyChange={setDirty}
            goTo={goTo}
            part={active.key}
            canOpen={isOpen}
            reload={load}
            setupNext={inSetup && STEPPED.includes(active.key) ? { label: SECTIONS.find((s) => s.key === SETUP_STEPS[SETUP_STEPS.indexOf(active.key) + 1]).label, go: goNextStep } : null}
          />

          {/* Company, certificates, contact, locations, capabilities and agreement terms have their own step buttons, including the setup "Next" */}
          {inSetup && SETUP_STEPS.includes(active.key) && !STEPPED.includes(active.key) && (() => {
            const i = SETUP_STEPS.indexOf(active.key)
            const nextLabel = i + 1 < SETUP_DONE ? SECTIONS.find((s) => s.key === SETUP_STEPS[i + 1]).label : null
            const need = active.key === 'capabilities' ? ['capabilities'] : []
            const missing = completion.sections.filter((s) => need.includes(s.key) && !s.complete).flatMap((s) => s.missing)
            const blocked = dirty || missing.length > 0
            const optional = need.length === 0
            return (
              <div className="mt-6 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white px-5 py-4 shadow-sm sm:flex-row sm:items-center sm:justify-between">
                <p className="text-sm text-gray-600">
                  {dirty
                    ? tx('Save your changes first, then click Next.')
                    : missing.length
                      ? tx('Still needed: {{fields}}', { fields: missing.map((m) => tx(m)).join(', ') })
                      : optional
                        ? tx('This step is optional. You can fill it in now or later.')
                        : tx('All required details are saved.')}
                </p>
                <Button onClick={goNextStep} disabled={blocked} className="sm:min-w-[220px]">
                  {nextLabel ? tx('Next: {{section}}', { section: tx(nextLabel) }) : tx('Finish setup')} →
                </Button>
              </div>
            )
          })()}
        </main>
      </div>
    </>
  )
}

export default SupplierPortal
