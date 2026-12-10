import React, { useContext, useEffect, useState } from 'react'
import { useAuth } from '../context/AuthProvider'
import { AppContext } from '../context/AppContext'
import { getMe } from '../services/authApi'
import { submitSampleRequest } from '../services/sampleRequestApi'
import { CountryCodeSelect, COUNTRIES, COUNTRY_BY_ISO } from './QuoteModal'

const DEFAULT_ISO = 'in'

const PURPOSES = [
  { value: 'quality_evaluation', label: 'Quality evaluation' },
  { value: 'client_approval', label: 'Client / buyer approval' },
  { value: 'testing_certification', label: 'Lab testing / certification' },
  { value: 'market_research', label: 'Market research' },
  { value: 'other', label: 'Other' }
]

const TIMELINES = [
  { value: 'immediate', label: 'Immediately after sample approval' },
  { value: '1_3_months', label: 'Within 1–3 months' },
  { value: '3_6_months', label: 'Within 3–6 months' },
  { value: 'exploring', label: 'Just exploring for now' }
]

const STEPS = ['Sample details', 'Contact & delivery']

// Split a stored "+919876543210" into the country and the local number
const splitPhone = (phone = '') => {
  const p = String(phone).replace(/[\s-]/g, '')
  if (!p.startsWith('+')) return { iso: DEFAULT_ISO, number: p }
  const digits = p.slice(1)
  const match = [...COUNTRIES]
    .sort((a, b) => b.dial.length - a.dial.length)
    .find((c) => digits.startsWith(c.dial))
  if (!match) return { iso: DEFAULT_ISO, number: digits }
  const iso = match.dial === '91' ? 'in' : match.dial === '1' ? 'us' : match.iso
  return { iso, number: digits.slice(match.dial.length) }
}

const inputCls =
  'w-full px-4 py-2.5 border border-gray-200 rounded-xl focus:ring-2 focus:ring-[#F41703] focus:border-transparent outline-none transition-all bg-gray-50 focus:bg-white text-sm'

const Field = ({ label, required, hint, children, className = '' }) => (
  <div className={className}>
    <label className="block text-sm font-semibold text-gray-700 mb-1.5">
      {label} {required && <span className="text-[#F41703]">*</span>}
    </label>
    {children}
    {hint && <p className="mt-1 text-xs text-gray-500">{hint}</p>}
  </div>
)

const StatusPanel = ({ tone, icon, title, children }) => {
  const tones = {
    green: 'bg-green-100 text-green-600',
    amber: 'bg-amber-100 text-amber-600',
    red: 'bg-red-100 text-red-600',
    blue: 'bg-blue-100 text-blue-600'
  }
  return (
    <div className="text-center py-8 px-2">
      <div className={`w-16 h-16 rounded-full flex items-center justify-center mx-auto mb-4 ${tones[tone]}`}>
        <svg className="w-8 h-8" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={icon} />
        </svg>
      </div>
      <h3 className="text-xl font-semibold text-gray-800 mb-2">{title}</h3>
      {children}
    </div>
  )
}

const ICONS = {
  check: 'M5 13l4 4L19 7',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  cross: 'M6 18L18 6M6 6l12 12',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z'
}

const emptyForm = (user) => ({
  sampleQuantity: '1',
  specifications: '',
  purpose: 'quality_evaluation',
  expectedOrderQuantity: '',
  orderTimeline: '1_3_months',
  message: '',
  firstName: user?.firstName || '',
  lastName: user?.lastName || '',
  email: user?.email || '',
  phone: splitPhone(user?.phone).number,
  companyName: '',
  designation: '',
  gstNumber: '',
  line1: '',
  line2: '',
  city: '',
  state: '',
  postalCode: '',
  country: 'India',
  chargesAccepted: false
})

const SampleRequestModal = ({ isOpen, onClose, product }) => {
  const { user, setUser } = useAuth()
  const { openSignup } = useContext(AppContext)
  const [approvalStatus, setApprovalStatus] = useState(null)
  const [step, setStep] = useState(0)
  const [countryIso, setCountryIso] = useState(DEFAULT_ISO)
  const [form, setForm] = useState(() => emptyForm(user))
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [result, setResult] = useState(null)

  // Flag icons for the phone country picker
  useEffect(() => {
    if (!isOpen) return
    const link = document.createElement('link')
    link.rel = 'stylesheet'
    link.href = 'https://cdn.jsdelivr.net/gh/lipis/flag-icons@6.6.6/css/flag-icons.min.css'
    document.head.appendChild(link)
    return () => document.head.removeChild(link)
  }, [isOpen])

  // Reset the form and refresh the account's approval status on every open
  useEffect(() => {
    if (!isOpen) return
    setStep(0)
    setError('')
    setResult(null)
    setForm(emptyForm(user))
    setCountryIso(splitPhone(user?.phone).iso)

    if (!user) {
      setApprovalStatus('guest')
      return
    }
    let cancelled = false
    setApprovalStatus(null)
    getMe()
      .then((me) => {
        if (cancelled) return
        if (me.success && me.user) {
          setUser?.(me.user)
          setApprovalStatus(me.user.approvalStatus || 'approved')
        } else {
          setApprovalStatus(user.approvalStatus || 'approved')
        }
      })
      .catch(() => !cancelled && setApprovalStatus(user.approvalStatus || 'approved'))
    return () => {
      cancelled = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen])

  // Close on Escape
  useEffect(() => {
    if (!isOpen) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [isOpen, onClose])

  if (!isOpen || !product) return null

  const set = (field) => (e) => {
    const value = e.target.type === 'checkbox' ? e.target.checked : e.target.value
    setForm((f) => ({ ...f, [field]: value }))
  }

  const validateStep1 = () => {
    const qty = parseInt(form.sampleQuantity, 10)
    if (!qty || qty < 1 || qty > 1000) return 'Sample quantity must be between 1 and 1000.'
    return ''
  }

  const next = (e) => {
    e.preventDefault()
    const msg = validateStep1()
    setError(msg)
    if (!msg) setStep(1)
  }

  const submit = async (e) => {
    e.preventDefault()
    if (!form.chargesAccepted) {
      setError('Please accept that sample and courier charges may apply.')
      return
    }
    setError('')
    setLoading(true)
    const country = COUNTRY_BY_ISO[countryIso] || COUNTRY_BY_ISO[DEFAULT_ISO]
    const res = await submitSampleRequest({
      productId: product._id,
      sampleQuantity: parseInt(form.sampleQuantity, 10),
      specifications: form.specifications,
      purpose: form.purpose,
      expectedOrderQuantity: form.expectedOrderQuantity,
      orderTimeline: form.orderTimeline,
      message: form.message,
      firstName: form.firstName,
      lastName: form.lastName,
      email: form.email,
      phone: `${country.code}${form.phone.replace(/\s+/g, '')}`,
      companyName: form.companyName,
      designation: form.designation,
      gstNumber: form.gstNumber,
      chargesAccepted: form.chargesAccepted,
      shippingAddress: {
        line1: form.line1,
        line2: form.line2,
        city: form.city,
        state: form.state,
        postalCode: form.postalCode,
        country: form.country
      }
    })
    setLoading(false)
    if (res.success) {
      setResult({ requestNumber: res.request?.requestNumber })
    } else if (res.requestNumber) {
      setResult({ requestNumber: res.requestNumber, duplicate: true, message: res.message })
    } else {
      setError(res.message || 'Could not submit your request. Please try again.')
    }
  }

  const image = product.images?.[0]

  let body
  if (result) {
    body = (
      <StatusPanel
        tone={result.duplicate ? 'blue' : 'green'}
        icon={result.duplicate ? ICONS.info : ICONS.check}
        title={result.duplicate ? 'Request already in progress' : 'Sample request submitted'}
      >
        {result.requestNumber && (
          <p className="inline-flex items-center gap-2 rounded-lg bg-gray-100 px-3 py-1.5 text-sm font-semibold text-gray-800 mb-3">
            Reference: <span className="font-mono">{result.requestNumber}</span>
          </p>
        )}
        <p className="text-gray-600 text-sm max-w-sm mx-auto">
          {result.duplicate
            ? result.message
            : 'Our sourcing team will confirm availability and any charges, and contact you within 1–2 business days. A confirmation has been sent to your email.'}
        </p>
        <button
          onClick={onClose}
          className="mt-6 w-full bg-gray-900 text-white py-3 rounded-xl font-semibold hover:bg-gray-800 transition-colors"
        >
          Done
        </button>
      </StatusPanel>
    )
  } else if (approvalStatus === 'guest') {
    body = (
      <StatusPanel tone="blue" icon={ICONS.user} title="Sign in required">
        <p className="text-gray-600 mb-6">Please sign in or create an account to request a sample.</p>
        <button
          onClick={() => {
            onClose()
            openSignup()
          }}
          className="w-full bg-gradient-to-r from-[#F41703] to-[#F97316] text-white py-3.5 rounded-xl font-semibold shadow-lg"
        >
          Sign In / Sign Up
        </button>
      </StatusPanel>
    )
  } else if (approvalStatus === 'pending' || approvalStatus === 'rejected') {
    const rejected = approvalStatus === 'rejected'
    body = (
      <StatusPanel tone={rejected ? 'red' : 'amber'} icon={rejected ? ICONS.cross : ICONS.clock} title={rejected ? 'Account Not Approved' : 'Account Under Review'}>
        <p className="text-gray-600">
          {rejected
            ? 'Your account has been rejected. Please contact our support team if you believe this is a mistake.'
            : 'Your account is pending admin approval. You will be able to request samples once your account is approved.'}
        </p>
      </StatusPanel>
    )
  } else if (approvalStatus === null) {
    body = (
      <div className="py-16 flex justify-center">
        <div className="h-8 w-8 rounded-full border-2 border-gray-200 border-t-[#F41703] animate-spin" />
      </div>
    )
  } else if (step === 0) {
    body = (
      <form onSubmit={next} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Sample quantity" required hint="Units you need for evaluation">
            <input type="number" min="1" max="1000" required value={form.sampleQuantity} onChange={set('sampleQuantity')} className={inputCls} />
          </Field>
          <Field label="Purpose of sample" required>
            <select value={form.purpose} onChange={set('purpose')} className={inputCls}>
              {PURPOSES.map((p) => (
                <option key={p.value} value={p.value}>{p.label}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Model / variant / specifications" hint="Size, colour, grade, voltage or any variant you want sampled">
          <textarea rows={2} value={form.specifications} onChange={set('specifications')} maxLength={1000} className={`${inputCls} resize-none`} placeholder="e.g. 600×600 mm, matte finish, grey" />
        </Field>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Expected bulk order quantity">
            <input type="text" value={form.expectedOrderQuantity} onChange={set('expectedOrderQuantity')} maxLength={100} className={inputCls} placeholder="e.g. 5,000 pcs / 1 × 40ft container" />
          </Field>
          <Field label="Planned order timeline">
            <select value={form.orderTimeline} onChange={set('orderTimeline')} className={inputCls}>
              {TIMELINES.map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </Field>
        </div>

        <Field label="Additional notes">
          <textarea rows={2} value={form.message} onChange={set('message')} maxLength={2000} className={`${inputCls} resize-none`} placeholder="Anything else our team should know" />
        </Field>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <button type="submit" className="w-full bg-gradient-to-r from-[#F41703] to-[#F97316] text-white py-3.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all">
          Continue
        </button>
      </form>
    )
  } else {
    body = (
      <form onSubmit={submit} className="space-y-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">Contact details</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="First name" required>
            <input required value={form.firstName} onChange={set('firstName')} maxLength={50} className={inputCls} />
          </Field>
          <Field label="Last name" required>
            <input required value={form.lastName} onChange={set('lastName')} maxLength={50} className={inputCls} />
          </Field>
          <Field label="Email" required>
            <input type="email" required value={form.email} onChange={set('email')} className={inputCls} />
          </Field>
          <Field label="Phone" required>
            <div className="flex gap-2 items-stretch">
              <CountryCodeSelect value={countryIso} onChange={setCountryIso} />
              <input type="tel" required value={form.phone} onChange={set('phone')} maxLength={20} className={`${inputCls} flex-1 min-w-0`} placeholder="98765 43210" />
            </div>
          </Field>
          <Field label="Company name">
            <input value={form.companyName} onChange={set('companyName')} maxLength={150} className={inputCls} />
          </Field>
          <Field label="Designation">
            <input value={form.designation} onChange={set('designation')} maxLength={80} className={inputCls} placeholder="e.g. Purchase Manager" />
          </Field>
          <Field label="GSTIN" hint="Optional, for a GST invoice on chargeable samples" className="sm:col-span-2">
            <input value={form.gstNumber} onChange={set('gstNumber')} maxLength={20} className={`${inputCls} uppercase`} placeholder="22AAAAA0000A1Z5" />
          </Field>
        </div>

        <p className="pt-2 text-xs font-semibold uppercase tracking-wider text-gray-400">Delivery address</p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="Address line 1" required className="sm:col-span-2">
            <input required value={form.line1} onChange={set('line1')} maxLength={200} className={inputCls} placeholder="Building, street" />
          </Field>
          <Field label="Address line 2" className="sm:col-span-2">
            <input value={form.line2} onChange={set('line2')} maxLength={200} className={inputCls} placeholder="Area, landmark (optional)" />
          </Field>
          <Field label="City" required>
            <input required value={form.city} onChange={set('city')} maxLength={80} className={inputCls} />
          </Field>
          <Field label="State / province">
            <input value={form.state} onChange={set('state')} maxLength={80} className={inputCls} />
          </Field>
          <Field label="PIN / postal code" required>
            <input required value={form.postalCode} onChange={set('postalCode')} maxLength={20} className={inputCls} />
          </Field>
          <Field label="Country" required>
            <input required value={form.country} onChange={set('country')} maxLength={80} className={inputCls} />
          </Field>
        </div>

        <label className="flex items-start gap-3 rounded-xl border border-gray-200 bg-gray-50 p-3 text-sm text-gray-600 cursor-pointer">
          <input type="checkbox" checked={form.chargesAccepted} onChange={set('chargesAccepted')} className="mt-0.5 h-4 w-4 accent-[#F41703]" />
          <span>
            I understand that sample and courier charges may apply. Our team will confirm any cost before dispatch, and it may be adjusted against my bulk order.
          </span>
        </label>

        {error && <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">{error}</p>}

        <div className="flex gap-3">
          <button type="button" onClick={() => { setError(''); setStep(0) }} className="px-5 py-3.5 rounded-xl border border-gray-200 font-semibold text-gray-700 hover:bg-gray-50">
            Back
          </button>
          <button
            type="submit"
            disabled={loading}
            className="flex-1 bg-gradient-to-r from-[#F41703] to-[#F97316] text-white py-3.5 rounded-xl font-semibold shadow-lg hover:shadow-xl transition-all disabled:opacity-60"
          >
            {loading ? 'Submitting…' : 'Submit Sample Request'}
          </button>
        </div>
      </form>
    )
  }

  const showSteps = !result && approvalStatus && !['guest', 'pending', 'rejected'].includes(approvalStatus)

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4" role="dialog" aria-modal="true" aria-labelledby="sample-modal-title">
      <div className="absolute inset-0 bg-black/60 backdrop-blur-md" onClick={onClose} />

      <div className="relative bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-gradient-to-r from-gray-900 to-gray-800 px-6 sm:px-8 py-5 flex-shrink-0">
          <div className="flex items-start justify-between gap-4">
            <div className="flex items-center gap-4 min-w-0">
              {image && <img src={image} alt="" className="h-14 w-14 rounded-xl object-cover ring-2 ring-white/20 flex-shrink-0" />}
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#F97316]">Request a Sample</p>
                <h2 id="sample-modal-title" className="text-lg sm:text-xl font-bold text-white truncate">{product.productName}</h2>
              </div>
            </div>
            <button onClick={onClose} aria-label="Close" className="w-9 h-9 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center flex-shrink-0">
              <svg className="w-5 h-5 text-white" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={ICONS.cross} />
              </svg>
            </button>
          </div>

          {showSteps && (
            <ol className="mt-5 flex items-center gap-3">
              {STEPS.map((label, i) => (
                <li key={label} className="flex items-center gap-2 flex-1">
                  <span className={`h-6 w-6 rounded-full flex items-center justify-center text-xs font-bold ${i <= step ? 'bg-[#F41703] text-white' : 'bg-white/10 text-white/60'}`}>
                    {i < step ? '✓' : i + 1}
                  </span>
                  <span className={`text-sm ${i === step ? 'text-white font-semibold' : 'text-white/60'}`}>{label}</span>
                  {i < STEPS.length - 1 && <span className="flex-1 h-px bg-white/20" />}
                </li>
              ))}
            </ol>
          )}
        </div>

        {/* Body */}
        <div className="p-6 sm:p-8 overflow-y-auto">{body}</div>
      </div>
    </div>
  )
}

export default SampleRequestModal
