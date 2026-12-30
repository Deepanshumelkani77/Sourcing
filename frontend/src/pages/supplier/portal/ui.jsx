import React, { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { tx, msg } from '../../../utils/portalText'

// Small UI kit for the supplier portal, styled to match the website.

export const cx = (...c) => c.filter(Boolean).join(' ')

export const CONTROL =
  'w-full rounded-lg border border-gray-200 bg-white px-3 py-2.5 text-sm text-gray-800 placeholder-gray-400 outline-none transition focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15 disabled:cursor-not-allowed disabled:bg-gray-50 disabled:text-gray-500'

export const Icon = ({ d, className = 'h-5 w-5', strokeWidth = 1.8 }) => (
  <svg className={className} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    {[].concat(d).map((p) => <path key={p} d={p} />)}
  </svg>
)

export const ICONS = {
  home: ['M3 11l9-8 9 8', 'M5 10v10h14V10'],
  building: ['M3 21h18', 'M5 21V5a2 2 0 0 1 2-2h6a2 2 0 0 1 2 2v16', 'M15 9h2a2 2 0 0 1 2 2v10', 'M9 7h2', 'M9 11h2', 'M9 15h2'],
  briefcase: ['M4 7h16v13H4z', 'M9 7V5a2 2 0 0 1 2-2h2a2 2 0 0 1 2 2v2', 'M4 13h16'],
  cog: ['M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z', 'M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1Z'],
  box: ['M21 8 12 3 3 8v8l9 5 9-5V8Z', 'M3 8l9 5 9-5', 'M12 13v8'],
  file: ['M14 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V9l-6-6Z', 'M14 3v6h6', 'M8 13h8', 'M8 17h5'],
  user: ['M20 21a8 8 0 1 0-16 0', 'M12 11a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z'],
  contact: ['M4 5h16a1 1 0 0 1 1 1v12a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V6a1 1 0 0 1 1-1Z', 'M9 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4Z', 'M6 16a3 3 0 0 1 6 0', 'M15 9h3', 'M15 13h2'],
  pin: ['M12 21s-7-6.2-7-11.5a7 7 0 1 1 14 0C19 14.8 12 21 12 21Z', 'M12 12a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5Z'],
  check: 'm5 13 4 4L19 7',
  plus: ['M12 5v14', 'M5 12h14'],
  trash: ['M3 6h18', 'M8 6V4h8v2', 'M6 6l1 14h10l1-14'],
  edit: ['M12 20h9', 'M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4Z'],
  upload: ['M12 16V4', 'm6 10 6-6 6 6', 'M4 20h16'],
  eye: ['M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z', 'M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z'],
  download: ['M12 4v12', 'm6 10 6 6 6-6', 'M4 20h16'],
  shield: ['M12 3l8 4v5c0 5-3.5 8.5-8 9-4.5-.5-8-4-8-9V7l8-4Z', 'm9 12 2 2 4-4'],
  lock: ['M6 11h12v10H6z', 'M8 11V7a4 4 0 0 1 8 0v4'],
  logout: ['M15 4h4v16h-4', 'M10 16l-4-4 4-4', 'M6 12h11'],
  arrow: ['M5 12h14', 'M13 6l6 6-6 6'],
  info: ['M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18Z', 'M12 16v-4', 'M12 8h.01'],
  send: ['M22 2 11 13', 'M22 2 15 22l-4-9-9-4 20-7Z'],
  phone: 'M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2Z',
  mail: ['M4 4h16v16H4z', 'm4 6 8 7 8-7'],
  star: 'm12 3 2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3Z',
  crown: ['M3 18h18', 'M4 15 3 6l5 4 4-6 4 6 5-4-1 9H4Z'],
  chart: ['M3 3v18h18', 'M7 15l4-4 3 3 5-6'],
  sparkle: ['M12 3v4', 'M12 17v4', 'M3 12h4', 'M17 12h4', 'm6 6 2.5 2.5', 'm15.5 15.5 2.5 2.5', 'm6 18 2.5-2.5', 'm15.5 8.5 2.5-2.5'],
  image: ['M4 5h16v14H4z', 'm4 16 5-5 4 4 3-3 4 4', 'M15 9h.01'],
  card: ['M3 6h18v12H3z', 'M3 10h18', 'M7 15h3'],
  refresh: ['M20 11a8 8 0 0 0-14.9-3', 'M4 4v4h4', 'M4 13a8 8 0 0 0 14.9 3', 'M20 20v-4h-4'],
  warehouse: ['M3 21V9l9-6 9 6v12', 'M7 21v-8h10v8', 'M7 17h10'],
  truck: ['M3 6h11v10H3z', 'M14 9h4l3 3v4h-7', 'M7 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z', 'M17 19a2 2 0 1 0 0-4 2 2 0 0 0 0 4z']
}

export const Button = ({ variant = 'primary', size = 'md', icon, loading, className, children, type = 'button', disabled, ...rest }) => {
  const variants = {
    primary: 'bg-[#F41703] text-white hover:bg-[#d10f02] shadow-sm',
    secondary: 'bg-white text-gray-700 ring-1 ring-gray-200 hover:bg-gray-50',
    ghost: 'text-gray-600 hover:bg-gray-100',
    danger: 'bg-white text-red-600 ring-1 ring-red-200 hover:bg-red-50',
    success: 'bg-emerald-600 text-white hover:bg-emerald-700 shadow-sm'
  }
  const sizes = { sm: 'px-3 py-1.5 text-xs', md: 'px-4 py-2.5 text-sm' }
  return (
    <button
      type={type}
      disabled={disabled || loading}
      className={cx('inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition disabled:cursor-not-allowed disabled:opacity-60', variants[variant], sizes[size], className)}
      {...rest}
    >
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon && <Icon d={ICONS[icon]} className="h-4 w-4" strokeWidth={2} />}
      {children}
    </button>
  )
}

// A title with an info icon; hovering the title (or focusing the icon) opens a help card
export const TipTitle = ({ tip, children, className }) => {
  const [open, setOpen] = useState(false)
  const ref = useRef(null)
  const tipId = `${useId()}-tip`
  return (
    <span
      ref={ref}
      className={cx('inline-flex w-fit cursor-help items-center gap-1.5', className)}
      onMouseEnter={() => setOpen(true)}
      onMouseLeave={() => setOpen(false)}
      onKeyDown={(e) => e.key === 'Escape' && open && (e.stopPropagation(), setOpen(false))}
    >
      {children}
      <button
        type="button"
        aria-label={tx('About {{feature}}', { feature: tx(tip.title) })}
        aria-describedby={open ? tipId : undefined}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={() => setOpen(true)}
        className={cx('flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-bold leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703]/40', open ? 'border-[#F41703] bg-[#F41703] text-white' : 'border-gray-300 text-gray-400 hover:border-[#F41703] hover:text-[#F41703]')}
      >
        i
      </button>
      <FieldTip tip={tip} open={open} anchorRef={ref} tipId={tipId} />
    </span>
  )
}

export const Card = ({ title, subtitle, actions, children, className, bodyClassName = 'p-5 sm:p-6', tip }) => (
  <section className={cx('rounded-2xl border border-gray-200 bg-white shadow-sm', className)}>
    {(title || actions) && (
      <header className="flex flex-col gap-3 border-b border-gray-100 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          {title && <h3 className="text-base font-semibold text-gray-900">{tip ? <TipTitle tip={tip}>{title}</TipTitle> : title}</h3>}
          {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </header>
    )}
    <div className={bodyClassName}>{children}</div>
  </section>
)

export const Badge = ({ className, children }) => (
  <span className={cx('inline-flex items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', className)}>{children}</span>
)

// Help card for a field: what to enter, good examples and what to avoid.
// Opens while the label is hovered, or when its info icon has keyboard focus.
const TIP_WIDTH = 320
const FieldTip = ({ tip, open, anchorRef, tipId }) => {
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
      setPos({ left, width, top: above ? a.top - h - 10 : a.bottom + 10, above })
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
      id={tipId}
      role="tooltip"
      style={pos ? { left: pos.left, top: pos.top, width: pos.width } : { left: -9999, top: 0, width: TIP_WIDTH }}
      className="pointer-events-none fixed z-[1050] rounded-xl border border-gray-200 bg-white p-4 text-left shadow-xl ring-1 ring-black/5 animate-[fieldTipIn_140ms_ease-out]"
    >
      <p className="flex items-center gap-2 text-sm font-semibold text-gray-900">
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#F41703]/10 text-[11px] font-bold text-[#F41703]">i</span>
        {tx(tip.title)}
      </p>
      <p className="mt-1.5 text-xs leading-relaxed text-gray-600">{tx(tip.text)}</p>
      {tip.examples?.length > 0 && (
        <div className="mt-3">
          <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">{tx(tip.listTitle || 'Good examples')}</p>
          <ul className="mt-1 space-y-1">
            {tip.examples.map((ex) => (
              <li key={ex} className="flex items-start gap-1.5 text-xs text-gray-700">
                <Icon d={ICONS.check} className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2.4} />
                <span>{tx(ex)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
      {tip.avoid && (
        <p className="mt-3 rounded-lg bg-amber-50 px-2.5 py-1.5 text-[11px] leading-relaxed text-amber-800">
          <span className="font-semibold">{tx('Avoid:')}</span> {tx(tip.avoid)}
        </p>
      )}
      {tip.plan && (
        <p className="mt-3 flex items-center gap-1.5 rounded-lg bg-indigo-50 px-2.5 py-1.5 text-[11px] font-semibold text-indigo-700">
          <Icon d={ICONS.star} className="h-3.5 w-3.5" strokeWidth={2.2} />
          {tx(tip.plan)}
        </p>
      )}
    </div>,
    document.body
  )
}

export const Field = ({ label, required, hint, error, children, className, locked, tip }) => {
  const id = useId()
  const tipId = `${id}-tip`
  const [tipOpen, setTipOpen] = useState(false)
  const labelRef = useRef(null)
  const child = React.isValidElement(children) && !children.props.id ? React.cloneElement(children, { id }) : children
  return (
    <div
      className={className}
      onKeyDown={tip ? (e) => e.key === 'Escape' && tipOpen && (e.stopPropagation(), setTipOpen(false)) : undefined}
    >
      {label && (
        <label
          ref={labelRef}
          htmlFor={id}
          // The help opens only over the label text and its info icon, not the inputs or buttons below
          onMouseEnter={tip ? () => setTipOpen(true) : undefined}
          onMouseLeave={tip ? () => setTipOpen(false) : undefined}
          className={cx('mb-1.5 flex items-center gap-1.5 text-sm font-medium text-gray-700', tip && 'w-fit cursor-help')}
        >
          {label}
          {required && <span className="text-[#F41703]">*</span>}
          {tip && (
            <button
              type="button"
              aria-label={tx('What to enter in {{field}}', { field: typeof label === 'string' ? label : tx(tip.title) })}
              aria-describedby={tipOpen ? tipId : undefined}
              onFocus={() => setTipOpen(true)}
              onBlur={() => setTipOpen(false)}
              onClick={(e) => { e.preventDefault(); setTipOpen(true) }}
              className={cx('flex h-4 w-4 items-center justify-center rounded-full border text-[10px] font-bold leading-none transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703]/40', tipOpen ? 'border-[#F41703] bg-[#F41703] text-white' : 'border-gray-300 text-gray-400 hover:border-[#F41703] hover:text-[#F41703]')}
            >
              i
            </button>
          )}
          {locked && (
            <span title={tx('Verified details can only be changed by our team')} className="inline-flex items-center gap-1 rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
              <Icon d={ICONS.lock} className="h-3 w-3" strokeWidth={2.2} /> {' '}{tx('Locked')}
            </span>
          )}
        </label>
      )}
      {child}
      {error ? <p role="alert" className="mt-1 text-xs font-medium text-red-600">{msg(error)}</p> : hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
      {tip && <FieldTip tip={tip} open={tipOpen} anchorRef={labelRef} tipId={tipId} />}
    </div>
  )
}

export const Input = React.forwardRef(({ className, ...props }, ref) => <input ref={ref} className={cx(CONTROL, className)} {...props} />)
Input.displayName = 'Input'

export const Textarea = ({ className, rows = 3, ...props }) => <textarea rows={rows} className={cx(CONTROL, 'resize-y', className)} {...props} />

export const Select = ({ options = [], placeholder, className, children, ...props }) => (
  <select className={cx(CONTROL, className)} {...props}>
    {placeholder !== undefined && <option value="">{placeholder}</option>}
    {options.map((o) => (typeof o === 'string' ? <option key={o} value={o}>{tx(o)}</option> : <option key={o.value} value={o.value} disabled={o.disabled}>{tx(o.label)}</option>))}
    {children}
  </select>
)

export const Toggle = ({ checked, onChange, label, hint, disabled }) => (
  <label className={cx('flex items-start gap-3', disabled ? 'opacity-60' : 'cursor-pointer')}>
    <button
      type="button"
      role="switch"
      aria-checked={!!checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cx('relative mt-0.5 inline-flex h-5 w-9 flex-shrink-0 rounded-full transition', checked ? 'bg-[#F41703]' : 'bg-gray-300')}
    >
      <span className={cx('absolute top-0.5 h-4 w-4 rounded-full bg-white shadow transition', checked ? 'left-[18px]' : 'left-0.5')} />
    </button>
    <span>
      <span className="block text-sm font-medium text-gray-800">{label}</span>
      {hint && <span className="block text-xs text-gray-500">{hint}</span>}
    </span>
  </label>
)

// Free-text chips with optional suggestions; Enter or comma adds a value
export const TagInput = ({ value = [], onChange, placeholder = tx('Type and press Enter'), suggestions = [], max = 30 }) => {
  const [text, setText] = useState('')
  const add = (raw) => {
    const typed = String(raw || '').trim().replace(/[,，]$/, '')
    // A suggestion typed in Chinese is saved under its usual English name
    const v = suggestions.find((s) => tx(s) === typed) || typed
    if (!v || value.length >= max) return
    if (!value.some((x) => x.toLowerCase() === v.toLowerCase())) onChange([...value, v])
    setText('')
  }
  const remaining = suggestions.filter((s) => !value.some((x) => x.toLowerCase() === s.toLowerCase()))
  return (
    <div>
      <div className="flex min-h-[44px] flex-wrap items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-2 py-1.5 focus-within:border-[#F41703] focus-within:ring-2 focus-within:ring-[#F41703]/15">
        {value.map((v) => (
          <span key={v} className="inline-flex items-center gap-1 rounded-md bg-red-50 px-2 py-1 text-xs font-medium text-red-700">
            {tx(v)}
            <button type="button" onClick={() => onChange(value.filter((x) => x !== v))} aria-label={tx('Remove {{name}}', { name: tx(v) })} className="text-red-400 hover:text-red-700">×</button>
          </span>
        ))}
        <input
          value={text}
          onChange={(e) => (/[,，]$/.test(e.target.value) ? add(e.target.value) : setText(e.target.value))}
          onKeyDown={(e) => {
            if (e.key === 'Enter') { e.preventDefault(); add(text) }
            if (e.key === 'Backspace' && !text && value.length) onChange(value.slice(0, -1))
          }}
          onBlur={() => text && add(text)}
          placeholder={value.length ? tx('Add another…') : placeholder}
          className="min-w-[140px] flex-1 border-none bg-transparent px-1 py-1 text-sm outline-none placeholder:text-gray-400"
        />
        <button
          type="button"
          onMouseDown={(e) => e.preventDefault()}
          onClick={() => add(text)}
          disabled={!text.trim() || value.length >= max}
          className="ml-auto inline-flex shrink-0 items-center gap-1 rounded-md bg-[#F41703] px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-[#d41402] disabled:cursor-not-allowed disabled:bg-gray-100 disabled:text-gray-400"
        >
          <span aria-hidden="true" className="text-sm leading-none">+</span> {tx('Add')}
        </button>
      </div>
      {remaining.length > 0 && (
        <div className="mt-2 flex flex-wrap items-center gap-1.5">
          <span className="mr-0.5 text-xs font-medium text-gray-400">{tx('Popular:')}</span>
          {remaining.slice(0, 12).map((s) => (
            <button key={s} type="button" onClick={() => add(s)} className="rounded-full border border-dashed border-gray-300 px-2.5 py-0.5 text-xs text-gray-500 hover:border-[#F41703] hover:text-[#F41703]">
              + {tx(s)}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

export const ChipSelect = ({ options, value = [], onChange }) => (
  <div className="flex flex-wrap gap-2">
    {options.map((o) => {
      const on = value.includes(o)
      return (
        <button
          key={o}
          type="button"
          aria-pressed={on}
          onClick={() => onChange(on ? value.filter((x) => x !== o) : [...value, o])}
          className={cx('rounded-lg px-3 py-1.5 text-xs font-semibold ring-1 transition', on ? 'bg-[#F41703] text-white ring-[#F41703]' : 'bg-white text-gray-600 ring-gray-200 hover:ring-gray-300')}
        >
          {o}
        </button>
      )
    })}
  </div>
)

export const Modal = ({ open, title, subtitle, onClose, children, footer, size = 'md' }) => {
  useEffect(() => {
    if (!open) return
    const onKey = (e) => e.key === 'Escape' && onClose()
    const original = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    window.addEventListener('keydown', onKey)
    return () => {
      document.body.style.overflow = original
      window.removeEventListener('keydown', onKey)
    }
  }, [open, onClose])
  if (!open) return null
  const widths = { sm: 'max-w-md', md: 'max-w-2xl', lg: 'max-w-3xl' }
  // Rendered on <body> so the backdrop always covers the whole screen
  return createPortal(
    <div className="fixed inset-0 z-[1000] flex items-center justify-center p-3" role="dialog" aria-modal="true">
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" onClick={onClose} />
      <div className={cx('relative flex max-h-[92vh] w-full flex-col overflow-hidden rounded-2xl bg-white shadow-2xl', widths[size])}>
        <div className="flex items-start justify-between gap-4 border-b border-gray-100 px-6 py-4">
          <div>
            <h3 className="text-lg font-semibold text-gray-900">{title}</h3>
            {subtitle && <p className="mt-0.5 text-sm text-gray-500">{subtitle}</p>}
          </div>
          <button onClick={onClose} aria-label={tx('Close')} className="rounded p-1 text-gray-400 hover:bg-gray-100 hover:text-gray-600">✕</button>
        </div>
        <div className="flex-1 overflow-y-auto px-6 py-5">{children}</div>
        {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-gray-100 bg-gray-50 px-6 py-3">{footer}</div>}
      </div>
    </div>,
    document.body
  )
}

export const ConfirmDialog = ({ open, title, message, confirmLabel = tx('Confirm'), tone = 'danger', busy, onConfirm, onClose }) => (
  <Modal
    open={open}
    title={title}
    size="sm"
    onClose={onClose}
    footer={
      <>
        <Button variant="secondary" onClick={onClose} disabled={busy}>{tx('Cancel')}</Button>
        <Button variant={tone === 'danger' ? 'primary' : tone} loading={busy} onClick={onConfirm}>{confirmLabel}</Button>
      </>
    }
  >
    <div className="text-sm text-gray-600">{message}</div>
  </Modal>
)

export const Spinner = ({ className = 'h-10 w-10' }) => <div className={cx('animate-spin rounded-full border-b-2 border-[#F41703]', className)} />

export const EmptyState = ({ icon = 'box', title, message, action }) => (
  <div className="flex flex-col items-center px-6 py-12 text-center">
    <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gray-100 text-gray-400">
      <Icon d={ICONS[icon]} className="h-7 w-7" />
    </span>
    <h4 className="mt-4 font-semibold text-gray-900">{title}</h4>
    {message && <p className="mt-1 max-w-sm text-sm text-gray-500">{message}</p>}
    {action && <div className="mt-5">{action}</div>}
  </div>
)

export const ErrorBanner = ({ message, onRetry }) =>
  message ? (
    <div role="alert" className="flex items-center justify-between gap-3 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">
      <span>{msg(message)}</span>
      {onRetry && <button onClick={onRetry} className="font-semibold underline">{tx('Try again')}</button>}
    </div>
  ) : null

// Sticky save bar shown while a form has unsaved changes
export const SaveBar = ({ dirty, saving, onSave, onReset }) =>
  dirty ? (
    <div className="sticky bottom-4 z-20 mt-6 flex flex-col items-center justify-between gap-3 rounded-xl border border-gray-200 bg-white/95 px-5 py-3 shadow-lg backdrop-blur sm:flex-row">
      <p className="flex items-center gap-2 text-sm font-medium text-gray-700">
        <span className="h-2 w-2 rounded-full bg-amber-500" /> {' '}{tx('You have unsaved changes')}
      </p>
      <div className="flex gap-2">
        <Button variant="secondary" onClick={onReset} disabled={saving}>{tx('Discard')}</Button>
        <Button icon="check" loading={saving} onClick={onSave}>{tx('Save changes')}</Button>
      </div>
    </div>
  ) : null

/* ---------------- toasts ---------------- */
let pushToast = null
export const toast = (message, type = 'success') => pushToast && pushToast({ id: Date.now() + Math.random(), message, type })

export const Toaster = () => {
  const [items, setItems] = useState([])
  useEffect(() => {
    pushToast = (t) => {
      setItems((list) => [...list, t])
      setTimeout(() => setItems((list) => list.filter((x) => x.id !== t.id)), 4000)
    }
    return () => { pushToast = null }
  }, [])
  return (
    <div className="pointer-events-none fixed bottom-5 right-5 z-[1100] flex flex-col gap-2" aria-live="polite">
      {items.map((t) => (
        <div
          key={t.id}
          className={cx(
            'pointer-events-auto flex max-w-sm items-start gap-2 rounded-xl px-4 py-3 text-sm font-medium shadow-xl',
            t.type === 'error' ? 'bg-red-600 text-white' : 'bg-gray-900 text-white'
          )}
        >
          <Icon d={t.type === 'error' ? ICONS.info : ICONS.check} className="mt-0.5 h-4 w-4 flex-shrink-0" strokeWidth={2.2} />
          {msg(t.message)}
        </div>
      ))}
    </div>
  )
}

/* Tracks a form against its saved values */
export const useForm = (initial) => {
  const [values, setValues] = useState(initial)
  const [saved, setSaved] = useState(initial)
  const dirty = JSON.stringify(values) !== JSON.stringify(saved)
  const set = (key, v) => setValues((s) => ({ ...s, [key]: v }))
  const setIn = (group, key, v) => setValues((s) => ({ ...s, [group]: { ...(s[group] || {}), [key]: v } }))
  const reset = () => setValues(saved)
  const commit = (next) => {
    setValues(next)
    setSaved(next)
  }
  return { values, saved, setValues, set, setIn, dirty, reset, commit }
}

/* ---------------- subscription plan helpers ---------------- */
const PLAN_BADGE = {
  free: 'bg-gray-100 text-gray-700 ring-gray-200',
  basic: 'bg-sky-50 text-sky-700 ring-sky-200',
  professional: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
  enterprise: 'bg-amber-50 text-amber-800 ring-amber-300'
}

export const PlanBadge = ({ plan, name, className }) => (
  <Badge className={cx(PLAN_BADGE[plan] || PLAN_BADGE.free, className)}>
    <Icon d={plan === 'enterprise' ? ICONS.crown : ICONS.star} className="h-3 w-3" strokeWidth={2.2} />
    {tx(name || 'Free Plan')}
  </Badge>
)

// "3 of 5 used" bar; turns amber near the limit and red at it
export const UsageMeter = ({ label, used, limit, hint }) => {
  const pct = limit > 0 ? Math.min(Math.round((used / limit) * 100), 100) : 100
  const tone = used >= limit ? 'bg-red-500' : pct >= 80 ? 'bg-amber-500' : 'bg-emerald-500'
  return (
    <div>
      <div className="flex items-baseline justify-between gap-2 text-sm">
        <span className="font-medium text-gray-700">{label}</span>
        <span className="text-gray-500"><b className="text-gray-900">{used}</b> / {limit > 0 ? limit : '—'}</span>
      </div>
      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100" role="progressbar" aria-valuenow={used} aria-valuemin={0} aria-valuemax={limit} aria-label={label}>
        <div className={cx('h-full rounded-full transition-all', limit > 0 ? tone : 'bg-gray-300')} style={{ width: `${limit > 0 ? pct : 100}%` }} />
      </div>
      {hint && <p className="mt-1 text-xs text-gray-400">{hint}</p>}
    </div>
  )
}

// Shown in place of a feature the current plan doesn't include
export const LockedFeature = ({ title, message, plan = 'Basic', onUpgrade, compact }) => (
  <div className={cx('flex rounded-xl border border-dashed border-indigo-200 bg-gradient-to-br from-indigo-50/70 to-white', compact ? 'items-center gap-3 px-4 py-3' : 'flex-col items-center px-6 py-10 text-center')}>
    <span className={cx('flex flex-shrink-0 items-center justify-center rounded-xl bg-white text-indigo-600 shadow-sm ring-1 ring-indigo-100', compact ? 'h-9 w-9' : 'h-12 w-12')}>
      <Icon d={ICONS.lock} className={compact ? 'h-4 w-4' : 'h-6 w-6'} />
    </span>
    <div className={cx(compact ? 'min-w-0 flex-1' : 'mt-4 max-w-md')}>
      <p className={cx('font-semibold text-gray-900', compact ? 'text-sm' : '')}>{title}</p>
      {message && <p className={cx('text-gray-600', compact ? 'text-xs' : 'mt-1 text-sm')}>{message}</p>}
      {!compact && <p className="mt-2 text-xs font-semibold uppercase tracking-wide text-indigo-600">{tx('Included from the {{plan}} plan', { plan: tx(plan) })}</p>}
    </div>
    {onUpgrade && (
      <Button size="sm" icon="star" onClick={onUpgrade} className={compact ? 'flex-shrink-0' : 'mt-5'}>
        {compact ? tx('Upgrade to {{plan}}', { plan: tx(plan) }) : tx('View plans')}
      </Button>
    )}
  </div>
)
