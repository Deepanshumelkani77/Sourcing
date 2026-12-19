import React, { useState, useEffect } from 'react'
import { useAuth } from '../context/AuthProvider'
import { AppContext } from '../context/AppContext'
import { useTranslation } from 'react-i18next'
import { getAllServices } from '../services/serviceApi'
import { getMe } from '../services/authApi'
import { LightGrid, Reveal } from '../components/effects/Effects'
import {
  IconChecklist,
  IconCostSheet,
  IconDesign,
  IconEndToEnd,
  IconFactory,
  IconFlask,
  IconInspect,
  IconProduct,
  IconQuality,
  IconShipping,
  IconSupplier,
  IconTruck,
} from '../components/effects/LineIcons'

const API_URL = import.meta.env.VITE_API_URL || 'https://courtly-papayawhip-coyote-22.hostingersite.com'

const PIPELINE = ['supplier', 'sample', 'order', 'production', 'qc', 'dispatch', 'delivery']

/* ------------------------------------------------------------------ */
/* Icons                                                              */
/* ------------------------------------------------------------------ */
const Svg = ({ children, className = 'w-5 h-5', sw = 2 }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={sw}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    {children}
  </svg>
)

const CheckIcon = ({ className, sw = 3 }) => (
  <Svg className={className} sw={sw}>
    <path d="m5 13 4 4L19 7" />
  </Svg>
)
const CloseIcon = ({ className }) => (
  <Svg className={className}>
    <path d="M18 6 6 18M6 6l12 12" />
  </Svg>
)
const ArrowIcon = ({ className = 'w-4 h-4' }) => (
  <Svg className={className}>
    <path d="M5 12h14M13 6l6 6-6 6" />
  </Svg>
)
const PlusIcon = ({ className = 'w-4 h-4' }) => (
  <Svg className={className}>
    <path d="M12 5v14M5 12h14" />
  </Svg>
)

// Services and phases come from the database; these match them by id
const PHASE_ART = { source: IconSupplier, sample: IconFlask, order: IconFactory, quality: IconShipping }
const SERVICE_ART = {
  'supplier-identification': IconSupplier,
  'supplier-evaluation': IconChecklist,
  'sample-inspection': IconFlask,
  'buyer-sample-approval': IconQuality,
  'order-placement': IconCostSheet,
  'contract-documentation': IconDesign,
  'production-monitoring': IconFactory,
  'quality-inspection': IconInspect,
  'quantity-verification': IconProduct,
  'dispatch-coordination': IconShipping,
  'local-transportation': IconTruck,
  'receiving-delivery': IconEndToEnd,
}
// a service added later in the admin panel gets the icon of its phase
const artFor = (service) => SERVICE_ART[service.id] || PHASE_ART[service.phaseId] || IconProduct

/* ------------------------------------------------------------------ */
/* Shared styles                                                      */
/* ------------------------------------------------------------------ */
const ring =
  'focus:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-[#F41703]'
const redButton = 'bg-[#F41703] text-white transition-colors hover:bg-[#d31402]'
const outlineButton =
  'border border-gray-300 text-gray-700 transition-colors hover:border-[#F41703] hover:text-[#F41703]'
const closeButton =
  'flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-600 transition-colors hover:bg-gray-200'
const inputCls =
  'w-full rounded-xl border border-gray-300 bg-white px-4 py-3 text-base sm:text-sm text-gray-900 placeholder-gray-400 outline-none transition focus:border-[#F41703] focus:ring-4 focus:ring-[#F41703]/10'

const Field = ({ label, required, as = 'input', className = '', ...props }) => (
  <label className={`block ${className}`}>
    <span className="mb-1.5 block text-sm font-semibold text-gray-700">
      {label}
      {required && <span className="text-[#F41703]"> *</span>}
    </span>
    {as === 'textarea' ? (
      <textarea required={required} className={inputCls} {...props} />
    ) : (
      <input required={required} className={inputCls} {...props} />
    )}
  </label>
)

/* ------------------------------------------------------------------ */
/* Service card                                                       */
/* ------------------------------------------------------------------ */
const ServiceCard = ({ service, selected, onToggle, onOpen, delay, className, t }) => {
  const Art = artFor(service)
  return (
    <Reveal as="article" delay={delay} className={className}>
      <div className={`fx-card fx-act ${selected ? 'is-selected' : ''}`}>
        <div className="fx-body flex flex-col p-6 lg:p-7">
          <div className="mb-5 flex items-start justify-between">
            <Art />
            {selected && (
              <span className="svc-pop flex h-8 w-8 items-center justify-center rounded-full bg-[#F41703] text-white">
                <CheckIcon className="h-4 w-4" />
              </span>
            )}
          </div>
          <h3 className="mb-2 text-xl font-semibold leading-snug text-gray-900">{service.title}</h3>
          <p className="mb-6 leading-relaxed text-gray-600">{service.description}</p>

          <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => onOpen(service)}
              aria-label={`${t('services.viewDetails')}: ${service.title}`}
              className={`group/more inline-flex min-h-11 items-center gap-1.5 rounded-lg font-semibold text-gray-700 transition-colors hover:text-[#F41703] ${ring}`}
            >
              {t('services.viewDetails')}
              <ArrowIcon className="h-4 w-4 transition-transform group-hover/more:translate-x-1" />
            </button>
            <button
              type="button"
              aria-pressed={selected}
              aria-label={`${t('services.add')}: ${service.title}`}
              onClick={() => onToggle(service.id)}
              className={`inline-flex min-h-11 items-center gap-1.5 rounded-lg px-5 font-semibold ${ring} ${
                selected
                  ? redButton
                  : 'border border-[#F41703] text-[#F41703] transition-colors hover:bg-[#F41703] hover:text-white'
              }`}
            >
              {selected ? <CheckIcon className="h-4 w-4" /> : <PlusIcon />}
              {selected ? t('services.added') : t('services.add')}
            </button>
          </div>
        </div>
      </div>
    </Reveal>
  )
}

/* ------------------------------------------------------------------ */
/* Detail modal                                                       */
/* ------------------------------------------------------------------ */
const DetailModal = ({ service, selected, onToggle, onClose, t }) => {
  const Art = artFor(service)
  return (
    <div
      className="svc-fade fixed inset-0 z-[60] flex items-end justify-center bg-gray-950/60 backdrop-blur-sm sm:items-center sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={service.title}
        onClick={(e) => e.stopPropagation()}
        className="svc-pop flex max-h-[92vh] w-full max-w-2xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
      >
        <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-6 py-6 sm:px-8">
          <div className="is-in fx-play fx-act flex items-center gap-5">
            <span className="flex-shrink-0"><Art /></span>
            <div>
              <p className="text-sm font-semibold text-[#F41703]">{service.phaseName}</p>
              <h3 className="mt-1 text-2xl font-bold leading-tight text-gray-900 sm:text-3xl">{service.title}</h3>
            </div>
          </div>
          <button type="button" onClick={onClose} aria-label={t('services.close')} className={`${closeButton} ${ring}`}>
            <CloseIcon className="h-5 w-5" />
          </button>
        </div>

        <div className="flex-1 space-y-8 overflow-y-auto px-6 py-7 sm:px-8">
          <section>
            <h4 className="mb-2 text-lg font-semibold text-gray-900">{t('services.whatWeDo')}</h4>
            <p className="leading-relaxed text-gray-700">{service.details}</p>
          </section>

          <section>
            <h4 className="mb-4 text-lg font-semibold text-gray-900">{t('services.whatsIncluded')}</h4>
            <ul className="is-in grid gap-x-6 gap-y-3 sm:grid-cols-2">
              {(service.included || []).map((item, index) => (
                <li key={index} className="flex items-start gap-3 text-gray-800" style={{ '--delay': `${200 + index * 90}ms` }}>
                  <svg
                    className="fx-tick mt-0.5 h-5 w-5 flex-shrink-0 text-[#F41703]"
                    viewBox="0 0 20 20"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path pathLength="1" d="M4 10.5l4 4 8.5-9" />
                  </svg>
                  {item}
                </li>
              ))}
            </ul>
          </section>

          <section className="rounded-xl bg-gray-50 p-5">
            <h4 className="mb-1.5 text-lg font-semibold text-gray-900">{t('services.youReceive')}</h4>
            <p className="leading-relaxed text-gray-700">{service.deliverable}</p>
          </section>
        </div>

        <div className="flex flex-col-reverse gap-3 border-t border-gray-200 bg-white px-6 py-4 sm:flex-row sm:justify-end sm:px-8">
          <button type="button" onClick={onClose} className={`rounded-lg px-6 py-3 font-semibold ${outlineButton} ${ring}`}>
            {t('services.close')}
          </button>
          <button
            type="button"
            onClick={() => {
              onToggle(service.id)
              onClose()
            }}
            className={`inline-flex items-center justify-center gap-2 rounded-lg px-8 py-3 font-semibold ${ring} ${
              selected ? 'bg-green-600 text-white transition-colors hover:bg-green-700' : redButton
            }`}
          >
            {selected && <CheckIcon className="h-5 w-5" />}
            {selected ? t('services.serviceSelected') : t('services.selectThisService')}
          </button>
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Request modal                                                      */
/* ------------------------------------------------------------------ */
const RequestModal = ({ services, user, loading, submitted, error, onRemove, onSubmit, onClose, onDone, t }) => (
  <div
    className="svc-fade fixed inset-0 z-[60] flex items-end justify-center bg-gray-950/60 backdrop-blur-sm sm:items-center sm:p-4"
    onClick={submitted ? undefined : onClose}
  >
    <div
      role="dialog"
      aria-modal="true"
      aria-label={t('services.submitRequest')}
      onClick={(e) => e.stopPropagation()}
      className="svc-pop flex max-h-[94vh] w-full max-w-3xl flex-col overflow-hidden rounded-t-2xl bg-white shadow-2xl sm:rounded-2xl"
    >
      {submitted ? (
        <div className="px-8 py-16 text-center">
          <div className="is-in fx-play fx-act mb-6 flex justify-center">
            <IconQuality />
          </div>
          <h3 className="mb-3 text-3xl font-bold text-gray-900">{t('services.requestSubmitted')}</h3>
          <p className="mx-auto mb-8 max-w-md leading-relaxed text-gray-600">{t('services.requestSubmittedText')}</p>
          <button type="button" onClick={onDone} className={`rounded-lg px-10 py-3 font-semibold ${redButton} ${ring}`}>
            {t('services.done')}
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-start justify-between gap-4 border-b border-gray-200 px-6 py-6 sm:px-8">
            <div>
              <h3 className="text-2xl font-bold text-gray-900 sm:text-3xl">{t('services.submitRequest')}</h3>
              <p className="mt-1 text-gray-600">{t('services.subtitle')}</p>
            </div>
            <button type="button" onClick={onClose} aria-label={t('services.close')} className={`${closeButton} ${ring}`}>
              <CloseIcon className="h-5 w-5" />
            </button>
          </div>

          <form onSubmit={onSubmit} className="flex min-h-0 flex-1 flex-col">
            <div className="flex-1 space-y-8 overflow-y-auto px-6 py-7 sm:px-8">
              <section>
                <h4 className="mb-3 text-lg font-semibold text-gray-900">
                  {t('services.yourSelectedServices')} <span className="text-[#F41703]">({services.length})</span>
                </h4>
                <div className="flex flex-wrap gap-2">
                  {services.map((s) => (
                    <span
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-lg bg-gray-100 py-1 pl-3 pr-1 text-sm font-medium text-gray-800"
                    >
                      {s.title}
                      <button
                        type="button"
                        onClick={() => onRemove(s.id)}
                        aria-label={t('services.removeService', { name: s.title })}
                        className={`flex h-7 w-7 items-center justify-center rounded-md text-gray-500 transition-colors hover:bg-[#F41703] hover:text-white ${ring}`}
                      >
                        <CloseIcon className="h-3.5 w-3.5" />
                      </button>
                    </span>
                  ))}
                </div>
              </section>

              <section>
                <h4 className="mb-4 text-lg font-semibold text-gray-900">{t('services.form.requirements')}</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field
                    label={t('services.form.category')}
                    required
                    name="productCategory"
                    placeholder={t('services.form.categoryHint')}
                    className="sm:col-span-2"
                  />
                  <Field
                    label={t('services.form.specs')}
                    as="textarea"
                    rows={3}
                    name="productSpecifications"
                    placeholder={t('services.form.specsHint')}
                    className="sm:col-span-2"
                  />
                  <Field label={t('services.form.quantity')} required name="quantity" placeholder={t('services.form.quantityHint')} />
                  <Field label={t('services.form.price')} name="targetPrice" placeholder={t('services.form.priceHint')} />
                  <Field
                    label={t('services.form.country')}
                    required
                    name="destinationCountry"
                    placeholder={t('services.form.countryHint')}
                  />
                  <Field label={t('services.form.date')} type="date" name="requiredDeliveryDate" />
                </div>
              </section>

              <section>
                <h4 className="mb-4 text-lg font-semibold text-gray-900">{t('services.form.contact')}</h4>
                <div className="grid gap-4 sm:grid-cols-2">
                  <Field label={t('services.form.company')} name="companyName" placeholder={t('services.form.companyHint')} />
                  <Field
                    label={t('services.form.name')}
                    required
                    name="name"
                    defaultValue={user?.name || ''}
                    placeholder={t('services.form.nameHint')}
                  />
                  <Field
                    label={t('services.form.email')}
                    required
                    type="email"
                    name="email"
                    defaultValue={user?.email || ''}
                    placeholder="your@email.com"
                  />
                  <Field
                    label={t('services.form.phone')}
                    required
                    name="phone"
                    defaultValue={user?.phone || ''}
                    placeholder="+91 98765 43210"
                  />
                </div>
              </section>

              {error && (
                <div role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm font-medium text-red-700">
                  {error}
                </div>
              )}
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-gray-200 bg-white px-6 py-4 sm:flex-row sm:px-8">
              <button type="button" onClick={onClose} className={`rounded-lg px-6 py-3 font-semibold sm:flex-1 ${outlineButton} ${ring}`}>
                {t('services.cancel')}
              </button>
              <button
                type="submit"
                disabled={loading}
                className={`inline-flex items-center justify-center gap-2 rounded-lg px-6 py-3 font-semibold disabled:cursor-not-allowed disabled:opacity-60 sm:flex-[2] ${redButton} ${ring}`}
              >
                {loading ? t('services.sending') : t('services.submitRequest')}
                {!loading && <ArrowIcon />}
              </button>
            </div>
          </form>
        </>
      )}
    </div>
  </div>
)

/* ------------------------------------------------------------------ */
/* Page                                                               */
/* ------------------------------------------------------------------ */
const Services = () => {
  const { user, setUser } = useAuth()
  const { openSignup } = React.useContext(AppContext)
  const { t, i18n } = useTranslation()

  const [servicePhases, setServicePhases] = useState([])
  const [allServices, setAllServices] = useState([])
  const [allServiceIds, setAllServiceIds] = useState([])
  const [servicesLoading, setServicesLoading] = useState(true)
  const [reload, setReload] = useState(0) // bumped by "Try again"
  const [selectedServices, setSelectedServices] = useState([])
  const [activeService, setActiveService] = useState(null) // detail modal
  const [showRequest, setShowRequest] = useState(false) // request form modal
  const [loading, setLoading] = useState(false)
  const [submitted, setSubmitted] = useState(false)
  const [submitError, setSubmitError] = useState('')
  const [approvalNotice, setApprovalNotice] = useState(null) // 'pending' | 'rejected' | null

  // Fetch services from API
  useEffect(() => {
    const fetchServices = async () => {
      try {
        setServicesLoading(true)
        const result = await getAllServices({ language: i18n.language })
        if (result.success && result.phases) {
          setServicePhases(result.phases)
          const allSvcs = result.phases.flatMap((phase) =>
            phase.services.map((s) => ({ ...s, phaseId: phase.id, phaseName: phase.name, phaseNumber: phase.number }))
          )
          setAllServices(allSvcs)
          setAllServiceIds(allSvcs.map((s) => s.id))
        }
      } catch (error) {
        console.error('Error fetching services:', error)
      } finally {
        setServicesLoading(false)
      }
    }

    fetchServices()
  }, [i18n.language, reload])

  const allSelected = allServices.length > 0 && selectedServices.length === allServices.length
  const isSelected = (id) => selectedServices.includes(id)

  const toggleService = (id) =>
    setSelectedServices((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]))

  const toggleSelectAll = () => setSelectedServices(allSelected ? [] : allServiceIds)

  const togglePhase = (phase) => {
    const ids = phase.services.map((s) => s.id)
    const all = ids.every((id) => selectedServices.includes(id))
    setSelectedServices((prev) =>
      all ? prev.filter((id) => !ids.includes(id)) : Array.from(new Set([...prev, ...ids]))
    )
  }

  const phaseCount = (phase) => phase.services.filter((s) => selectedServices.includes(s.id)).length

  const openRequest = async () => {
    if (!user) {
      openSignup()
      return
    }

    // Refresh the profile so a recent admin approval is picked up immediately
    let approvalStatus = user.approvalStatus || 'approved'
    try {
      const me = await getMe()
      if (me.success && me.user) {
        setUser(me.user)
        approvalStatus = me.user.approvalStatus || 'approved'
      }
    } catch (error) {
      console.error('Error checking account status:', error)
    }

    if (approvalStatus === 'approved') {
      setSubmitError('')
      setShowRequest(true)
    } else {
      setApprovalNotice(approvalStatus)
    }
  }

  const closeRequest = () => {
    setShowRequest(false)
    setSubmitError('')
  }

  const finishRequest = () => {
    setShowRequest(false)
    setSubmitted(false)
    setSelectedServices([])
  }

  const handleSubmitRequest = async (formData) => {
    setLoading(true)
    setSubmitError('')
    try {
      const token = localStorage.getItem('auth_token')
      const response = await fetch(`${API_URL}/api/sourcing-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(token ? { Authorization: `Bearer ${token}` } : {})
        },
        credentials: 'include',
        body: JSON.stringify({
          ...formData,
          selectedServices,
          source: 'Website - Services Page'
        })
      })

      const data = await response.json()

      if (data.success) {
        setSubmitted(true)
      } else {
        setSubmitError(data.message ? `${t('services.submitFailed')} (${data.message})` : t('services.submitFailed'))
      }
    } catch (error) {
      console.error('Failed to submit request:', error)
      setSubmitError(t('services.submitFailed'))
    } finally {
      setLoading(false)
    }
  }

  // Close the form if the visitor removes every service from it
  useEffect(() => {
    if (showRequest && !submitted && selectedServices.length === 0) setShowRequest(false)
  }, [showRequest, submitted, selectedServices.length])

  // Lock page scroll while a modal is open
  const modalOpen = Boolean(activeService) || showRequest
  useEffect(() => {
    if (!modalOpen) return
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.body.style.overflow = prev
    }
  }, [modalOpen])

  // Escape closes the top-most modal
  useEffect(() => {
    if (!modalOpen) return
    const onKey = (e) => {
      if (e.key !== 'Escape') return
      if (activeService) setActiveService(null)
      else if (!submitted && !loading) closeRequest()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [modalOpen, activeService, submitted, loading])

  const phaseName = (phase) => t(`services.phases.${phase.id}.name`, { defaultValue: phase.name })
  const pickedServices = allServices.filter((s) => selectedServices.includes(s.id))

  return (
    <div className="min-h-screen bg-white text-gray-900">
      <style>{`
        @keyframes svc-fade { from { opacity: 0 } to { opacity: 1 } }
        @keyframes svc-pop { from { opacity: 0; transform: translateY(18px) scale(.97) } to { opacity: 1; transform: none } }
        @keyframes svc-rise { from { opacity: 0; transform: translateY(28px) } to { opacity: 1; transform: none } }
        @keyframes svc-travel { from { left: 0; opacity: 0 } 8%, 92% { opacity: 1 } to { left: 100%; opacity: 0 } }
        .svc-fade { animation: svc-fade .2s ease both }
        .svc-pop { animation: svc-pop .28s cubic-bezier(.2,.8,.2,1) both }
        .svc-rise { animation: svc-rise .35s cubic-bezier(.2,.8,.2,1) both }
        .svc-travel { animation: svc-travel 5s linear infinite }
        @media (prefers-reduced-motion: reduce) {
          .svc-fade, .svc-pop, .svc-rise { animation: none }
          .svc-travel { display: none }
        }
      `}</style>

      {/* ============================ HERO ============================ */}
      <section className="relative w-full h-[340px] sm:h-[420px] overflow-hidden">
        <img
          src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?w=1600&h=800&fit=crop"
          alt=""
          className="fx-hero-image absolute inset-0 w-full h-full object-cover"
        />
        <div className="absolute inset-0 bg-gradient-to-br from-gray-950 via-gray-950/50 to-[#F41703]/60" />

        <div className="fx-hero-text relative mx-auto max-w-7xl px-4 h-full flex flex-col justify-center sm:px-6 lg:px-8 sm:pb-12">
          <h1 className="max-w-3xl text-4xl font-bold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">
            {t('services.title')}
          </h1>
          <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/90 sm:text-xl">{t('services.subtitle')}</p>
        </div>
      </section>

      {servicesLoading ? (
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8" role="status">
          <span className="sr-only">{t('services.loading')}</span>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3" aria-hidden="true">
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="animate-pulse rounded-2xl border border-gray-200 p-7 motion-reduce:animate-none">
                <div className="h-14 w-14 rounded-xl bg-gray-100" />
                <div className="mt-6 h-5 w-2/3 rounded bg-gray-100" />
                <div className="mt-4 h-4 w-full rounded bg-gray-100" />
                <div className="mt-2 h-4 w-4/5 rounded bg-gray-100" />
              </div>
            ))}
          </div>
        </div>
      ) : allServices.length === 0 ? (
        <div className="mx-auto max-w-xl px-4 py-24 text-center">
          <p className="text-lg text-gray-700">{t('services.loadFailed')}</p>
          <button
            type="button"
            onClick={() => setReload((n) => n + 1)}
            className={`mt-6 rounded-lg px-8 py-3 font-semibold ${redButton} ${ring}`}
          >
            {t('services.tryAgain')}
          </button>
        </div>
      ) : (
        <>
          {/* ===================== PHASE OVERVIEW ==================== */}
          <div className="relative z-10 mx-auto mt-6 max-w-7xl px-4 sm:-mt-20 sm:px-6 lg:px-8">
            <LightGrid>
              <ol className="grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4">
                {servicePhases.map((phase, i) => {
                  const count = phaseCount(phase)
                  const total = phase.services.length
                  const Art = PHASE_ART[phase.id] || IconProduct
                  return (
                    <Reveal as="li" key={phase.id} delay={i * 90}>
                      <a href={`#phase-${phase.id}`} className={`fx-card fx-act block ${ring}`}>
                        <div className="fx-body flex flex-col p-4 sm:p-6">
                          <Art />
                          <h2 className="mt-4 font-semibold text-gray-900 sm:text-lg">{phaseName(phase)}</h2>
                          <p className="mb-4 mt-1 text-sm text-gray-600">
                            {t('services.serviceCount', { count: total })}
                            {count > 0 && (
                              <span className="font-semibold text-[#F41703]"> · {t('services.selectedCount', { number: count })}</span>
                            )}
                          </p>
                          <div className="mt-auto h-1 overflow-hidden rounded-full bg-gray-100">
                            <div
                              className="h-full rounded-full bg-[#F41703] transition-all duration-500"
                              style={{ width: `${(count / total) * 100}%` }}
                            />
                          </div>
                        </div>
                      </a>
                    </Reveal>
                  )
                })}
              </ol>
            </LightGrid>
          </div>

          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 md:py-20 lg:px-8">
            {/* ===================== COMPLETE SOURCING ===================== */}
            <Reveal>
              <section id="complete" className="scroll-mt-24 rounded-2xl bg-gray-950 p-6 text-white sm:p-10 lg:p-12">
                <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
                  <div>
                    <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">{t('services.complete.title')}</h2>
                    <p className="mt-3 max-w-2xl text-lg leading-relaxed text-white/80">{t('services.complete.text')}</p>
                  </div>
                  <button
                    type="button"
                    onClick={toggleSelectAll}
                    className={`inline-flex flex-shrink-0 items-center justify-center gap-2 rounded-lg px-8 py-4 text-lg font-semibold focus:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-gray-950 ${
                      allSelected ? 'bg-green-600 text-white transition-colors hover:bg-green-700' : redButton
                    }`}
                  >
                    {allSelected && <CheckIcon className="h-5 w-5" />}
                    {allSelected ? t('services.complete.selected') : t('services.complete.select')}
                    {!allSelected && <ArrowIcon className="h-5 w-5" />}
                  </button>
                </div>

                {/* the journey: a light travels from the supplier to the delivery */}
                <div className="relative mt-10 lg:mt-12">
                  <div className="absolute left-[7.14%] right-[7.14%] top-[9px] hidden h-0.5 bg-white/20 sm:block" aria-hidden="true">
                    <div
                      className="h-full bg-[#F41703] transition-[width] duration-1000 ease-out"
                      style={{ width: allSelected ? '100%' : '0%' }}
                    />
                    {!allSelected && (
                      <span className="svc-travel absolute -top-[2px] h-1.5 w-10 -translate-x-1/2 rounded-full bg-[#F41703]" />
                    )}
                  </div>
                  <ol className="relative grid grid-cols-2 gap-x-4 gap-y-4 sm:grid-cols-7 sm:gap-0">
                    {PIPELINE.map((step, i) => (
                      <li key={step} className="flex items-center gap-3 font-medium sm:flex-col sm:text-center">
                        <span
                          className={`flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 transition-colors duration-500 ${
                            allSelected ? 'border-[#F41703] bg-[#F41703]' : 'border-white/60 bg-gray-950'
                          }`}
                          style={{ transitionDelay: `${i * 120}ms` }}
                          aria-hidden="true"
                        >
                          {allSelected && <CheckIcon className="h-3 w-3" sw={4} />}
                        </span>
                        {t(`services.pipeline.${step}`)}
                      </li>
                    ))}
                  </ol>
                </div>
              </section>
            </Reveal>

            {/* ===================== INDIVIDUAL SERVICES ==================== */}
            <div id="services" className="scroll-mt-24 pt-20">
              <Reveal className="mb-14 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
                <div>
                  <h2 className="text-3xl font-bold tracking-tight text-gray-900 md:text-4xl">{t('services.buildOwn')}</h2>
                  <p className="mt-3 text-lg text-gray-600">
                    {t('services.available', { count: allServices.length })}
                    {selectedServices.length > 0 && (
                      <span className="font-semibold text-[#F41703]">
                        {' '}· {t('services.selectedCount', { number: selectedServices.length })}
                      </span>
                    )}
                  </p>
                </div>
                <button type="button" onClick={toggleSelectAll} className={`rounded-lg px-6 py-3 font-semibold ${outlineButton} ${ring}`}>
                  {allSelected ? t('services.deselectAll') : t('services.selectAll')}
                </button>
              </Reveal>

              <LightGrid className="space-y-16 lg:space-y-20">
                {servicePhases.map((phase) => {
                  const count = phase.services.length
                  const phaseAll = phaseCount(phase) === count
                  return (
                    <section
                      key={phase.id}
                      id={`phase-${phase.id}`}
                      className="grid scroll-mt-24 gap-8 border-t border-gray-200 pt-10 lg:grid-cols-[260px_minmax(0,1fr)] lg:gap-12"
                    >
                      {/* stays in view beside its services while you scroll */}
                      <div className="lg:sticky lg:top-28 lg:self-start">
                        <Reveal>
                          <p className="text-lg font-bold text-[#F41703]">{phase.number}</p>
                          <h3 className="mt-1 text-2xl font-bold tracking-tight text-gray-900 sm:text-3xl">{phaseName(phase)}</h3>
                          <p className="mt-2 text-gray-600">
                            {t(`services.phases.${phase.id}.tagline`, { defaultValue: phase.tagline })}
                          </p>
                          <button
                            type="button"
                            onClick={() => togglePhase(phase)}
                            aria-pressed={phaseAll}
                            className={`mt-5 inline-flex min-h-11 items-center gap-2 rounded-lg px-5 font-semibold ${outlineButton} ${ring}`}
                          >
                            {phaseAll ? <CheckIcon className="h-4 w-4 text-[#F41703]" /> : <PlusIcon />}
                            {phaseAll ? t('services.phaseAdded') : t('services.addPhase')}
                          </button>
                        </Reveal>
                      </div>

                      <div className="grid gap-5 sm:grid-cols-2 lg:gap-6">
                        {phase.services.map((service, i) => (
                          <ServiceCard
                            key={service.id}
                            service={{ ...service, phaseId: phase.id, phaseName: phaseName(phase) }}
                            selected={isSelected(service.id)}
                            onToggle={toggleService}
                            onOpen={setActiveService}
                            delay={(i % 2) * 110}
                            className={count % 2 === 1 && i === count - 1 ? 'sm:col-span-2' : ''}
                            t={t}
                          />
                        ))}
                      </div>
                    </section>
                  )
                })}
              </LightGrid>
            </div>

            {/* Spacer for floating bar */}
            <div className="h-20" />
          </div>
        </>
      )}

      {/* ===================== FLOATING SELECTION BAR ==================== */}
      {selectedServices.length > 0 && allServices.length > 0 && (
        <div className="pointer-events-none fixed inset-x-0 bottom-0 z-40 px-4 pb-4 sm:pb-6">
          <div className="svc-rise pointer-events-auto mx-auto flex max-w-4xl flex-col gap-3 rounded-2xl bg-gray-950 p-4 text-white shadow-2xl shadow-gray-900/40 ring-1 ring-white/10 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div className="min-w-0 sm:w-64">
              <p className="font-semibold" aria-live="polite">
                {t('services.barCount', { number: selectedServices.length, total: allServices.length })}
              </p>
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-white/15">
                <div
                  className="h-full rounded-full bg-[#F41703] transition-all duration-500"
                  style={{ width: `${(selectedServices.length / allServices.length) * 100}%` }}
                />
              </div>
            </div>

            {/* on phones: leave room for the round chat button */}
            <div className="flex items-center gap-3 pr-14 sm:pr-0">
              <button
                type="button"
                onClick={() => setSelectedServices([])}
                className="min-h-11 rounded-lg px-3 font-semibold text-white/80 transition-colors hover:text-white focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
              >
                {t('services.clear')}
              </button>
              <button
                type="button"
                onClick={openRequest}
                className={`inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-3 font-semibold leading-tight focus:outline-none focus-visible:ring-2 focus-visible:ring-white sm:flex-none sm:px-6 ${redButton}`}
              >
                {t('services.requestProposal')} <ArrowIcon />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ========================= MODALS ========================= */}
      {activeService && (
        <DetailModal
          service={activeService}
          selected={isSelected(activeService.id)}
          onToggle={toggleService}
          onClose={() => setActiveService(null)}
          t={t}
        />
      )}

      {showRequest && (
        <RequestModal
          services={pickedServices}
          user={user}
          loading={loading}
          submitted={submitted}
          error={submitError}
          onRemove={toggleService}
          onClose={closeRequest}
          onDone={finishRequest}
          onSubmit={(e) => {
            e.preventDefault()
            handleSubmitRequest(Object.fromEntries(new FormData(e.target)))
          }}
          t={t}
        />
      )}

      {/* Approval notice modal */}
      {approvalNotice && (
        <div className="svc-fade fixed inset-0 z-[60] flex items-center justify-center bg-gray-950/60 p-4 backdrop-blur-sm">
          <div role="alertdialog" aria-modal="true" className="svc-pop w-full max-w-md rounded-2xl bg-white p-8 text-center shadow-2xl">
            <div
              className={`mx-auto mb-5 flex h-16 w-16 items-center justify-center rounded-full ${
                approvalNotice === 'rejected' ? 'bg-red-100 text-red-600' : 'bg-amber-100 text-amber-600'
              }`}
            >
              {approvalNotice === 'rejected' ? (
                <CloseIcon className="h-8 w-8" />
              ) : (
                <Svg className="h-8 w-8">
                  <path d="M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z" />
                </Svg>
              )}
            </div>
            <h3 className="text-xl font-bold text-gray-900">
              {approvalNotice === 'rejected' ? t('services.approval.rejectedTitle') : t('services.approval.pendingTitle')}
            </h3>
            <p className="mt-2 leading-relaxed text-gray-600">
              {approvalNotice === 'rejected' ? t('services.approval.rejectedText') : t('services.approval.pendingText')}
            </p>
            <button
              type="button"
              onClick={() => setApprovalNotice(null)}
              className={`mt-6 w-full rounded-lg px-6 py-3 font-semibold ${redButton} ${ring}`}
            >
              {t('services.approval.ok')}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default Services
