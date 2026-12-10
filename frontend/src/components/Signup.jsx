import React, { useEffect, useState, useContext } from 'react'
import { useNavigate } from 'react-router-dom'
import { AppContext } from '../context/AppContext'
import { useSupplierAuth } from '../context/SupplierAuthProvider'
import {
  sendSignupOTP,
  verifySignupOTP,
  signup,
  login,
  forgotPassword
} from '../services/authApi'

import { COUNTRY_BY_ISO, DEFAULT_ISO, EMAIL_REGEX, EyeToggle, SocialButtons, CountryCodeSelect } from './auth/authShared'

/* ------------------------------------------------------------------ */
/* Signup / Login modal                                               */
/* ------------------------------------------------------------------ */
const Signup = () => {
  const navigate = useNavigate()
  const { showSignup, signupMode, closeSignup, setSignupMode } = useContext(AppContext)
  const { openSupplierAuth } = useSupplierAuth()
  const [loginData, setLoginData] = useState({ email: '', password: '' })
  const [signupData, setSignupData] = useState({ firstName: '', middleName: '', lastName: '', email: '', phone: '', password: '' })
  const [countryIso, setCountryIso] = useState(DEFAULT_ISO)
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState('')
  const [captcha, setCaptcha] = useState('')
  const [userCaptcha, setUserCaptcha] = useState('')
  const [showForgotPassword, setShowForgotPassword] = useState(false)
  const [forgotEmail, setForgotEmail] = useState('')
  const [forgotError, setForgotError] = useState('')
  const [forgotSuccess, setForgotSuccess] = useState(false)
  const [emailOtpSent, setEmailOtpSent] = useState(false)
  const [emailOtp, setEmailOtp] = useState('')
  const [emailOtpVerified, setEmailOtpVerified] = useState(false)
  const [otpError, setOtpError] = useState('')
  const [loading, setLoading] = useState(false)
  const [otpLoading, setOtpLoading] = useState(false)

  const selectedCountry = COUNTRY_BY_ISO[countryIso] || COUNTRY_BY_ISO[DEFAULT_ISO]

  useEffect(() => {
    if (!showSignup) return
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    generateCaptcha()
    return () => {
      document.body.style.overflow = original
    }
  }, [showSignup])

  /* Flag icons stylesheet: loaded once and kept, so flags never flash in late on reopen */
  useEffect(() => {
    if (!showSignup || document.getElementById('flag-icons-css')) return
    const link = document.createElement('link')
    link.id = 'flag-icons-css'
    link.rel = 'stylesheet'
    link.href = 'https://cdn.jsdelivr.net/gh/lipis/flag-icons@6.6.6/css/flag-icons.min.css'
    document.head.appendChild(link)
  }, [showSignup])

  const generateCaptcha = () => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789'
    let result = ''
    for (let i = 0; i < 6; i++) {
      result += chars.charAt(Math.floor(Math.random() * chars.length))
    }
    setCaptcha(result)
    setUserCaptcha('')
  }

  if (!showSignup) return null

  const close = () => closeSignup()

  const handleLoginChange = (e) => {
    setLoginData({ ...loginData, [e.target.name]: e.target.value })
    setError('')
  }

  const handleSignupChange = (e) => {
    const { name } = e.target
    let { value } = e.target
    // phone: digits only, so spaces, dashes or a typed "+" never break validation
    if (name === 'phone') value = value.replace(/\D/g, '').slice(0, 15)
    setSignupData({ ...signupData, [name]: value })
    setError('')

    if (name === 'email') {
      setEmailOtpSent(false)
      setEmailOtp('')
      setEmailOtpVerified(false)
      setOtpError('')
    }
  }

  const submitLogin = async (e) => {
    e.preventDefault()
    setError('')

    if (userCaptcha.trim().toLowerCase() !== captcha.trim().toLowerCase()) {
      setError('Please enter the correct CAPTCHA code')
      generateCaptcha()
      return
    }

    if (!EMAIL_REGEX.test(loginData.email)) {
      setError('Please enter a valid email address')
      return
    }

    if (loginData.password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    try {
      setLoading(true)
      const result = await login(loginData.email, loginData.password)

      if (result.success) {
        close()
        window.location.reload()
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  const handleSocialLogin = (provider) => {
    if (provider === 'google') {
      window.location.href = `${import.meta.env.VITE_API_URL}/api/auth/google`
    } else if (provider === 'facebook') {
      window.location.href = `${import.meta.env.VITE_API_URL}/api/auth/facebook`
    } else {
      console.log(`${provider} OAuth is not configured yet`)
    }
  }

  const sendEmailOtp = async () => {
    setOtpError('')

    if (!EMAIL_REGEX.test(signupData.email)) {
      setOtpError('Please enter a valid email address first')
      return
    }

    try {
      setOtpLoading(true)
      const result = await sendSignupOTP(signupData.email)

      if (result.success) {
        setEmailOtpSent(true)
        setEmailOtpVerified(false)
        setEmailOtp('')
      }
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Unable to send OTP')
    } finally {
      setOtpLoading(false)
    }
  }

  const verifyEmailOtp = async () => {
    setOtpError('')

    if (emailOtp.length !== 6) {
      setOtpError('Please enter a valid 6-digit OTP')
      return
    }

    try {
      setOtpLoading(true)
      const result = await verifySignupOTP(signupData.email, emailOtp)

      if (result.success) {
        setEmailOtpVerified(true)
        setOtpError('')
      }
    } catch (err) {
      setOtpError(err.response?.data?.message || 'Invalid OTP')
    } finally {
      setOtpLoading(false)
    }
  }

  const submitSignup = async (e) => {
    e.preventDefault()
    setError('')

    const phoneRegex = /^[0-9]{7,15}$/

    if (!signupData.firstName.trim()) {
      setError('Please enter your first name')
      return
    }

    if (!signupData.lastName.trim()) {
      setError('Please enter your last name')
      return
    }

    if (!EMAIL_REGEX.test(signupData.email)) {
      setError('Please enter a valid email address')
      return
    }

    if (!phoneRegex.test(signupData.phone)) {
      setError('Please enter a valid phone number')
      return
    }

    if (signupData.password.length < 8) {
      setError('Password must be at least 8 characters')
      return
    }

    if (!emailOtpVerified) {
      setError('Please verify your email before creating your account')
      return
    }

    try {
      setLoading(true)
      const result = await signup({
        firstName: signupData.firstName,
        middleName: signupData.middleName,
        lastName: signupData.lastName,
        email: signupData.email,
        phone: `${selectedCountry.code}${signupData.phone}`,
        password: signupData.password,
        emailVerified: true
      })

      if (result.success) {
        // Switch to login mode after successful signup
        setSignupMode('login')
        setLoginData({ email: signupData.email, password: '' })
        setSignupData({ firstName: '', middleName: '', lastName: '', email: '', phone: '', password: '' })
        setEmailOtpSent(false)
        setEmailOtpVerified(false)
        setEmailOtp('')
        setError('')
      }
    } catch (err) {
      setError(err.response?.data?.message || 'Unable to create account')
    } finally {
      setLoading(false)
    }
  }

  const handleForgotPassword = async (e) => {
    e.preventDefault()
    setForgotError('')

    if (!EMAIL_REGEX.test(forgotEmail)) {
      setForgotError('Please enter a valid email address')
      return
    }

    try {
      setLoading(true)
      await forgotPassword(forgotEmail)
      setForgotSuccess(true)
      setForgotEmail('')
    } catch (err) {
      setForgotError(err.response?.data?.message || 'Unable to send reset link')
    } finally {
      setLoading(false)
    }
  }

  return (
    <>
      <div className="fixed inset-0 z-[999] flex items-center justify-center">
        <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={close}></div>

        <div className="relative mx-2 grid w-full max-w-4xl grid-cols-1 overflow-hidden rounded-2xl bg-white shadow-xl sm:mx-4 md:grid-cols-2">
          {/* Left - marketing / toggle with sourcing image */}
          <div className="relative hidden flex-col gap-6 overflow-hidden p-8 text-white md:flex">
            <img
              src="https://images.unsplash.com/photo-1586528116311-ad8dd3c8310d?ixlib=rb-4.0.3&auto=format&fit=crop&w=1200&q=80"
              alt=""
              aria-hidden="true"
              className="absolute inset-0 h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-b from-[#F41703]/75 via-[#F41703]/80 to-[#F41703]/75" />

            <div className="relative flex-1">
              <h2 className="mb-2 text-2xl font-semibold">Welcome to IndoChinaBridge</h2>
              <p className="text-sm text-red-100">Your trusted partner for sourcing machinery and products from China.</p>
            </div>

            {/* Promo card */}
            <div className="relative flex items-center justify-between gap-3 rounded-xl border border-white/15 bg-white/10 p-4 backdrop-blur-sm">
              <div>
                <p className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-yellow-300">Exclusive Offer</p>
                <p className="text-sm font-semibold leading-snug">
                  Get free sourcing
                  <br />
                  consultation today
                </p>
              </div>
              <button
                onClick={() => {
                  close()
                  navigate('/contact')
                }}
                className="shrink-0 cursor-pointer rounded-full bg-[#F97316] px-3 py-1.5 text-xs font-bold transition-colors hover:bg-[#e86a15]"
              >
                Get Started
              </button>
            </div>
          </div>

          {/* Right - forms */}
          <div className="p-4 sm:p-6 md:p-8">
            <div className="mb-6 flex items-start justify-between">
              <div>
                <h2 className="text-2xl font-semibold text-gray-800">{signupMode === 'login' ? 'Sign in to your account' : 'Create your account'}</h2>
                <p className="mt-1 text-sm text-gray-500">{signupMode === 'login' ? 'Enter credentials to access your account securely.' : 'Fill the details below to create your account.'}</p>
              </div>
              <button onClick={close} aria-label="Close" className="text-gray-400 hover:text-gray-600">✕</button>
            </div>

            {signupMode === 'login' ? (
              <form onSubmit={submitLogin} className="space-y-3 sm:space-y-4">
                <div>
                  <input name="email" value={loginData.email} onChange={handleLoginChange} placeholder="Email address or phone number" required className="w-full rounded-md border border-gray-200 px-2 py-2 text-xs placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:px-3 sm:py-2.5 sm:text-sm" />
                </div>
                <div>
                  <div className="relative">
                    <input name="password" type={showPassword ? 'text' : 'password'} value={loginData.password} onChange={handleLoginChange} placeholder="Password" required className="w-full rounded-md border border-gray-200 px-2 py-2 pr-9 text-xs placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:px-3 sm:py-2.5 sm:text-sm" />
                    <EyeToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
                  </div>
                </div>
                <div>
                  <div className="flex gap-1 sm:gap-2">
                    <input type="text" value={userCaptcha} onChange={(e) => setUserCaptcha(e.target.value)} placeholder="Enter CAPTCHA" required className="flex-1 rounded-md border border-gray-200 px-2 py-2 text-xs placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:px-3 sm:text-sm" />
                    <div className="flex min-w-[60px] flex-shrink-0 select-none items-center justify-center rounded-md border border-gray-300 bg-gray-100 px-2 py-2 font-mono text-sm tracking-wider sm:min-w-[80px] sm:px-3 sm:text-base">
                      {captcha}
                    </div>
                    <button type="button" onClick={generateCaptcha} className="flex-shrink-0 p-1 text-gray-500 hover:text-gray-700" aria-label="Refresh CAPTCHA">
                      <svg xmlns="http://www.w3.org/2000/svg" className="h-4 w-4 sm:h-5 sm:w-5" viewBox="0 0 24 24" fill="none" stroke="currentColor">
                        <path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                      </svg>
                    </button>
                  </div>
                </div>
                {error && <div className="text-xs text-red-600 sm:text-sm">{error}</div>}
                <button type="submit" disabled={loading} className="w-full rounded-md bg-[#F41703] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#d31402] disabled:opacity-60 sm:py-3 sm:text-base">
                  {loading ? 'Logging in...' : 'Login'}
                </button>
                <div className="flex flex-col items-center justify-between gap-2 text-xs text-gray-600 sm:flex-row sm:gap-0 sm:text-sm">
                  <span>Don't have an account? <button type="button" onClick={() => setSignupMode('signup')} className="font-semibold text-[#F41703]">Sign up</button></span>
                  <button type="button" onClick={() => setShowForgotPassword(true)} className="text-[#F97316] hover:underline">Forgot password?</button>
                </div>

                <SocialButtons onSocial={handleSocialLogin} />
              </form>
            ) : (
              <form onSubmit={submitSignup} className="space-y-3 sm:space-y-4">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div>
                    <input name="firstName" value={signupData.firstName} onChange={handleSignupChange} placeholder="First name *" required className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:py-2.5 sm:text-base" />
                  </div>
                  <div>
                    <input name="middleName" value={signupData.middleName} onChange={handleSignupChange} placeholder="Middle name" className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:py-2.5 sm:text-base" />
                  </div>
                  <div>
                    <input name="lastName" value={signupData.lastName} onChange={handleSignupChange} placeholder="Last name *" required className="w-full rounded-md border border-gray-200 px-3 py-2 text-sm placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:py-2.5 sm:text-base" />
                  </div>
                </div>

                <div>
                  <div className="flex gap-1 sm:gap-2">
                    <input name="email" type="email" value={signupData.email} onChange={handleSignupChange} placeholder="Email address *" required className="flex-1 rounded-md border border-gray-200 px-2 py-2 text-xs placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:px-3 sm:py-2.5 sm:text-sm" />
                    {!emailOtpVerified && (
                      <button type="button" onClick={sendEmailOtp} disabled={emailOtpSent || otpLoading} className="flex-shrink-0 whitespace-nowrap rounded-md bg-[#F41703] px-2 py-2 text-xs text-white hover:bg-[#d31402] disabled:cursor-not-allowed disabled:bg-gray-400 sm:px-3 sm:py-2.5 sm:text-sm">
                        {otpLoading ? 'Sending...' : emailOtpSent ? 'OTP Sent' : 'Send OTP'}
                      </button>
                    )}
                    {emailOtpVerified && (
                      <div className="flex flex-shrink-0 items-center gap-1 whitespace-nowrap rounded-md bg-green-100 px-2 py-2 text-xs text-green-700 sm:px-3 sm:py-2.5 sm:text-sm">
                        <svg className="h-3 w-3 sm:h-4 sm:w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                          <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                        </svg>
                        Verified
                      </div>
                    )}
                  </div>
                  {emailOtpSent && !emailOtpVerified && (
                    <div className="mt-2">
                      <div className="flex justify-between gap-1 sm:gap-2">
                        {[0, 1, 2, 3, 4, 5].map((index) => (
                          <input
                            key={index}
                            type="text"
                            inputMode="numeric"
                            maxLength={1}
                            value={emailOtp[index] || ''}
                            onChange={(e) => {
                              const value = e.target.value.replace(/[^0-9]/g, '')
                              if (value) {
                                const newOtp = emailOtp.split('')
                                newOtp[index] = value
                                setEmailOtp(newOtp.join(''))
                                // Auto-focus next input
                                const nextInput = e.target.nextElementSibling
                                if (nextInput && index < 5) {
                                  nextInput.focus()
                                }
                              }
                            }}
                            onKeyDown={(e) => {
                              if (e.key === 'Backspace' && !emailOtp[index] && index > 0) {
                                const prevInput = e.target.previousElementSibling
                                if (prevInput) {
                                  prevInput.focus()
                                }
                              }
                            }}
                            onPaste={(e) => {
                              e.preventDefault()
                              const pastedData = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6)
                              if (pastedData) {
                                setEmailOtp(pastedData)
                                // Focus the last filled input
                                const inputs = e.target.parentElement.querySelectorAll('input')
                                const lastIndex = Math.min(pastedData.length - 1, 5)
                                inputs[lastIndex].focus()
                              }
                            }}
                            className="h-10 w-8 rounded-md border border-gray-200 text-center text-lg font-semibold outline-none placeholder:text-gray-300 focus:border-transparent focus:ring-2 focus:ring-[#F41703] sm:h-12 sm:w-10 sm:text-xl"
                            placeholder="•"
                          />
                        ))}
                      </div>
                      <div className="mt-3 flex gap-2">
                        <button type="button" onClick={verifyEmailOtp} disabled={otpLoading || emailOtp.length !== 6} className="flex-1 whitespace-nowrap rounded-md bg-green-600 px-2 py-2 text-xs text-white hover:bg-green-700 disabled:cursor-not-allowed disabled:opacity-60 sm:px-3 sm:py-2.5 sm:text-sm">
                          {otpLoading ? 'Checking...' : 'Verify OTP'}
                        </button>
                        <button type="button" onClick={sendEmailOtp} disabled={otpLoading} className="whitespace-nowrap rounded-md bg-gray-200 px-2 py-2 text-xs text-gray-700 hover:bg-gray-300 disabled:opacity-60 sm:px-3 sm:py-2.5 sm:text-sm">
                          Resend OTP
                        </button>
                      </div>
                    </div>
                  )}
                  {otpError && <div className="text-sm text-red-600">{otpError}</div>}
                </div>

                {/* Phone with country code */}
                <div>
                  <div className="flex items-stretch gap-1 sm:gap-2">
                    <CountryCodeSelect value={countryIso} onChange={setCountryIso} />
                    <input
                      name="phone"
                      type="tel"
                      inputMode="numeric"
                      autoComplete="tel-national"
                      value={signupData.phone}
                      onChange={handleSignupChange}
                      placeholder="Phone number *"
                      required
                      className="min-w-0 flex-1 rounded-md border border-gray-200 px-2 py-2 text-xs placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:px-3 sm:py-2.5 sm:text-sm"
                    />
                  </div>
                  <p className="mt-1 text-xs text-gray-400">
                    {signupData.phone
                      ? `Saved as ${selectedCountry.code} ${signupData.phone}`
                      : 'Choose your country code and enter your number without it.'}
                  </p>
                </div>

                <div>
                  <div className="relative">
                    <input name="password" type={showPassword ? 'text' : 'password'} value={signupData.password} onChange={handleSignupChange} placeholder="Create a password" required className="w-full rounded-md border border-gray-200 px-3 py-2 pr-9 text-sm placeholder-gray-400 outline-none focus:ring-2 focus:ring-[#F41703] sm:py-2.5 sm:text-base" />
                    <EyeToggle shown={showPassword} onToggle={() => setShowPassword((s) => !s)} />
                  </div>
                </div>
                {error && <div className="text-xs text-red-600 sm:text-sm">{error}</div>}
                <button type="submit" disabled={loading || !emailOtpVerified} className="w-full rounded-md bg-[#F41703] py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#d31402] disabled:cursor-not-allowed disabled:bg-gray-400 sm:py-3 sm:text-base">
                  {loading ? 'Creating account...' : 'Create account'}
                </button>
                <div className="text-center text-xs text-gray-600 sm:text-sm">Already have an account? <button type="button" onClick={() => setSignupMode('login')} className="font-semibold text-[#F41703]">Sign in</button></div>

                <SocialButtons onSocial={handleSocialLogin} />
              </form>
            )}

            <div className="mt-5 border-t border-gray-100 pt-4 text-center text-xs text-gray-500 sm:text-sm">
              Are you a manufacturer or supplier?{' '}
              <button
                type="button"
                onClick={() => {
                  close()
                  openSupplierAuth(signupMode === 'login' ? 'login' : 'signup')
                }}
                className="font-semibold text-gray-700 hover:text-[#F41703]"
              >
                {signupMode === 'login' ? 'Supplier sign in →' : 'Register as a supplier →'}
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Forgot Password Modal */}
      {showForgotPassword && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center">
          <div className="absolute inset-0 bg-black/30 backdrop-blur-sm" onClick={() => setShowForgotPassword(false)}></div>
          <div className="relative mx-4 w-full max-w-md rounded-2xl bg-white p-8 shadow-xl">
            <button onClick={() => setShowForgotPassword(false)} className="absolute right-4 top-4 text-gray-400 hover:text-gray-600">✕</button>

            <div className="mb-6 text-center">
              <h2 className="mb-2 text-2xl font-semibold text-gray-800">Forgot Password?</h2>
              <p className="text-sm text-gray-500">Enter your email address and we'll send you a link to reset your password.</p>
            </div>

            {!forgotSuccess ? (
              <form onSubmit={handleForgotPassword} className="space-y-4">
                <div>
                  <label className="mb-2 block text-sm font-medium text-gray-700">Email Address</label>
                  <input
                    type="email"
                    value={forgotEmail}
                    onChange={(e) => setForgotEmail(e.target.value)}
                    placeholder="Enter your email"
                    required
                    className="w-full rounded-lg border border-gray-200 px-4 py-3 outline-none transition focus:border-transparent focus:ring-2 focus:ring-[#F41703]"
                  />
                </div>
                {forgotError && <div className="text-sm text-red-600">{forgotError}</div>}
                <button type="submit" disabled={loading} className="w-full rounded-lg bg-[#F41703] py-3 font-semibold text-white transition hover:bg-[#d31402] disabled:opacity-60">
                  {loading ? 'Sending...' : 'Send Reset Link'}
                </button>
                <button type="button" onClick={() => setShowForgotPassword(false)} className="w-full py-2 text-sm text-gray-600 transition hover:text-gray-800">
                  Back to Login
                </button>
              </form>
            ) : (
              <div className="space-y-4 text-center">
                <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-green-100">
                  <svg className="h-8 w-8 text-green-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                  </svg>
                </div>
                <h3 className="text-lg font-semibold text-gray-800">Check Your Email</h3>
                <p className="text-sm text-gray-500">We've sent a password reset link to your email address. Please check your inbox and follow the instructions.</p>
                <button onClick={() => { setShowForgotPassword(false); setForgotSuccess(false) }} className="w-full rounded-lg bg-[#F41703] py-3 font-semibold text-white transition hover:bg-[#d31402]">
                  Back to Login
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  )
}

export default Signup