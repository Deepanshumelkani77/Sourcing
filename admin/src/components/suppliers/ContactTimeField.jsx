import React from 'react'
import { CONTACT_TIME_ZONES, contactTimeNow, formatContactTime } from '../../utils/supplierConstants'
import { Input, Select, cx } from './ui'

// Common windows, filled in with one click (contact's local time)
const PRESETS = [
  { label: 'Morning', from: '09:00', to: '12:00' },
  { label: 'Afternoon', from: '13:00', to: '17:00' },
  { label: 'Evening', from: '18:00', to: '21:00' },
  { label: 'Office hours', from: '09:00', to: '18:00' }
]

/**
 * Preferred time to contact: a from–to window in the contact's own time zone.
 * value: { from: 'HH:MM', to: 'HH:MM', timeZone }
 */
const ContactTimeField = ({ value, onChange }) => {
  const t = { from: '', to: '', timeZone: 'Asia/Shanghai', ...(value || {}) }
  const set = (patch) => onChange({ ...t, ...patch })
  const now = contactTimeNow(t)

  return (
    <div className="space-y-2">
      <div className="grid gap-2 sm:grid-cols-[1fr_auto_1fr_1.4fr] sm:items-center">
        <Input type="time" value={t.from} onChange={(e) => set({ from: e.target.value })} aria-label="From" />
        <span className="hidden text-center text-sm text-gray-400 sm:block">to</span>
        <Input type="time" value={t.to} onChange={(e) => set({ to: e.target.value })} aria-label="To" />
        <Select value={t.timeZone} onChange={(e) => set({ timeZone: e.target.value })} options={CONTACT_TIME_ZONES} aria-label="Time zone" />
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        {PRESETS.map((p) => {
          const active = t.from === p.from && t.to === p.to
          return (
            <button key={p.label} type="button" onClick={() => set({ from: p.from, to: p.to })}
              className={cx('rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                active ? 'border-[#F41703] bg-red-50 text-[#F41703]' : 'border-gray-200 text-gray-600 hover:bg-gray-50')}>
              {p.label}
            </button>
          )
        })}
        {(t.from || t.to) && (
          <button type="button" onClick={() => set({ from: '', to: '' })} className="ml-1 text-xs font-medium text-gray-400 hover:text-red-600">Clear</button>
        )}
      </div>
      {now && (
        <p className="text-xs text-gray-500">
          {formatContactTime(t)} · it is <b className="text-gray-700">{now.local}</b> there now{' '}
          <span className={now.inWindow ? 'font-semibold text-emerald-600' : 'text-gray-400'}>{now.inWindow ? '· good time to call' : '· outside their preferred time'}</span>
        </p>
      )}
    </div>
  )
}

export default ContactTimeField
