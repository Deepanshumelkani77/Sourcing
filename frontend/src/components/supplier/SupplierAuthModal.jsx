import React, { useContext, useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppContext } from '../../context/AppContext'
import { useSupplierAuth } from '../../context/SupplierAuthProvider'
import {
  apiError,
  sendSupplierOtp,
  supplierForgotPassword,
  supplierLogin,
  supplierSignup,
  verifySupplierOtp
} from '../../services/supplierPortalApi'
import {
  COUNTRIES,
  COUNTRY_BY_ISO,
  CaptchaField,
  CountryCodeSelect,
  EMAIL_REGEX,
  EyeToggle,
  OtpInput,
  useCaptcha,
  useFlagIcons
} from '../auth/authShared'
import { PASSWORD_RULE, SUPPLIER_TYPES, passwordError } from '../../utils/supplierOptions'

const INPUT =
  'w-full rounded-md border border-gray-200 px-3 py-2 text-sm placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:py-2.5'
const EMPTY_SIGNUP = {
  firstName: '',
  lastName: '',
  companyName: '',
  supplierType: 'manufacturer',
  country: 'China',
  email: '',
  phone: '',
  password: ''
}

const BENEFITS = [
  'Reach verified buyers from India, the Middle East and beyond',
  'Receive sourcing requests that match your products',
  'Build trust with a verified supplier profile'
]

const SupplierAuthModal = () => {
  const navigate = useNavigate()
  const { openSignup } = useContext(AppContext)
  const { authModal, closeSupplierAuth, setSupplierAuthMode, signIn } = useSupplierAuth()
  const { open, mode, redirectTo } = authModal

  const [loginData, setLoginData] = useState({ email: '', password: '' })
  const [form, setForm] = useState(EMPTY_SIGNUP)
  const [phoneIso, setPhoneIso] = useState('cn')
  const [acceptTerms, setAcceptTerms] = useState(false)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  const [otpSent, setOtpSent] = useState(false)
  const [otp, setOtp] = useState('')
  const [otpVerified, setOtpVerified] = useState(false)
  const [otpError, setOtpError] = useState('')
  const [otpLoading, setOtpLoading] = useState(false)
  const [cooldown, setCooldown] = useState(0)

  const [forgotOpen, setForgotOpen] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotError, setForgotError] = useState('')
  const [forgotSent, setForgotSent] = useState(false)

  const captcha = useCaptcha()
  useFlagIcons(open)

  useEffect(() => {
    if (!open) return
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    captcha.refresh()
    setError('')
    const onKey = (e) => e.key === 'Escape' && !forgotOpen && closeSupplierAuth()
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = original
      window.removeEventListener('keydown', onKey)
    }
  }, [open, forgotOpen]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (cooldown <= 0) return
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000)
    return () => clearTimeout(t)
  }, [cooldown])

  if (!open) return null

  const selectedPhoneCountry = COUNTRY_BY_ISO[phoneIso] || COUNTRY_BY_ISO.cn

  const switchMode = (m) => {
    setError('')
    setSupplierAuthMode(m)
  }

  const finish = (res, to) => {
    signIn(res.account, res.token)
    closeSupplierAuth()
    navigate(to)
  }

  /* ---------- login ---------- */
  const submitLogin = async (e) => {
    e.preventDefault()
    setError('')
    if (!captcha.matches()) {
      setError('Please enter the correct CAPTCHA code')
      captcha.refresh()
      return
    }
    if (!EMAIL_REGEX.test(loginData.email.trim())) return setError('Please enter a valid email address')
    if (!loginData.password) return setError('Please enter your password')

    setLoading(true)
    try {
      const res = await supplierLogin(loginData.email.trim(), loginData.password)
      setLoginData({ email: '', password: '' })
      finish(res, redirectTo || '/supplier/portal')
    } catch (err) {
      setError(apiError(err, 'Sign in failed. Please try again.'))
      captcha.refresh()
    } finally {
      setLoading(false)
    }
  }

  /* ---------- signup ---------- */
  const change = (e) => {
    const { name } = e.target
    let { value } = e.target
    if (name === 'phone') value = value.replace(/\D/g, '').slice(0, 15)
    setForm((f) => ({ ...f, [name]: value }))
    setError('')
    if (name === 'email') {
      setOtpSent(false)
      setOtp('')
      setOtpVerified(false)
      setOtpError('')
    }
  }

  const sendOtp = async () => {
    setOtpError('')
    if (!EMAIL_REGEX.test(form.email.trim())) return setOtpError('Please enter a valid email address first')
    setOtpLoading(true)
    try {
      await sendSupplierOtp(form.email.trim())
      setOtpSent(true)
      setOtp('')
      setCooldown(45)
    } catch (err) {
      setOtpError(apiError(err, 'Unable to send the code'))
    } finally {
      setOtpLoading(false)
    }
  }

  const verifyOtp = async () => {
    setOtpError('')
    if (otp.length !== 6) return setOtpError('Please enter the 6-digit code')
    setOtpLoading(true)
    try {
      await verifySupplierOtp(form.email.trim(), otp)
      setOtpVerified(true)
    } catch (err) {
      setOtpError(apiError(err, 'Incorrect code'))
    } finally {
      setOtpLoading(false)
    }
  }

  const submitSignup = async (e) => {
    e.preventDefault()
    setError('')
    if (!form.firstName.trim() || !form.lastName.trim()) return setError('Please enter your first and last name')
    if (form.companyName.trim().length < 2) return setError('Please enter your company name')
    if (!EMAIL_REGEX.test(form.email.trim())) return setError('Please enter a valid email address')
    if (!/^[0-9]{6,15}$/.test(form.phone)) return setError('Please enter a valid phone number')
    const pwErr = passwordError(form.password)
    if (pwErr) return setError(pwErr)
    if (!otpVerified) return setError('Please verify your email before creating your account')
    if (!acceptTerms) return setError('Please accept the supplier terms to continue')

    setLoading(true)
    try {
      const res = await supplierSignup({
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        companyName: form.companyName.trim(),
        supplierType: form.supplierType,
        country: form.country,
        email: form.email.trim(),
        phone: `${selectedPhoneCountry.code}${form.phone}`,
        password: form.password,
        acceptTerms: true
      })
      setForm(EMPTY_SIGNUP)
      setOtpSent(false)
      setOtpVerified(false)
      setOtp('')
      setAcceptTerms(false)
      finish(res, '/supplier/portal?welcome=1')
    } catch (err) {
      setError(apiError(err, 'Unable to create your account'))
    } finally {
      setLoading(false)
    }
  }

  /* ---------- forgot password ---------- */
  const submitForgot = async (e) => {
    e.preventDefault()
    setForgotError('')
    if (!EMAIL_REGEX.test(forgotEmail.trim())) return setForgotError('Please enter a valid email address')
    setLoading(true)
    try {
      await supplierForgotPassword(forgotEmail.trim())
      setForgotSent(true)
    } catch (err) {
      setForgotError(apiError(err, 'Unable to send the reset link'))
    } finally {
      setLoading(false)
    }
  }

  const closeForgot = () => {
    setForgotOpen(false)
    setForgotSent(false)
    setForgotEmail('')
    setForgotError('')
  }

  const isLogin = mode === 'login'

  return (
    <>
      <div className="fixed inset-0 z-[999] flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="supplier-auth-title">
        <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={closeSupplierAuth}></div>

        <div className="relative mx-2 grid max-h-[94vh] w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-xl sm:mx-4 md:grid-cols-2">
          {/* Left - supplier marketing panel */}
          <div className="relative hidden flex-col gap-6 overflow-hidden p-8 text-white md:flex">
            <img
              src="https://images.unsplash.com/photo-1565793298595-6a879b1d9492?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#F41703]/80 via-[#F41703]/85 to-[#b51002]/90" />

            <div className="relative">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-semibold uppercase tracking-wider">
                <svg className="h-3.5 w-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2"><path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" /></svg>
                Supplier portal
              </span>
              <h2 className="mt-4 text-2xl font-semibold leading-snug">Grow your export business with IndoChinaBridge</h2>
              <p className="mt-2 text-sm text-red-100">Join our network of verified manufacturers and trading companies.</p>
            </div>

            <ul className="relative flex-1 space-y-3">
              {BENEFITS.map((b) => (
                <li key={b} className="flex items-start gap-2.5 text-sm text-white/95">
                  <span className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full bg-white/20">
                    <svg className="h-3 w-3" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3"><path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" /></svg>
                  </span>
                  {b}
                </li>
              ))}
            </ul>

            <div className="relative rounded-xl border border-white/15 bg-white/10 p-4 text-sm backdrop-blur-sm">
              <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-yellow-300">Free to join</p>
              <p className="font-semibold leading-snug">No listing fees. Our team reviews every supplier before introducing them to buyers.</p>
            </div>
          </div>

          {/* Right - forms */}
          <div className="max-h-[94vh] overflow-y-auto p-4 sm:p-6 md:p-8">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 id="supplier-auth-title" className="text-2xl font-semibold text-gray-800">
                  {isLogin ? 'Supplier sign in' : 'Register as a supplier'}
                </h2>
                <p className="mt-1 text-sm text-gray-500">
                  {isLogin ? 'Sign in to manage your company profile and products.' : 'Create your supplier account in a few minutes.'}
                </p>
              </div>
              <button onClick={closeSupplierAuth} aria-label="Close" className="text-gray-400 hover:text-gray-600">✕</button>
            </div>

            {isLogin ? (
              <form onSubmit={submitLogin} className="space-y-3 sm:space-y-4" noValidate>
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={loginData.email}
                  onChange={(e) => { setLoginData({ ...loginData, email: e.target.value }); setError('') }}
                  placeholder="Business email address"
                  aria-label="Business email address"
                  required
                  className={INPUT}
                />
                <div className="relative">
                  <input
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={loginData.password}
                    onChange={(e) => { setLoginData({ ...loginData, password: e.target.value }); setError('') }}
                    placeholder="Password"
                    aria-label="Password"
                    required
                    className={`${INPUT} pr-9`}
                  />
                  <EyeToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
                </div>
                <CaptchaField captcha={captcha.captcha} value={captcha.input} onChange={captcha.setInput} onRefresh={captcha.refresh} />

                {error && <div role="alert" className="text-xs text-red-600 sm:text-sm">{error}</div>}

                <button type="submit" disabled={loading} className="w-full rounded-md bg-[#F41703] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#d31402] disabled:opacity-60 sm:py-3 sm:text-base">
                  {loading ? 'Signing in...' : 'Sign in'}
                </button>
                <div className="flex flex-col items-center justify-between gap-2 text-xs text-gray-600 sm:flex-row sm:text-sm">
                  <span>New supplier? <button type="button" onClick={() => switchMode('signup')} className="font-semibold text-[#F41703]">Register your company</button></span>
                  <button type="button" onClick={() => { setForgotOpen(true); setForgotEmail(loginData.email) }} className="text-[#F97316] hover:underline">Forgot password?</button>
                </div>
              </form>
            ) : (
              <form onSubmit={submitSignup} className="space-y-3 sm:space-y-4" noValidate>
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <input name="firstName" autoComplete="given-name" value={form.firstName} onChange={change} placeholder="First name *" aria-label="First name" required className={INPUT} />
                  <input name="lastName" autoComplete="family-name" value={form.lastName} onChange={change} placeholder="Last name *" aria-label="Last name" required className={INPUT} />
                </div>

                <input name="companyName" autoComplete="organization" value={form.companyName} onChange={change} placeholder="Company name (as registered) *" aria-label="Company name" required className={INPUT} />

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-500">Business type</span>
                    <select name="supplierType" value={form.supplierType} onChange={change} className={`${INPUT} bg-white`}>
                      {Object.entries(SUPPLIER_TYPES).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </label>
                  <label className="block">
                    <span className="mb-1 block text-xs font-medium text-gray-500">Company country</span>
                    <select name="country" value={form.country} onChange={change} className={`${INPUT} bg-white`}>
                      <option value="China">China</option>
                      {COUNTRIES.filter((c) => c.name !== 'China').map((c) => <option key={c.iso} value={c.name}>{c.name}</option>)}
                    </select>
                  </label>
                </div>

                {/* Email + verification */}
                <div>
                  <div className="flex gap-1 sm:gap-2">
                    <input name="email" type="email" autoComplete="email" value={form.email} onChange={change} placeholder="Business email address *" aria-label="Business email address" required className={`${INPUT} flex-1`} />
                    {!otpVerified ? (
                      <button type="button" onClick={sendOtp} disabled={otpLoading || cooldown > 0} className="flex-shrink-0 whitespace-nowrap rounded-md bg-[#F41703] px-2 py-2 text-xs text-white hover:bg-[#d31402] disabled:cursor-not-allowed disabled:bg-gray-400 sm:px-3 sm:py-2.5 sm:text-sm">
                        {otpLoading && !otpSent ? 'Sending...' : otpSent ? (cooldown > 0 ? `Resend in ${cooldown}s` : 'Resend code') : 'Send OTP'}
                      </button>
                    ) : (
                      <div className="flex flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-green-100 px-2 py-2 text-xs text-green-700 sm:px-3 sm:py-2.5 sm:text-sm">
                        <svg className="h-3 w-3 sm:h-4 sm:w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                        Verified
                      </div>
                    )}
                  </div>
                  {otpSent && !otpVerified && (
                    <div className="mt-2 rounded-lg bg-gray-50 p-3">
                      <p className="mb-2 text-xs text-gray-500">Enter the 6-digit code sent to <b className="text-gray-700">{form.email}</b></p>
                      <OtpInput value={otp} onChange={setOtp} disabled={otpLoading} />
                      <button type="button" onClick={verifyOtp} disabled={otpLoading || otp.length !== 6} className="mt-3 w-full rounded-md bg-green-600 px-3 py-2 text-xs text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60 sm:py-2.5 sm:text-sm">
                        {otpLoading ? 'Checking...' : 'Verify email'}
                      </button>
                    </div>
                  )}
                  {otpError && <div role="alert" className="mt-1 text-sm text-red-600">{otpError}</div>}
                </div>

                {/* Phone with country code */}
                <div>
                  <div className="flex items-stretch gap-1 sm:gap-2">
                    <CountryCodeSelect value={phoneIso} onChange={setPhoneIso} />
                    <input name="phone" type="tel" inputMode="numeric" autoComplete="tel-national" value={form.phone} onChange={change} placeholder="Phone / WhatsApp number *" aria-label="Phone number" required className={`${INPUT} min-w-0 flex-1`} />
                  </div>
                  <p className="mt-1 text-xs text-gray-400">
                    {form.phone ? `Saved as ${selectedPhoneCountry.code} ${form.phone}` : 'Choose your country code and enter your number without it.'}
                  </p>
                </div>

                <div>
                  <div className="relative">
                    <input name="password" type={showPassword ? 'text' : 'password'} autoComplete="new-password" value={form.password} onChange={change} placeholder="Create a password *" aria-label="Create a password" required className={`${INPUT} pr-9`} />
                    <EyeToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
                  </div>
                  <p className={`mt-1 text-xs ${form.password && passwordError(form.password) ? 'text-amber-600' : 'text-gray-400'}`}>{PASSWORD_RULE}</p>
                </div>

                <label className="flex cursor-pointer items-start gap-2 text-xs text-gray-600 sm:text-sm">
                  <input type="checkbox" checked={acceptTerms} onChange={(e) => { setAcceptTerms(e.target.checked); setError('') }} className="mt-0.5 h-4 w-4 flex-shrink-0 accent-[#F41703]" />
                  <span>
                    I confirm the details are accurate, I am authorised to represent this company, and I agree to the{' '}
                    <a href="/privacy-policy" target="_blank" rel="noopener noreferrer" className="font-medium text-[#F41703] hover:underline">Privacy Policy</a>.
                  </span>
                </label>

                {error && <div role="alert" className="text-xs text-red-600 sm:text-sm">{error}</div>}

                <button type="submit" disabled={loading || !otpVerified} className="w-full rounded-md bg-[#F41703] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#d31402] disabled:cursor-not-allowed disabled:bg-gray-400 sm:py-3 sm:text-base">
                  {loading ? 'Creating account...' : 'Create supplier account'}
                </button>
                <div className="text-center text-xs text-gray-600 sm:text-sm">
                  Already registered? <button type="button" onClick={() => switchMode('login')} className="font-semibold text-[#F41703]">Sign in</button>
                </div>
              </form>
            )}

            <div className="mt-5 border-t border-gray-100 pt-4 text-center text-xs text-gray-500 sm:text-sm">
              Looking to buy products?{' '}
              <button
                type="button"
                onClick={() => {
                  closeSupplierAuth()
                  openSignup()
                }}
                className="font-semibold text-gray-700 hover:text-[#F41703]"
              >
                Customer sign in →
              </button>
            </div>
          </div>
        </div>
      </div>

      {forgotOpen && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center" role="dialog" aria-modal="true" aria-labelledby="supplier-forgot-title">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={closeForgot}></div>
          <div className="relative mx-4 w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
            <button onClick={closeForgot} aria-label="Close" className="absolute right-4 top-4 text-gray-400 hover:text-gray-600">✕</button>
            <div className="mb-6 text-center">
              <h2 id="supplier-forgot-title" className="mb-2 text-2xl font-semibold text-gray-800">Forgot password?</h2>
              <p className="text-sm text-gray-500">Enter your supplier account email and we'll send you a link to reset your password.</p>
            </div>
            {forgotSent ? (
              <div className="text-center">
                <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-green-100">
                  <svg className="h-6 w-6 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" /></svg>
                </div>
                <p className="mb-6 text-sm text-gray-600">If a supplier account exists for <b>{forgotEmail}</b>, a reset link is on its way. The link expires in 30 minutes.</p>
                <button onClick={closeForgot} className="w-full rounded-md bg-[#F41703] py-3 font-semibold text-white hover:bg-[#d31402]">Back to sign in</button>
              </div>
            ) : (
              <form onSubmit={submitForgot} className="space-y-4" noValidate>
                <input type="email" value={forgotEmail} onChange={(e) => { setForgotEmail(e.target.value); setForgotError('') }} placeholder="Business email address" aria-label="Business email address" required className={INPUT} />
                {forgotError && <div role="alert" className="text-sm text-red-600">{forgotError}</div>}
                <button type="submit" disabled={loading} className="w-full rounded-md bg-[#F41703] py-3 font-semibold text-white hover:bg-[#d31402] disabled:opacity-60">
                  {loading ? 'Sending...' : 'Send reset link'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export default SupplierAuthModal
