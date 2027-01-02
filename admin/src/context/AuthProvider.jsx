import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useNavigate, useLocation } from 'react-router-dom'
import api from '../config/axios'

// Admin / employee session
//
// - The session lives in sessionStorage, so it ends when the tab (or browser) is closed.
//   Other admin tabs that are still open share it: a new tab asks the open ones for the
//   session, so opening a link in a new tab does not ask for a password again.
// - Signing out in one tab signs out every tab.
// - No activity for IDLE_MINUTES signs the user out (a warning is shown a minute before).
// - If the server says the session has expired (401), the user is sent to the login page
//   instead of seeing half-empty pages.

const API_URL = import.meta.env.VITE_API_URL || 'https://courtly-papayawhip-coyote-22.hostingersite.com'
const USER_KEY = 'admin_user'
const TOKEN_KEY = 'admin_token'
const ACTIVITY_KEY = 'admin_last_activity'
const CHANNEL = 'admin-session'
const IDLE_MINUTES = 120
const IDLE_MS = IDLE_MINUTES * 60 * 1000
const WARN_MS = 60 * 1000
const SHARE_WAIT_MS = 350

export const LOGOUT_REASONS = {
  idle: `You were signed out after ${IDLE_MINUTES / 60} hours without activity.`,
  expired: 'Your session has expired. Please sign in again.',
  other_tab: 'You signed out in another tab.',
}

const AuthContext = createContext()

export const useAuth = () => {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used within an AuthProvider')
  return context
}

const store = {
  read() {
    try {
      const raw = sessionStorage.getItem(USER_KEY)
      return raw ? { user: JSON.parse(raw), token: sessionStorage.getItem(TOKEN_KEY) || '' } : null
    } catch {
      return null
    }
  },
  write(user, token) {
    sessionStorage.setItem(USER_KEY, JSON.stringify(user))
    if (token) sessionStorage.setItem(TOKEN_KEY, token)
  },
  clear() {
    sessionStorage.removeItem(USER_KEY)
    sessionStorage.removeItem(TOKEN_KEY)
  },
}

const touch = () => {
  try { localStorage.setItem(ACTIVITY_KEY, String(Date.now())) } catch { /* ignore */ }
}
const lastActivity = () => Number(localStorage.getItem(ACTIVITY_KEY) || 0)

const isApiCall = (url) => typeof url === 'string' && url.startsWith(API_URL) && url.includes('/api/')
const isAuthCall = (url) => /\/api\/admin\/auth\/(login|logout)/.test(url || '')

const channel = typeof BroadcastChannel !== 'undefined' ? new BroadcastChannel(CHANNEL) : null

// Every fetch to the API carries the session token (in case the browser blocks the
// cross-site cookie) and reports a 401 to the provider. Installed once, before any request.
let onUnauthorized = null
if (typeof window !== 'undefined' && !window.__adminFetchPatched) {
  window.__adminFetchPatched = true
  const originalFetch = window.fetch.bind(window)
  window.fetch = async (...args) => {
    const url = typeof args[0] === 'string' ? args[0] : args[0]?.url
    const token = sessionStorage.getItem(TOKEN_KEY)
    if (token && isApiCall(url) && typeof args[0] === 'string') {
      const init = { ...(args[1] || {}) }
      const headers = new Headers(init.headers || {})
      if (!headers.has('Authorization')) headers.set('Authorization', `Bearer ${token}`)
      init.headers = headers
      args = [args[0], init]
    }
    const response = await originalFetch(...args)
    if (response.status === 401 && isApiCall(url) && !isAuthCall(url)) onUnauthorized?.()
    return response
  }
}

export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)
  const [idleWarning, setIdleWarning] = useState(false)
  const [signOutReason, setSignOutReason] = useState(null)
  const navigate = useNavigate()
  const location = useLocation()
  const userRef = useRef(null)
  userRef.current = user
  const reasonRef = useRef(null) // why the last sign-out happened, shown on the login page

  // Ends the session in this tab; `broadcast` also ends it in the other tabs
  const endSession = useCallback((reason, { broadcast = false, callServer = false } = {}) => {
    if (callServer) {
      fetch(`${API_URL}/api/admin/auth/logout`, { method: 'POST', credentials: 'include' }).catch(() => {})
    }
    if (broadcast) channel?.postMessage({ type: 'logout', reason: reason === 'manual' ? 'other_tab' : reason })
    if (!store.read() && !userRef.current) return // already signed out in this tab
    store.clear()
    reasonRef.current = reason && reason !== 'manual' ? reason : null
    setSignOutReason(reasonRef.current)
    setUser(null)
    setIdleWarning(false)
    navigate('/login', { replace: true, state: reasonRef.current ? { reason: reasonRef.current } : undefined })
  }, [navigate])

  // Refresh role, permissions and department from the server
  const refreshUser = useCallback(async () => {
    try {
      const response = await fetch(`${API_URL}/api/admin/auth/me`, { credentials: 'include' })
      if (response.status === 401) return // handled by the fetch wrapper (signs out with "expired")
      const data = await response.json()
      if (data.success && data.user) {
        setUser(data.user)
        store.write(data.user)
      }
    } catch (error) {
      console.error('Failed to refresh user:', error)
    }
  }, [endSession])

  // Start-up: this tab's session, else one shared by another open tab, else signed out
  useEffect(() => {
    // Older versions kept the session in localStorage forever
    try {
      localStorage.removeItem(USER_KEY)
      localStorage.removeItem(TOKEN_KEY)
    } catch { /* ignore */ }

    const adopt = (u, token) => {
      if (lastActivity() && Date.now() - lastActivity() > IDLE_MS) return false
      store.write(u, token)
      setUser(u)
      return true
    }

    const saved = store.read()
    if (saved?.user) {
      if (adopt(saved.user, saved.token)) refreshUser()
      else endSession('idle', { callServer: true })
      setLoading(false)
      return undefined
    }
    if (!channel) {
      setLoading(false)
      return undefined
    }
    let done = false
    const onShare = (e) => {
      if (done || e.data?.type !== 'share' || !e.data.user) return
      done = true
      if (adopt(e.data.user, e.data.token)) refreshUser()
      setLoading(false)
    }
    channel.addEventListener('message', onShare)
    channel.postMessage({ type: 'request' })
    const timer = setTimeout(() => {
      if (!done) {
        done = true
        setLoading(false)
      }
    }, SHARE_WAIT_MS)
    return () => {
      clearTimeout(timer)
      channel.removeEventListener('message', onShare)
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Messages from other tabs
  useEffect(() => {
    if (!channel) return undefined
    const onMessage = (e) => {
      const msg = e.data || {}
      if (msg.type === 'request' && userRef.current) {
        channel.postMessage({ type: 'share', user: userRef.current, token: sessionStorage.getItem(TOKEN_KEY) || '' })
      } else if (msg.type === 'logout' && userRef.current) {
        endSession(msg.reason || 'other_tab')
      } else if (msg.type === 'login' && !userRef.current && msg.user) {
        store.write(msg.user, msg.token)
        setUser(msg.user)
        navigate('/', { replace: true })
      }
    }
    channel.addEventListener('message', onMessage)
    return () => channel.removeEventListener('message', onMessage)
  }, [endSession, navigate])

  // A 401 from the API means the server session is gone: sign out cleanly
  useEffect(() => {
    onUnauthorized = () => { if (store.read()) endSession('expired') }
    const interceptor = api.interceptors.response.use(
      (res) => res,
      (error) => {
        const url = `${error.config?.baseURL || ''}${error.config?.url || ''}`
        if (error.response?.status === 401 && store.read() && !isAuthCall(url)) endSession('expired')
        return Promise.reject(error)
      }
    )
    return () => {
      onUnauthorized = null
      api.interceptors.response.eject(interceptor)
    }
  }, [endSession])

  // Inactivity sign-out, shared by all open tabs through the last-activity time
  useEffect(() => {
    if (!user) return undefined
    touch()
    let last = 0
    const onActivity = () => {
      const now = Date.now()
      if (now - last > 15000) {
        last = now
        touch()
      }
    }
    const events = ['mousedown', 'keydown', 'scroll', 'touchstart', 'visibilitychange']
    events.forEach((ev) => window.addEventListener(ev, onActivity, { passive: true }))
    const timer = setInterval(() => {
      const idle = Date.now() - lastActivity()
      if (idle >= IDLE_MS) endSession('idle', { broadcast: true, callServer: true })
      else setIdleWarning(idle >= IDLE_MS - WARN_MS)
    }, 5000)
    return () => {
      events.forEach((ev) => window.removeEventListener(ev, onActivity))
      clearInterval(timer)
    }
  }, [user, endSession])

  const isAuthenticated = () =>
    user !== null && (user.role === 'admin' || user.role === 'main_admin' || user.role === 'employee')

  const login = async (email, password) => {
    try {
      const response = await fetch(`${API_URL}/api/admin/auth/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json()
      if (data.success) {
        reasonRef.current = null
        setSignOutReason(null)
        touch()
        store.write(data.user, data.token)
        setUser(data.user)
        channel?.postMessage({ type: 'login', user: data.user, token: data.token || '' })
        return { success: true }
      }
      return { success: false, message: data.message || 'Login failed' }
    } catch (error) {
      return { success: false, message: error.message || 'Login failed. Please try again.' }
    }
  }

  const logout = async () => {
    try {
      await fetch(`${API_URL}/api/admin/auth/logout`, { method: 'POST', credentials: 'include' })
    } catch (error) {
      console.error('Logout error:', error)
    }
    endSession('manual', { broadcast: true })
  }

  const staySignedIn = () => {
    touch()
    setIdleWarning(false)
  }

  // Redirect to login if not authenticated
  useEffect(() => {
    if (!loading && !isAuthenticated() && location.pathname !== '/login') {
      navigate('/login', { replace: true, state: reasonRef.current ? { reason: reasonRef.current } : location.state })
    }
  }, [loading, location.pathname, navigate]) // eslint-disable-line react-hooks/exhaustive-deps

  const value = { user, loading, isAuthenticated, login, logout, refreshUser, signOutReason }

  return (
    <AuthContext.Provider value={value}>
      {children}
      {user && idleWarning && (
        <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/40 px-4" role="alertdialog" aria-modal="true" aria-labelledby="idle-title">
          <div className="w-full max-w-sm rounded-xl bg-white p-6 text-center shadow-xl">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-amber-100 text-amber-700">
              <svg className="h-6 w-6" fill="none" stroke="currentColor" strokeWidth={2} viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" d="M12 8v4l3 2m6-2a9 9 0 11-18 0 9 9 0 0118 0z" /></svg>
            </div>
            <h2 id="idle-title" className="mt-4 text-lg font-bold text-gray-900">Are you still there?</h2>
            <p className="mt-1 text-sm text-gray-600">For security, you'll be signed out in about a minute because there has been no activity.</p>
            <div className="mt-5 flex gap-3">
              <button type="button" onClick={logout} className="flex-1 rounded-lg border border-gray-300 px-4 py-2.5 text-sm font-medium text-gray-700 hover:bg-gray-50">Sign out</button>
              <button type="button" onClick={staySignedIn} autoFocus className="flex-1 rounded-lg bg-[#F41703] px-4 py-2.5 text-sm font-medium text-white hover:bg-[#D41503]">Stay signed in</button>
            </div>
          </div>
        </div>
      )}
    </AuthContext.Provider>
  )
}
