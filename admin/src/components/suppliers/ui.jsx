import React, { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { Link, useNavigate } from 'react-router-dom'
import { SUPPLIER_STATUS } from '../../utils/supplierConstants'

/* Shared UI building blocks for the Supplier Management pages.
   Visual language follows the rest of the admin panel: white rounded-xl cards,
   gray-200 borders, brand red #F41703, Outfit font. */

export const cx = (...c) => c.filter(Boolean).join(' ')

/* ------------------------------------------------------------------ */
/* Icons                                                               */
/* ------------------------------------------------------------------ */
export const ICONS = {
  plus: 'M12 4v16m8-8H4',
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.414-9.414a2 2 0 112.828 2.828L11.828 15H9v-2.828l8.586-8.586z',
  trash: 'M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  close: 'M6 18L18 6M6 6l12 12',
  check: 'M5 13l4 4L19 7',
  back: 'M10 19l-7-7m0 0l7-7m-7 7h18',
  download: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4',
  upload: 'M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-8l-4-4m0 0L8 8m4-4v12',
  eye: 'M15 12a3 3 0 11-6 0 3 3 0 016 0zM2.458 12C3.732 7.943 7.523 5 12 5c4.478 0 8.268 2.943 9.542 7-1.274 4.057-5.064 7-9.542 7-4.477 0-8.268-2.943-9.542-7z',
  building: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4',
  shield: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z',
  doc: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z',
  quote: 'M9 7h6m0 10v-3m-3 3h.01M9 17h.01M9 14h.01M12 14h.01M15 11h.01M12 11h.01M9 11h.01M7 21h10a2 2 0 002-2V5a2 2 0 00-2-2H7a2 2 0 00-2 2v14a2 2 0 002 2z',
  box: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  truck: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1M5 17a2 2 0 104 0m-4 0a2 2 0 114 0m6 0a2 2 0 104 0m-4 0a2 2 0 114 0',
  chat: 'M8 12h.01M12 12h.01M16 12h.01M21 12c0 4.418-4.03 8-9 8a9.863 9.863 0 01-4.255-.949L3 20l1.395-3.72C3.512 15.042 3 13.574 3 12c0-4.418 4.03-8 9-8s9 3.582 9 8z',
  star: 'M11.049 2.927c.3-.921 1.603-.921 1.902 0l1.519 4.674a1 1 0 00.95.69h4.915c.969 0 1.371 1.24.588 1.81l-3.976 2.888a1 1 0 00-.363 1.118l1.518 4.674c.3.922-.755 1.688-1.538 1.118l-3.976-2.888a1 1 0 00-1.176 0l-3.976 2.888c-.783.57-1.838-.197-1.538-1.118l1.518-4.674a1 1 0 00-.363-1.118l-3.976-2.888c-.784-.57-.38-1.81.588-1.81h4.914a1 1 0 00.951-.69l1.519-4.674z',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  alert: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z',
  info: 'M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  archive: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4',
  restore: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15',
  history: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  users: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  phone: 'M3 5a2 2 0 012-2h3.28a1 1 0 01.948.684l1.498 4.493a1 1 0 01-.502 1.21l-2.257 1.13a11.042 11.042 0 005.516 5.516l1.13-2.257a1 1 0 011.21-.502l4.493 1.498a1 1 0 01.684.949V19a2 2 0 01-2 2h-1C9.716 21 3 14.284 3 6V5z',
  mail: 'M3 8l7.89 5.26a2 2 0 002.22 0L21 8M5 19h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v10a2 2 0 002 2z',
  globe: 'M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9m-9 9a9 9 0 019-9',
  location: 'M17.657 16.657L13.414 20.9a1.998 1.998 0 01-2.827 0l-4.244-4.243a8 8 0 1111.314 0z M15 11a3 3 0 11-6 0 3 3 0 016 0z',
  compare: 'M9 17V7m0 10a2 2 0 01-2 2H5a2 2 0 01-2-2V7a2 2 0 012-2h2a2 2 0 012 2m0 10a2 2 0 002 2h2a2 2 0 002-2M9 7a2 2 0 012-2h2a2 2 0 012 2m0 10V7m0 10a2 2 0 002 2h2a2 2 0 002-2V7a2 2 0 00-2-2h-2a2 2 0 00-2 2',
  chevronDown: 'M19 9l-7 7-7-7',
  chevronRight: 'M9 5l7 7-7 7',
  dots: 'M12 5v.01M12 12v.01M12 19v.01M12 6a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2zm0 7a1 1 0 110-2 1 1 0 010 2z',
  filter: 'M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z',
  link: 'M13.828 10.172a4 4 0 00-5.656 0l-4 4a4 4 0 105.656 5.656l1.102-1.101m-.758-4.899a4 4 0 005.656 0l4-4a4 4 0 00-5.656-5.656l-1.1 1.1'
}

export const Icon = ({ name, className = 'h-4 w-4', strokeWidth = 2 }) => (
  <svg className={className} fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
    {(ICONS[name] || name).split(' M').map((d, i) => (
      <path key={i} strokeLinecap="round" strokeLinejoin="round" strokeWidth={strokeWidth} d={i ? `M${d}` : d} />
    ))}
  </svg>
)

/* ------------------------------------------------------------------ */
/* Buttons                                                             */
/* ------------------------------------------------------------------ */
const BTN_VARIANTS = {
  primary: 'bg-[#F41703] text-white hover:bg-[#d31402] shadow-sm',
  secondary: 'border border-gray-300 bg-white text-gray-700 hover:bg-gray-50',
  danger: 'bg-red-600 text-white hover:bg-red-700',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  ghost: 'text-gray-600 hover:bg-gray-100',
  subtle: 'bg-gray-100 text-gray-700 hover:bg-gray-200'
}
const BTN_SIZES = { xs: 'px-2 py-1 text-xs gap-1', sm: 'px-3 py-1.5 text-sm gap-1.5', md: 'px-4 py-2 text-sm gap-2' }

export const Button = ({ variant = 'primary', size = 'md', icon, loading, className, children, type = 'button', disabled, ...rest }) => (
  <button
    type={type}
    disabled={disabled || loading}
    className={cx(
      'inline-flex items-center justify-center rounded-lg font-semibold transition-colors disabled:cursor-not-allowed disabled:opacity-50',
      BTN_VARIANTS[variant],
      BTN_SIZES[size],
      className
    )}
    {...rest}
  >
    {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon && <Icon name={icon} />}
    {children}
  </button>
)

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */
export const PageHeader = ({ title, subtitle, actions, back, breadcrumb }) => {
  const navigate = useNavigate()
  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {breadcrumb && (
          <nav className="mb-1 flex items-center gap-1 text-xs font-medium text-gray-500">
            {breadcrumb.map((b, i) => (
              <React.Fragment key={i}>
                {i > 0 && <Icon name="chevronRight" className="h-3 w-3" />}
                {b.to ? <Link to={b.to} className="hover:text-[#F41703]">{b.label}</Link> : <span className="text-gray-700">{b.label}</span>}
              </React.Fragment>
            ))}
          </nav>
        )}
        <div className="flex items-center gap-3">
          {back && (
            <button onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))} className="rounded-lg p-1.5 text-gray-500 hover:bg-white hover:text-gray-900" title="Back">
              <Icon name="back" className="h-5 w-5" />
            </button>
          )}
          <h2 className="truncate text-2xl font-bold text-gray-900">{title}</h2>
        </div>
        {subtitle && <p className="mt-1 text-gray-600">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-shrink-0 flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export const Card = ({ title, subtitle, actions, children, className, bodyClassName = 'p-6', noBody }) => (
  <div className={cx('rounded-xl border border-gray-200 bg-white shadow-sm', className)}>
    {(title || actions) && (
      <div className="flex items-start justify-between gap-3 border-b border-gray-100 px-6 py-4">
        <div className="min-w-0">
          {title && <h3 className="text-base font-semibold text-gray-900">{title}</h3>}
          {subtitle && <p className="mt-0.5 text-xs text-gray-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-shrink-0 items-center gap-2">{actions}</div>}
      </div>
    )}
    {noBody ? children : <div className={bodyClassName}>{children}</div>}
  </div>
)

const TONES = {
  gray: 'text-gray-900',
  red: 'text-[#F41703]',
  blue: 'text-blue-600',
  green: 'text-emerald-600',
  amber: 'text-amber-600',
  purple: 'text-purple-600',
  orange: 'text-orange-600'
}
const TONE_BG = {
  gray: 'bg-gray-100 text-gray-600',
  red: 'bg-red-50 text-[#F41703]',
  blue: 'bg-blue-50 text-blue-600',
  green: 'bg-emerald-50 text-emerald-600',
  amber: 'bg-amber-50 text-amber-600',
  purple: 'bg-purple-50 text-purple-600',
  orange: 'bg-orange-50 text-orange-600'
}

export const StatCard = ({ label, value, sub, tone = 'gray', icon, to }) => {
  const body = (
    <div className="flex items-start justify-between gap-3">
      <div className="min-w-0">
        <p className="text-sm font-medium text-gray-600">{label}</p>
        <p className={cx('mt-2 text-3xl font-bold', TONES[tone])}>{value ?? '—'}</p>
        {sub && <p className="mt-1 truncate text-sm text-gray-500">{sub}</p>}
      </div>
      {icon && (
        <span className={cx('flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg', TONE_BG[tone])}>
          <Icon name={icon} className="h-5 w-5" />
        </span>
      )}
    </div>
  )
  const cls = 'block rounded-xl border border-gray-200 bg-white p-6 shadow-sm'
  return to ? <Link to={to} className={cx(cls, 'transition hover:border-gray-300 hover:shadow-md')}>{body}</Link> : <div className={cls}>{body}</div>
}

/* ------------------------------------------------------------------ */
/* Badges                                                              */
/* ------------------------------------------------------------------ */
export const Badge = ({ className = 'bg-gray-100 text-gray-700', children, title }) => (
  <span title={title} className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold', className)}>
    {children}
  </span>
)

// Renders a value using a {value: {label, badge}} map from supplierConstants
export const MapBadge = ({ map, value, fallback = '—' }) => {
  if (!value) return <span className="text-gray-400">{fallback}</span>
  const m = map[value]
  return <Badge className={m?.badge}>{m?.label || value}</Badge>
}

export const SupplierStatusBadge = ({ status, archived }) => {
  if (archived) return <Badge className="bg-gray-800 text-white">Archived</Badge>
  const s = SUPPLIER_STATUS[status] || SUPPLIER_STATUS.new
  return (
    <Badge className={s.badge} title={s.hint}>
      <span className={cx('h-1.5 w-1.5 rounded-full', s.dot)} />
      {s.label}
    </Badge>
  )
}

export const Rating = ({ value, count, size = 'sm' }) => {
  if (value === null || value === undefined) return <span className="text-xs text-gray-400">Not rated</span>
  const pct = (value / 5) * 100
  const tone = value >= 4 ? 'text-emerald-600' : value >= 3 ? 'text-amber-600' : 'text-red-600'
  return (
    <span className="inline-flex items-center gap-1.5">
      <span className="relative inline-flex">
        <span className="flex text-gray-200">{[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" className={size === 'lg' ? 'h-5 w-5 fill-current' : 'h-3.5 w-3.5 fill-current'} strokeWidth={0} />)}</span>
        <span className="absolute inset-0 flex overflow-hidden text-amber-400" style={{ width: `${pct}%` }}>
          {[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" className={cx('flex-shrink-0 fill-current', size === 'lg' ? 'h-5 w-5' : 'h-3.5 w-3.5')} strokeWidth={0} />)}
        </span>
      </span>
      <span className={cx('font-bold', tone, size === 'lg' ? 'text-lg' : 'text-xs')}>{Number(value).toFixed(1)}</span>
      {count !== undefined && <span className="text-xs text-gray-400">({count})</span>}
    </span>
  )
}

export const Avatar = ({ name = '?', size = 'md', className }) => {
  const initials = String(name).split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join('').toUpperCase() || '?'
  const sz = size === 'lg' ? 'h-14 w-14 text-lg' : size === 'sm' ? 'h-7 w-7 text-[11px]' : 'h-10 w-10 text-sm'
  return (
    <span className={cx('flex flex-shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#F41703] to-[#F97316] font-bold text-white', sz, className)}>
      {initials}
    </span>
  )
}

/* ------------------------------------------------------------------ */
/* Feedback states                                                     */
/* ------------------------------------------------------------------ */
export const Spinner = ({ className = 'h-12 w-12' }) => <div className={cx('animate-spin rounded-full border-b-2 border-red-600', className)} />

export const PageLoader = () => (
  <div className="flex h-64 items-center justify-center">
    <Spinner />
  </div>
)

export const ErrorBanner = ({ message, onRetry }) =>
  message ? (
    <div className="flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <span className="flex items-center gap-2"><Icon name="alert" />{message}</span>
      {onRetry && <button onClick={onRetry} className="font-semibold underline">Retry</button>}
    </div>
  ) : null

export const EmptyState = ({ icon = 'box', title, message, action, compact }) => (
  <div className={cx('flex flex-col items-center justify-center text-center', compact ? 'py-8' : 'py-14')}>
    <span className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-gray-100 text-gray-400">
      <Icon name={icon} className="h-6 w-6" />
    </span>
    <p className="font-semibold text-gray-800">{title}</p>
    {message && <p className="mt-1 max-w-sm text-sm text-gray-500">{message}</p>}
    {action && <div className="mt-4">{action}</div>}
  </div>
)

export const Alert = ({ level = 'info', children, onClick }) => {
  const styles = {
    danger: 'border-red-200 bg-red-50 text-red-700',
    warning: 'border-amber-200 bg-amber-50 text-amber-800',
    info: 'border-blue-200 bg-blue-50 text-blue-700',
    success: 'border-emerald-200 bg-emerald-50 text-emerald-700'
  }
  const icon = level === 'success' ? 'check' : level === 'info' ? 'info' : 'alert'
  const Tag = onClick ? 'button' : 'div'
  return (
    <Tag onClick={onClick} className={cx('flex w-full items-start gap-2 rounded-lg border px-3 py-2 text-left text-sm', styles[level], onClick && 'hover:brightness-95')}>
      <Icon name={icon} className="mt-0.5 h-4 w-4 flex-shrink-0" />
      <span className="flex-1">{children}</span>
    </Tag>
  )
}

/* ------------------------------------------------------------------ */
/* Toast (no provider needed)                                          */
/* ------------------------------------------------------------------ */
export const toast = (message, type = 'success') => {
  if (typeof document === 'undefined' || !message) return
  let host = document.getElementById('supplier-toast-host')
  if (!host) {
    host = document.createElement('div')
    host.id = 'supplier-toast-host'
    host.className = 'pointer-events-none fixed bottom-5 right-5 z-[1100] flex flex-col items-end gap-2'
    document.body.appendChild(host)
  }
  const el = document.createElement('div')
  const color = type === 'error' ? 'bg-red-600' : type === 'info' ? 'bg-gray-900' : 'bg-emerald-600'
  el.className = `pointer-events-auto max-w-sm rounded-lg px-4 py-3 text-sm font-medium text-white shadow-lg transition-all duration-300 ${color}`
  el.style.opacity = '0'
  el.style.transform = 'translateY(8px)'
  el.textContent = message
  host.appendChild(el)
  requestAnimationFrame(() => {
    el.style.opacity = '1'
    el.style.transform = 'none'
  })
  setTimeout(() => {
    el.style.opacity = '0'
    setTimeout(() => el.remove(), 300)
  }, type === 'error' ? 5000 : 3000)
}

/* ------------------------------------------------------------------ */
/* Modals                                                              */
/* ------------------------------------------------------------------ */
const MODAL_SIZES = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-4xl', xl: 'max-w-6xl' }

export const Modal = ({ open, title, subtitle, onClose, children, footer, size = 'md' }) => {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])
  if (!open) return null
  // Rendered on <body> so the backdrop covers the whole screen, above sticky bars and the sidebar
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/50 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" onMouseDown={(e) => e.target === e.currentTarget && onClose?.()}>
      <div className={cx('flex max-h-[90vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl', MODAL_SIZES[size])}>
        <div className="flex items-start justify-between border-b border-gray-200 px-6 py-4">
          <div>
            <h3 className="text-lg font-bold text-gray-900">{title}</h3>
            {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-600" aria-label="Close">
            <Icon name="close" className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-6 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

// Confirmation dialog with optional required reason (used for reject / archive / delete)
export const ConfirmModal = ({ open, title, message, confirmLabel = 'Confirm', tone = 'danger', reasonLabel, reasonRequired, onConfirm, onClose, busy }) => {
  const [reason, setReason] = useState('')
  useEffect(() => { if (open) setReason('') }, [open])
  return (
    <Modal
      open={open}
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button variant={tone} loading={busy} disabled={reasonRequired && !reason.trim()} onClick={() => onConfirm(reason.trim())}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {message && <div className="text-sm text-gray-600">{message}</div>}
      {reasonLabel && (
        <Field label={reasonLabel} required={reasonRequired} className="mt-4">
          <Textarea rows={3} value={reason} onChange={(e) => setReason(e.target.value)} autoFocus />
        </Field>
      )}
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Form controls                                                       */
/* ------------------------------------------------------------------ */
const CONTROL = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 outline-none transition placeholder:text-gray-400 focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15 disabled:bg-gray-50 disabled:text-gray-500'

/* ---------- Hover help (same as the supplier portal) ----------
   tip: { title, text, examples?, listTitle?, avoid? } */
const TIP_WIDTH = 320
const FieldTip = ({ tip, open, anchorRef }) => {
  const [pos, setPos] = useState(null)
  const cardRef = useRef(null)
  useLayoutEffect(() => {
    if (!open) return setPos(null)
    const place = () => {
      const a = anchorRef.current?.getBoundingClientRect()
      if (!a) return
      const h = cardRef.current?.offsetHeight || 220
      const width = Math.min(TIP_WIDTH, window.innerWidth - 24)
      const left = Math.max(12, Math.min(a.left, window.innerWidth - width - 12))
      const above = a.top - h - 10 >= 12
      setPos({ left, width, top: above ? a.top - h - 10 : a.bottom + 10 })
    }
    place()
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
    }
  }, [open, anchorRef])
  if (!open) return null
  return createPortal(
    <div
      ref={cardRef}
      role="tooltip"
      style={pos ? { left: pos.left, top: pos.top, width: pos.width } : { left: -9999, top: 0, width: TIP_WIDTH }}
      className="pointer-events-none fixed z-[1050] rounded-xl border border-gray-200 bg-white p-4 text-left normal-case tracking-normal shadow-xl ring-1 ring-black/5 animate-[fieldTipIn_140ms_ease-out]"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F41703]/10 text-[11px] font-bold text-[#F41703]">i</span>
        {tip.title}
      </p>
      <p className="mt-1.5 text-xs font-normal leading-relaxed text-gray-600">{tip.text}</p>
      {tip.examples?.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{tip.listTitle || 'Good examples'}</p>
          <ul className="mt-1 space-y-1">
            {tip.examples.map((ex) => (
              <li key={ex} className="flex items-start gap-1.5 text-xs font-normal text-gray-700">
                <Icon name="check" className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2.4} />
                <span>{ex}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {tip.avoid && (
        <p className="mt-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] font-normal leading-relaxed text-amber-800">
          <span className="font-semibold">Avoid:</span> {tip.avoid}
        </p>
      )}
    </div>,
    document.body
  )
}

const TipButton = ({ open, setOpen, label }) => (
  <button
    type="button"
    aria-label={label}
    onFocus={() => setOpen(true)}
    onBlur={() => setOpen(false)}
    onClick={(e) => { e.preventDefault(); setOpen(true) }}
    className={cx('flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-bold normal-case leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703]/40', open ? 'border-[#F41703] bg-[#F41703] text-white' : 'border-gray-300 text-gray-400 hover:border-[#F41703] hover:text-[#F41703]')}
  >
    i
  </button>
)

// A heading with hover help, e.g. a sub-section title
export const TipTitle = ({ tip, children, className }) => {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  return (
    <span
      ref={ref}
      className={cx('inline-flex w-fit cursor-help items-center gap-1.5', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && open && (e.stopPropagation(), setOpen(false))}
    >
      {children}
      <TipButton open={open} setOpen={setOpen} label={`About ${tip.title}`} />
      <FieldTip tip={tip} open={open} anchorRef={ref} />
    </span>
  )
}

export const Field = ({ label, required, hint, error, children, className, tip }) => {
  const [tipOpen, setTipOpen] = useState(false)
  const labelRef = useRef(null)
  return (
    <div className={className} onKeyDown={tip ? (e) => e.key === 'Escape' && tipOpen && (e.stopPropagation(), setTipOpen(false)) : undefined}>
      {label && (
        <label
          ref={labelRef}
          // The help opens only over the label, not the inputs or buttons below
          onMouseEnter={tip ? () => setTipOpen(true) : undefined}
          onMouseLeave={tip ? () => setTipOpen(false) : undefined}
          className={cx('mb-1 text-xs font-bold uppercase tracking-wide text-gray-500', tip ? 'flex w-fit cursor-help items-center gap-1.5' : 'block')}
        >
          <span>
            {label}
            {required && <span className="ml-0.5 text-[#F41703]">*</span>}
          </span>
          {tip && <TipButton open={tipOpen} setOpen={setTipOpen} label={`What to enter in ${typeof label === 'string' ? label : tip.title}`} />}
        </label>
      )}
      {children}
      {error ? <p className="mt-1 text-xs text-red-600">{error}</p> : hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
      {tip && <FieldTip tip={tip} open={tipOpen} anchorRef={labelRef} />}
    </div>
  )
}

export const Input = React.forwardRef(({ className, ...props }, ref) => <input ref={ref} className={cx(CONTROL, className)} {...props} />)
Input.displayName = 'Input'

export const Textarea = ({ className, rows = 3, ...props }) => <textarea rows={rows} className={cx(CONTROL, className)} {...props} />

// options: [{value,label}] or string[]
export const Select = ({ options = [], placeholder, className, children, ...props }) => (
  <select className={cx(CONTROL, 'pr-8', className)} {...props}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{o}</option> : <option key={o.value} value={o.value} disabled={o.disabled}>{o.label}</option>))}
    {children}
  </select>
)

export const Checkbox = ({ label, checked, onChange, disabled, hint }) => (
  <label className={cx('flex cursor-pointer items-start gap-2 text-sm text-gray-700', disabled && 'cursor-not-allowed opacity-60')}>
    <input type="checkbox" checked={!!checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} className="mt-0.5 h-4 w-4 rounded border-gray-300 text-[#F41703] focus:ring-[#F41703]" />
    <span>
      <span className="font-medium">{label}</span>
      {hint && <span className="block text-xs text-gray-400">{hint}</span>}
    </span>
  </label>
)

// Free-text chips (categories, products, markets...). Enter or comma adds a value.
// chips: show suggestions as one-click "+ name" buttons under the box (as on the supplier portal) instead of a dropdown
export const TagInput = ({ value = [], onChange, placeholder = 'Type and press Enter', suggestions = [], chips = false }) => {
  const [text, setText] = useState('')
  const listId = `tags-${React.useId().replace(/:/g, '')}`
  const add = (raw) => {
    const v = String(raw || '').trim().replace(/,$/, '')
    if (v && !value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v])
    setText('')
  }
  const remaining = chips ? suggestions.filter((s) => !value.some((x) => x.toLowerCase() === s.toLowerCase())) : []
  const box = (
    <div className="flex min-h-[42px] flex-wrap items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2 py-1.5 focus-within:border-[#F41703] focus-within:ring-2 focus-within:ring-[#F41703]/15">
      {value.map((t) => (
        <span key={t} className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-0.5 text-xs font-semibold text-red-700">
          {t}
          <button type="button" onClick={() => onChange(value.filter((x) => x !== t))} className="text-red-400 hover:text-red-700" aria-label={`Remove ${t}`}>×</button>
        </span>
      ))}
      <input
        list={suggestions.length && !chips ? listId : undefined}
        value={text}
        onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') { e.preventDefault(); add(text) }
          if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
        }}
        onBlur={() => text && add(text)}
        placeholder={value.length ? '' : placeholder}
        className="min-w-[120px] flex-1 border-0 bg-transparent px-1 py-0.5 text-sm outline-none"
      />
      {suggestions.length > 0 && !chips && (
        <datalist id={listId}>{suggestions.map((s) => <option key={s} value={s} />)}</datalist>
      )}
    </div>
  )
  if (!chips) return box
  return (
    <div>
      {box}
      {remaining.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {remaining.slice(0, 12).map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-[#F41703] hover:text-[#F41703]">
              + {s}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export const SearchInput = ({ value, onChange, placeholder = 'Search...', className }) => (
  <div className={cx('relative', className)}>
    <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name="search" /></span>
    <input value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} className={cx(CONTROL, 'pl-9')} />
  </div>
)

/* ------------------------------------------------------------------ */
/* Navigation / data display                                           */
/* ------------------------------------------------------------------ */
export const Tabs = ({ tabs, active, onChange }) => (
  <div className="overflow-x-auto border-b border-gray-200 [&::-webkit-scrollbar]:h-0">
    <nav className="-mb-px flex min-w-max gap-1">
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={cx(
            'flex items-center gap-2 whitespace-nowrap border-b-2 px-4 py-2.5 text-sm font-semibold transition-colors',
            active === t.key ? 'border-[#F41703] text-[#F41703]' : 'border-transparent text-gray-500 hover:border-gray-300 hover:text-gray-800'
          )}
        >
          {t.label}
          {t.count !== undefined && t.count !== null && (
            <span className={cx('rounded-full px-1.5 py-0.5 text-[10px] font-bold', active === t.key ? 'bg-red-50 text-[#F41703]' : 'bg-gray-100 text-gray-500')}>{t.count}</span>
          )}
          {t.alert && <span className="h-1.5 w-1.5 rounded-full bg-red-500" />}
        </button>
      ))}
    </nav>
  </div>
)

// Pill-style filter chips with counts
export const FilterChips = ({ options, value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {options.map((o) => (
      <button
        key={o.value}
        onClick={() => onChange(o.value)}
        className={cx(
          'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-semibold transition-colors',
          value === o.value ? 'border-[#F41703] bg-[#F41703] text-white' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'
        )}
      >
        {o.label}
        {o.count !== undefined && <span className={value === o.value ? 'text-white/80' : 'text-gray-400'}>{o.count}</span>}
      </button>
    ))}
  </div>
)

export const Pagination = ({ page, pages, total, limit, onChange }) => {
  if (!total) return null
  const from = (page - 1) * limit + 1
  const to = Math.min(page * limit, total)
  return (
    <div className="flex items-center justify-between border-t border-gray-100 px-6 py-3 text-sm text-gray-600">
      <span>Showing <b>{from}</b>–<b>{to}</b> of <b>{total}</b></span>
      <div className="flex items-center gap-2">
        <Button size="sm" variant="secondary" disabled={page <= 1} onClick={() => onChange(page - 1)}>Previous</Button>
        <span className="text-xs text-gray-500">Page {page} of {pages}</span>
        <Button size="sm" variant="secondary" disabled={page >= pages} onClick={() => onChange(page + 1)}>Next</Button>
      </div>
    </div>
  )
}

export const InfoGrid = ({ items, cols = 2 }) => (
  <dl className={cx('grid gap-x-6 gap-y-4', cols === 3 ? 'sm:grid-cols-3' : cols === 1 ? '' : 'sm:grid-cols-2')}>
    {items.filter(Boolean).map((it) => (
      <div key={it.label} className={it.full ? 'sm:col-span-full' : ''}>
        <dt className="text-xs font-semibold uppercase tracking-wide text-gray-400">{it.label}</dt>
        <dd className="mt-0.5 break-words text-sm text-gray-900">
          {it.value === undefined || it.value === null || it.value === '' || (Array.isArray(it.value) && !it.value.length) ? (
            <span className="text-gray-400">—</span>
          ) : Array.isArray(it.value) ? (
            <span className="flex flex-wrap gap-1">{it.value.map((v) => <Badge key={v}>{v}</Badge>)}</span>
          ) : (
            it.value
          )}
        </dd>
      </div>
    ))}
  </dl>
)

// Horizontal bar used in dashboards
export const ProgressRow = ({ label, value, total, color = 'bg-[#F41703]', right }) => {
  const pct = total > 0 ? Math.round((value / total) * 100) : 0
  return (
    <div>
      <div className="mb-1 flex justify-between text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="text-gray-500">{right ?? `${value} (${pct}%)`}</span>
      </div>
      <div className="h-2 w-full rounded-full bg-gray-100">
        <div className={cx('h-2 rounded-full transition-all', color)} style={{ width: `${pct}%` }} />
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Hooks                                                               */
/* ------------------------------------------------------------------ */
export const useDebounce = (value, delay = 350) => {
  const [v, setV] = useState(value)
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay)
    return () => clearTimeout(t)
  }, [value, delay])
  return v
}

// Permission flags for the suppliers module
export const useSupplierPerms = (user, can) => ({
  view: can(user, 'suppliers', 'view'),
  create: can(user, 'suppliers', 'create'),
  edit: can(user, 'suppliers', 'edit'),
  remove: can(user, 'suppliers', 'delete'),
  approve: can(user, 'suppliers', 'approve'),
  export: can(user, 'suppliers', 'export'),
  isMainAdmin: user?.role === 'main_admin'
})
