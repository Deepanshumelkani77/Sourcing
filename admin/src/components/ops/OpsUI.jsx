// Shared building blocks for the Orders and Containers pages
import React, { useEffect, useState, useCallback } from 'react'
import { createPortal } from 'react-dom'

export const BRAND = 'bg-gradient-to-r from-[#F41703] to-[#F97316]'
export const CONTROL = 'w-full rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition placeholder:text-gray-400 focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15 disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-500'
export const LABEL = 'mb-1.5 block text-xs font-semibold text-gray-600'

const PATHS = {
  plus: 'M12 4v16m8-8H4',
  search: 'M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z',
  close: 'M6 18L18 6M6 6l12 12',
  trash: 'M19 7l-.9 12.1A2 2 0 0116.1 21H7.9a2 2 0 01-2-1.9L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16',
  edit: 'M11 5H6a2 2 0 00-2 2v11a2 2 0 002 2h11a2 2 0 002-2v-5m-1.4-9.4a2 2 0 112.8 2.8L11.8 15H9v-2.8l8.6-8.6z',
  eye: 'M15 12a3 3 0 11-6 0 3 3 0 016 0zm-3-7C7.5 5 3.7 7.9 2.5 12c1.2 4.1 5 7 9.5 7s8.3-2.9 9.5-7C20.3 7.9 16.5 5 12 5z',
  check: 'M5 13l4 4L19 7',
  checkCircle: 'M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z',
  alert: 'M12 9v4m0 4h.01M10.3 3.9L1.8 18a2 2 0 001.7 3h17a2 2 0 001.7-3L13.7 3.9a2 2 0 00-3.4 0z',
  refresh: 'M4 4v5h.6m14.8 2A8 8 0 004.6 9M4.6 9H9m11 11v-5h-.6m0 0a8 8 0 01-15.4-2m15.4 2H15',
  bag: 'M16 11V7a4 4 0 00-8 0v4M5 9h14l1 12H4L5 9z',
  doc: 'M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.6a1 1 0 01.7.3l5.4 5.4a1 1 0 01.3.7V19a2 2 0 01-2 2z',
  flask: 'M9 3h6m-5 0v6L4.5 18.5A1.7 1.7 0 006 21h12a1.7 1.7 0 001.5-2.5L14 9V3',
  cog: 'M10.3 4.3c.4-1.8 3-1.8 3.4 0a1.7 1.7 0 002.6 1.1c1.5-1 3.3.8 2.4 2.4a1.7 1.7 0 001 2.5c1.8.4 1.8 3 0 3.4a1.7 1.7 0 00-1 2.6c.9 1.5-.9 3.3-2.4 2.4a1.7 1.7 0 00-2.6 1c-.4 1.8-3 1.8-3.4 0a1.7 1.7 0 00-2.5-1c-1.6.9-3.4-.9-2.5-2.4a1.7 1.7 0 00-1-2.6c-1.8-.4-1.8-3 0-3.4a1.7 1.7 0 001-2.5c-.9-1.6.9-3.4 2.5-2.5a1.7 1.7 0 002.5-1zM15 12a3 3 0 11-6 0 3 3 0 016 0z',
  shield: 'M9 12l2 2 4-4m5.6-4A12 12 0 0112 3a12 12 0 01-8.6 3A12 12 0 003 9c0 5.6 3.8 10.3 9 11.6 5.2-1.3 9-6 9-11.6 0-1-.1-2-.4-3z',
  box: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4',
  truck: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zm10 0a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.6a1 1 0 01.7.3l3.4 3.4a1 1 0 01.3.7V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1',
  ship: 'M3 17l2 4h14l2-4M5 17l1-6h12l1 6M9 11V5h6v6M12 2v3',
  anchor: 'M12 8a2 2 0 100-4 2 2 0 000 4zm0 0v13m0 0a8 8 0 01-8-8h3m5 8a8 8 0 008-8h-3M8 12h8',
  stamp: 'M5 21h14M7 17h10l1-4H6l1 4zm5-4V9m-3-3a3 3 0 116 0c0 1.3-.8 2-1.5 3h-3C9.8 8 9 7.3 9 6z',
  flag: 'M3 21V4m0 0h13l-2 4 2 4H3',
  clock: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  user: 'M16 7a4 4 0 11-8 0 4 4 0 018 0zM12 14a7 7 0 00-7 7h14a7 7 0 00-7-7z',
  users: 'M17 20h5v-2a3 3 0 00-5.4-1.8M17 20H7m10 0v-2c0-.7-.1-1.3-.4-1.8M7 20H2v-2a3 3 0 015.4-1.8M7 20v-2c0-.7.1-1.3.4-1.8m0 0a5 5 0 019.2 0M15 7a3 3 0 11-6 0 3 3 0 016 0z',
  factory: 'M2 21h20M4 21V10l6 4V10l6 4V6l4-2v17',
  pin: 'M17.7 16.7L13.4 21a2 2 0 01-2.8 0l-4.3-4.3a8 8 0 1111.4 0zM15 11a3 3 0 11-6 0 3 3 0 016 0z',
  calendar: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z',
  money: 'M12 8c-1.7 0-3 .9-3 2s1.3 2 3 2 3 .9 3 2-1.3 2-3 2m0-8c1.1 0 2.1.4 2.6 1M12 8V7m0 1v8m0 0v1m0-1c-1.1 0-2.1-.4-2.6-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z',
  link: 'M13.8 10.2a4 4 0 010 5.6l-3 3a4 4 0 01-5.6-5.6l1.5-1.5m3.5-1.5a4 4 0 010-5.6l3-3a4 4 0 015.6 5.6l-1.5 1.5',
  filter: 'M3 4h18l-7 8v6l-4 2v-8L3 4z',
  arrowRight: 'M14 5l7 7m0 0l-7 7m7-7H3',
  dots: 'M12 5h.01M12 12h.01M12 19h.01',
  upload: 'M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M16 8l-4-4m0 0L8 8m4-4v12',
  briefcase: "M20 7H4a2 2 0 00-2 2v10a2 2 0 002 2h16a2 2 0 002-2V9a2 2 0 00-2-2zM16 7V5a2 2 0 00-2-2h-4a2 2 0 00-2 2v2M2 13h20",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3z",
  image: "M4 16l4.6-4.6a2 2 0 012.8 0L16 16m-2-2l1.6-1.6a2 2 0 012.8 0L20 14M6 20h12a2 2 0 002-2V6a2 2 0 00-2-2H6a2 2 0 00-2 2v12a2 2 0 002 2zm8-12h.01",
  globe: "M12 21a9 9 0 100-18 9 9 0 000 18zm0 0c2.5-2.5 3.5-5.5 3.5-9S14.5 5.5 12 3m0 18c-2.5-2.5-3.5-5.5-3.5-9S9.5 5.5 12 3M3.5 9h17M3.5 15h17",
  note: 'M7 8h10M7 12h6m-9 8l4-4h10a2 2 0 002-2V6a2 2 0 00-2-2H4a2 2 0 00-2 2v14z'
}

export const Icon = ({ name, className = 'h-4 w-4', strokeWidth = 1.8 }) => (
  <svg className={className} fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" viewBox="0 0 24 24" aria-hidden="true">
    <path d={PATHS[name] || PATHS.dots} />
  </svg>
)

/* ---------- overlays ---------- */
const useLockScroll = () => {
  useEffect(() => {
    const prev = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => { document.body.style.overflow = prev }
  }, [])
}

const useEscape = (onClose) => {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose])
}

export const Modal = ({ title, subtitle, icon, onClose, footer, children, size = 'max-w-lg', closeOnBackdrop = true }) => {
  useLockScroll()
  useEscape(onClose)
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-sm"
      onMouseDown={(e) => closeOnBackdrop && e.target === e.currentTarget && onClose?.()}>
      <div role="dialog" aria-modal="true" aria-label={title} className={`flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl ${size}`}>
        {title && (
          <div className="flex items-start gap-3 border-b border-gray-100 px-6 py-4">
            {icon && <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl bg-red-50 text-[#F41703]"><Icon name={icon} className="h-5 w-5" /></span>}
            <div className="min-w-0 flex-1">
              <h2 className="text-lg font-bold text-gray-900">{title}</h2>
              {subtitle && <p className="truncate text-xs text-gray-500">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"><Icon name="close" className="h-5 w-5" /></button>
          </div>
        )}
        <div className="flex-1 overflow-y-auto">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50/80 px-6 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export const Drawer = ({ title, subtitle, onClose, actions, children }) => {
  useLockScroll()
  useEscape(onClose)
  const [open, setOpen] = useState(false)
  useEffect(() => { const t = requestAnimationFrame(() => setOpen(true)); return () => cancelAnimationFrame(t) }, [])
  return createPortal(
    <div className="fixed inset-0 z-[1000]">
      <div className={`absolute inset-0 bg-gray-900/30 backdrop-blur-[2px] transition-opacity duration-300 ${open ? 'opacity-100' : 'opacity-0'}`} onClick={onClose} />
      <aside role="dialog" aria-modal="true" aria-label={title}
        className={`absolute inset-y-0 right-0 flex w-full max-w-xl flex-col bg-white shadow-2xl transition-transform duration-300 ease-out ${open ? 'translate-x-0' : 'translate-x-full'}`}>
        <div className="flex items-start gap-3 border-b border-gray-100 px-6 py-4">
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-lg font-bold text-gray-900">{title}</h2>
            {subtitle && <div className="mt-1">{subtitle}</div>}
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-lg p-1.5 text-gray-400 transition hover:bg-gray-100 hover:text-gray-600"><Icon name="close" className="h-5 w-5" /></button>
        </div>
        <div className="flex-1 overflow-y-auto bg-gray-50/60 p-6">{children}</div>
        {actions && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-white px-6 py-3">{actions}</div>}
      </aside>
    </div>,
    document.body
  )
}

export const ConfirmDialog = ({ title, message, hint, confirmLabel = 'Delete', busy, onConfirm, onCancel }) => (
  <Modal onClose={() => !busy && onCancel()} size="max-w-md">
    <div className="p-6">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600"><Icon name="trash" className="h-6 w-6" /></span>
      <h2 className="mt-4 text-lg font-bold text-gray-900">{title}</h2>
      <p className="mt-1 text-sm text-gray-600">{message}</p>
      {hint && <p className="mt-2 text-xs text-gray-500">{hint}</p>}
    </div>
    <div className="flex justify-end gap-2 border-t border-gray-100 bg-gray-50 px-6 py-3">
      <Button variant="secondary" onClick={onCancel} disabled={busy}>Cancel</Button>
      <Button variant="danger" onClick={onConfirm} disabled={busy}>{busy ? 'Deleting…' : confirmLabel}</Button>
    </div>
  </Modal>
)

/* ---------- buttons ---------- */
export const Button = ({ variant = 'primary', icon, children, className = '', ...rest }) => {
  const styles = {
    primary: `${BRAND} text-white shadow-md shadow-orange-500/20 hover:shadow-lg hover:shadow-orange-500/30`,
    secondary: 'border border-gray-200 bg-white text-gray-700 hover:bg-gray-50',
    danger: 'bg-red-600 text-white hover:bg-red-700',
    ghost: 'text-gray-600 hover:bg-gray-100'
  }
  return (
    <button type="button" className={`inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60 ${styles[variant]} ${className}`} {...rest}>
      {icon && <Icon name={icon} />}
      {children}
    </button>
  )
}

export const IconButton = ({ icon, label, tone = 'default', ...rest }) => {
  const tones = {
    default: 'hover:border-[#F41703]/40 hover:text-[#F41703]',
    danger: 'hover:border-red-200 hover:bg-red-50 hover:text-red-600'
  }
  return (
    <button type="button" aria-label={label} title={label}
      className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-500 transition ${tones[tone]}`} {...rest}>
      <Icon name={icon} />
    </button>
  )
}

/* ---------- status ---------- */
// tone: neutral | early | active | warn | ship | done
const TONES = {
  neutral: { pill: 'bg-gray-100 text-gray-700 ring-gray-200', dot: 'bg-gray-400' },
  early: { pill: 'bg-sky-50 text-sky-700 ring-sky-200', dot: 'bg-sky-500' },
  active: { pill: 'bg-orange-50 text-orange-700 ring-orange-200', dot: 'bg-orange-500' },
  warn: { pill: 'bg-amber-50 text-amber-700 ring-amber-200', dot: 'bg-amber-500' },
  ship: { pill: 'bg-violet-50 text-violet-700 ring-violet-200', dot: 'bg-violet-500' },
  done: { pill: 'bg-emerald-50 text-emerald-700 ring-emerald-200', dot: 'bg-emerald-500' }
}

export const StatusPill = ({ label, tone = 'neutral', short }) => {
  const t = TONES[tone] || TONES.neutral
  return (
    <span title={label} className={`inline-flex max-w-full items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold ring-1 ${t.pill}`}>
      <span className={`h-1.5 w-1.5 flex-shrink-0 rounded-full ${t.dot}`} />
      <span className="truncate">{short || label}</span>
    </span>
  )
}

// Thin progress bar with "step x of y"
export const Progress = ({ index, total, done }) => {
  const pct = total > 1 ? Math.round((index / (total - 1)) * 100) : 0
  return (
    <div className="w-28">
      <div className="h-1.5 overflow-hidden rounded-full bg-gray-100">
        <div className={`h-full rounded-full ${done ? 'bg-emerald-500' : BRAND}`} style={{ width: `${Math.max(pct, 6)}%` }} />
      </div>
      <p className="mt-1 text-[10px] font-medium text-gray-400">Step {index + 1} of {total}</p>
    </div>
  )
}

// Vertical list of every status; past ones ticked, the chosen one highlighted
export const StatusStepper = ({ steps, current, value, onChange, disabled }) => {
  const currentIndex = steps.findIndex((s) => s.value === current)
  return (
    <ol className="relative space-y-1">
      {steps.map((s, i) => {
        const past = i < currentIndex
        const isCurrent = i === currentIndex
        const selected = s.value === value
        return (
          <li key={s.value}>
            <button type="button" disabled={disabled} onClick={() => onChange(s.value)} aria-pressed={selected}
              className={`group relative flex w-full items-center gap-3 rounded-xl border px-3 py-2.5 text-left transition ${
                selected ? 'border-[#F41703]/40 bg-red-50/60 ring-2 ring-[#F41703]/10' : 'border-transparent hover:bg-gray-50'
              }`}>
              <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${
                selected ? `${BRAND} text-white shadow-sm shadow-orange-500/30` : past ? 'bg-emerald-100 text-emerald-700' : isCurrent ? 'bg-gray-900 text-white' : 'bg-gray-100 text-gray-500'
              }`}>
                {past && !selected ? <Icon name="check" className="h-3.5 w-3.5" strokeWidth={3} /> : s.icon ? <Icon name={s.icon} className="h-3.5 w-3.5" /> : i + 1}
              </span>
              <span className="min-w-0 flex-1">
                <span className={`block truncate text-sm font-semibold ${selected ? 'text-[#F41703]' : 'text-gray-800'}`}>{s.label}</span>
                {s.hint && <span className="block truncate text-[11px] text-gray-400">{s.hint}</span>}
              </span>
              {isCurrent && <span className="rounded-full bg-gray-900 px-2 py-0.5 text-[10px] font-semibold text-white">Current</span>}
            </button>
          </li>
        )
      })}
    </ol>
  )
}

/* ---------- layout pieces ---------- */
export const PageHeader = ({ title, subtitle, actions }) => (
  <div className="flex flex-wrap items-end justify-between gap-4">
    <div>
      <h1 className="text-2xl font-bold text-gray-900">{title}</h1>
      {subtitle && <div className="mt-1 text-sm text-gray-500">{subtitle}</div>}
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
)

// Clickable stage cards along the pipeline
export const StagePipeline = ({ stages, counts, value, onChange, loading }) => (
  <div className="overflow-x-auto pb-1 [scrollbar-width:thin]">
    <div className="flex min-w-max gap-3 lg:grid lg:min-w-0" style={{ gridTemplateColumns: `repeat(${stages.length}, minmax(0, 1fr))` }}>
      {stages.map((s, i) => {
        const on = value === s.id
        return (
          <button key={s.id} type="button" onClick={() => onChange(s.id)} aria-pressed={on}
            className={`group relative w-40 flex-shrink-0 overflow-hidden rounded-2xl border p-4 text-left transition duration-200 hover:-translate-y-0.5 lg:w-auto ${
              on ? 'border-transparent bg-white shadow-lg shadow-orange-500/10 ring-2 ring-[#F41703]/60' : 'border-gray-100 bg-white shadow-sm hover:shadow-md'
            }`}>
            {on && <span className={`absolute inset-x-0 top-0 h-1 ${BRAND}`} />}
            <div className="flex items-center justify-between gap-2">
              <span className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${on ? `${BRAND} text-white` : i === 0 ? 'bg-gray-900 text-white' : 'bg-orange-50 text-[#F41703] group-hover:bg-orange-100'}`}>
                <Icon name={s.icon} className="h-[18px] w-[18px]" />
              </span>
              <span className="text-2xl font-bold tabular-nums text-gray-900">{loading && counts[s.id] == null ? '–' : counts[s.id] ?? 0}</span>
            </div>
            <p className={`mt-3 text-xs font-semibold leading-tight ${on ? 'text-[#F41703]' : 'text-gray-600'}`}>{s.label}</p>
          </button>
        )
      })}
    </div>
  </div>
)

export const Card = ({ title, icon, action, children, className = '' }) => (
  <section className={`rounded-2xl border border-gray-100 bg-white shadow-sm ${className}`}>
    {title && (
      <div className="flex items-center gap-2 border-b border-gray-100 px-5 py-3">
        {icon && <span className="text-[#F41703]"><Icon name={icon} /></span>}
        <h3 className="flex-1 text-sm font-bold text-gray-900">{title}</h3>
        {action}
      </div>
    )}
    <div className="p-5">{children}</div>
  </section>
)

export const InfoRow = ({ label, children }) => (
  <div className="flex items-start justify-between gap-4 py-1.5 text-sm">
    <span className="flex-shrink-0 text-gray-500">{label}</span>
    <span className="min-w-0 text-right font-medium text-gray-800 [overflow-wrap:anywhere]">{children || <span className="text-gray-300">—</span>}</span>
  </div>
)

export const EmptyState = ({ icon = 'box', title, text, children }) => (
  <div className="flex flex-col items-center px-6 py-16 text-center">
    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-red-50 text-[#F41703]"><Icon name={icon} className="h-7 w-7" /></span>
    <h3 className="mt-4 text-base font-semibold text-gray-900">{title}</h3>
    {text && <p className="mt-1 max-w-sm text-sm text-gray-500">{text}</p>}
    {children && <div className="mt-5 flex flex-wrap justify-center gap-2">{children}</div>}
  </div>
)

export const TableSkeleton = ({ rows = 6, cols = 7 }) => (
  <div className="divide-y divide-gray-100">
    {Array.from({ length: rows }).map((_, r) => (
      <div key={r} className="flex items-center gap-4 px-5 py-4">
        {Array.from({ length: cols }).map((__, c) => (
          <div key={c} className="h-4 flex-1 animate-pulse rounded bg-gray-100" style={{ maxWidth: c === 0 ? 110 : undefined }} />
        ))}
      </div>
    ))}
  </div>
)

export const ErrorBanner = ({ message, onRetry }) => (
  <div className="flex items-center gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
    <Icon name="alert" className="h-5 w-5 flex-shrink-0" />
    <span className="flex-1">{message}</span>
    {onRetry && <button type="button" onClick={onRetry} className="font-semibold underline">Retry</button>}
  </div>
)

/* ---------- notices ---------- */
export const useNotice = () => {
  const [notice, setNotice] = useState(null)
  useEffect(() => {
    if (!notice) return
    const t = setTimeout(() => setNotice(null), notice.type === 'error' ? 5000 : 3500)
    return () => clearTimeout(t)
  }, [notice])
  const notify = useCallback((text, type = 'success') => setNotice({ text, type, id: Date.now() }), [])
  const node = notice
    ? createPortal(
        <div key={notice.id} role={notice.type === 'error' ? 'alert' : 'status'}
          className={`fixed bottom-5 right-5 z-[1100] flex max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-lg ${notice.type === 'error' ? 'bg-red-600 text-white' : 'bg-white text-gray-800 ring-1 ring-gray-200'}`}>
          <span className={notice.type === 'error' ? '' : 'text-emerald-600'}><Icon name={notice.type === 'error' ? 'alert' : 'checkCircle'} className="mt-0.5 h-4 w-4" /></span>
          <span className="flex-1">{notice.text}</span>
          <button type="button" onClick={() => setNotice(null)} aria-label="Dismiss" className="opacity-60 hover:opacity-100"><Icon name="close" className="h-4 w-4" /></button>
        </div>,
        document.body
      )
    : null
  return [notify, node]
}

export const useDebounced = (value, delay = 300) => {
  const [v, setV] = useState(value)
  useEffect(() => { const t = setTimeout(() => setV(value), delay); return () => clearTimeout(t) }, [value, delay])
  return v
}

export const formatDate = (date, fallback = '—') => {
  if (!date) return fallback
  const d = new Date(date)
  return Number.isNaN(d.getTime()) ? fallback : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })
}

export const YEARS = Array.from({ length: 10 }, (_, i) => new Date().getFullYear() - i)
