/*
 * Lead tools: transfer, follow-up scheduling / completion, bulk status,
 * pipeline board and follow-up agenda for the Leads page.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react'
import api from '../../config/axios'
import { Modal } from '../../components/ops/OpsUI'

/* ------------------------------------------------------------------ */
/* Icons                                                              */
/* ------------------------------------------------------------------ */
const P = {
  phone: ['M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z'],
  message: ['M21 11.5a8.38 8.38 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.38 8.38 0 0 1-3.8-.9L3 21l1.9-5.7a8.38 8.38 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.38 8.38 0 0 1 3.8-.9h.5a8.48 8.48 0 0 1 8 8v.5z'],
  mail: ['M4 4h16a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'm22 6-10 7L2 6'],
  users: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75'],
  pin: ['M20 10c0 6-8 12-8 12S4 16 4 10a8 8 0 0 1 16 0z', 'M12 7a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  clock: ['M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z', 'M12 7v5l3 2'],
  calendar: ['M5 4h14a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2z', 'M16 2v4M8 2v4M3 10h18'],
  check: ['m5 13 4 4L19 7'],
  x: ['M18 6 6 18M6 6l12 12'],
  arrow: ['M5 12h14M13 6l6 6-6 6'],
  alert: ['M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z', 'M12 9v4M12 17h.01'],
  eye: ['M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z', 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z'],
  search: ['M11 3a8 8 0 1 0 0 16 8 8 0 0 0 0-16z', 'm21 21-4.3-4.3'],
  refresh: ['M3 12a9 9 0 0 1 9-9 9.75 9.75 0 0 1 6.74 2.74L21 8M21 3v5h-5M21 12a9 9 0 0 1-9 9 9.75 9.75 0 0 1-6.74-2.74L3 16M8 16H3v5'],
  userPlus: ['M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2', 'M9 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8z', 'M19 8v6M22 11h-6'],
  inbox: ['M22 12h-6l-2 3h-4l-2-3H2', 'M5.45 5.11 2 12v6a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-6l-3.45-6.89A2 2 0 0 0 16.76 4H7.24a2 2 0 0 0-1.79 1.11z'],
  flag: ['M4 22V4M4 4h12l-2 4 2 4H4']
}
export const TIcon = ({ name, className = 'h-4 w-4', sw = 2 }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={sw} strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden="true">
    {(P[name] || []).map((d, i) => <path key={i} d={d} />)}
  </svg>
)

/* ------------------------------------------------------------------ */
/* Helpers                                                            */
/* ------------------------------------------------------------------ */
export const FOLLOWUP_TYPES = ['Call', 'WhatsApp', 'Email', 'Meeting', 'Visit', 'Other']
export const TYPE_META = {
  Call: { icon: 'phone', cls: 'bg-green-50 text-green-700' },
  WhatsApp: { icon: 'message', cls: 'bg-emerald-50 text-emerald-700' },
  Email: { icon: 'mail', cls: 'bg-blue-50 text-blue-700' },
  Meeting: { icon: 'users', cls: 'bg-purple-50 text-purple-700' },
  Visit: { icon: 'pin', cls: 'bg-indigo-50 text-indigo-700' },
  Other: { icon: 'clock', cls: 'bg-gray-100 text-gray-700' }
}
const OUTCOMES = [
  { v: 'Interested', cls: 'border-green-300 bg-green-50 text-green-800', status: 'Interested', next: true },
  { v: 'Quote Sent', cls: 'border-purple-300 bg-purple-50 text-purple-800', status: 'Quotation Sent', next: true },
  { v: 'Follow-up Later', cls: 'border-amber-300 bg-amber-50 text-amber-800', status: null, next: true },
  { v: 'No Response', cls: 'border-gray-300 bg-gray-50 text-gray-700', status: null, next: true },
  { v: 'Not Interested', cls: 'border-red-300 bg-red-50 text-red-700', status: 'Lost', next: false }
]
const TRANSFER_REASONS = ['Workload balancing', 'Territory / region change', 'Employee on leave', 'Product or language expertise', 'Customer request', 'Employee left the company']
const CLOSED = ['Won', 'Lost', 'Junk', 'Duplicate']

const personName = (p) => (p && typeof p === 'object' ? `${p.firstName || ''} ${p.lastName || ''}`.trim() || p.email || '' : '')
const idOf = (v) => (v && typeof v === 'object' ? v._id : v) || ''
const leadName = (l) => (l ? l.customerName || [l.firstName, l.lastName].filter(Boolean).join(' ') || 'Unnamed lead' : 'Lead')
const initials = (name) => (name || '?').split(' ').filter(Boolean).slice(0, 2).map((p) => p[0].toUpperCase()).join('') || '?'
const digits = (v) => String(v || '').replace(/\D/g, '')
const waNumber = (v) => {
  const d = digits(v).replace(/^0+/, '')
  return d.length === 10 ? `91${d}` : d
}
const pad = (n) => String(n).padStart(2, '0')
export const toLocalInput = (d) => {
  if (!d) return ''
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return ''
  return `${dt.getFullYear()}-${pad(dt.getMonth() + 1)}-${pad(dt.getDate())}T${pad(dt.getHours())}:${pad(dt.getMinutes())}`
}
export const dayDelta = (d) => {
  const a = new Date(d)
  a.setHours(0, 0, 0, 0)
  const b = new Date()
  b.setHours(0, 0, 0, 0)
  return Math.round((a - b) / 864e5)
}
export const fmtWhen = (d) => {
  if (!d) return ''
  const dt = new Date(d)
  const t = dt.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })
  const dd = dayDelta(d)
  if (dd === 0) return `Today, ${t}`
  if (dd === 1) return `Tomorrow, ${t}`
  if (dd === -1) return `Yesterday, ${t}`
  return `${dt.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}, ${t}`
}
const at = (days, h, m = 0) => {
  const d = new Date()
  d.setDate(d.getDate() + days)
  d.setHours(h, m, 0, 0)
  return d
}
const timePresets = () => {
  const now = new Date()
  const out = []
  if (now.getHours() < 16) out.push({ label: 'Today 5 PM', date: at(0, 17) })
  else out.push({ label: 'In 1 hour', date: new Date(Math.ceil((now.getTime() + 36e5) / 9e5) * 9e5) })
  out.push({ label: 'Tomorrow 11 AM', date: at(1, 11) })
  out.push({ label: 'In 3 days', date: at(3, 11) })
  const toMon = (8 - now.getDay()) % 7 || 7
  out.push({ label: 'Next Monday', date: at(toMon, 11) })
  return out
}
const errMsg = (e, fallback) => e?.response?.data?.message || e?.message || fallback

/* ------------------------------------------------------------------ */
/* Small UI                                                           */
/* ------------------------------------------------------------------ */
const LABEL = 'mb-1.5 block text-xs font-bold uppercase tracking-wide text-gray-500'
const INPUT = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-800 outline-none transition focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15'
const BTN = 'inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-60'
const BTN_PRIMARY = `${BTN} bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-md shadow-orange-500/20 hover:shadow-lg`
const BTN_SECONDARY = `${BTN} border border-gray-200 bg-white text-gray-700 hover:bg-gray-50`

export const Initials = ({ name, size = 'h-8 w-8 text-[11px]', muted = false }) => (
  <span className={`flex ${size} flex-shrink-0 items-center justify-center rounded-full font-bold ${muted ? 'bg-gray-200 text-gray-500' : 'bg-gradient-to-br from-[#F41703] to-[#F97316] text-white'}`}>{muted ? '?' : initials(name)}</span>
)

const FormError = ({ children }) =>
  children ? (
    <p role="alert" className="flex items-start gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700">
      <TIcon name="alert" className="mt-0.5 h-4 w-4 flex-shrink-0" /> {children}
    </p>
  ) : null

const Chip = ({ on, onClick, children, cls = '' }) => (
  <button type="button" onClick={onClick} aria-pressed={on}
    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition ${on ? 'border-[#F41703] bg-[#F41703] text-white shadow-sm' : `border-gray-200 bg-white text-gray-600 hover:border-[#F41703]/50 hover:text-[#F41703] ${cls}`}`}>
    {children}
  </button>
)

export const TypeChips = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-2">
    {FOLLOWUP_TYPES.map((t) => (
      <Chip key={t} on={value === t} onClick={() => onChange(t)}>
        <TIcon name={TYPE_META[t].icon} className="h-3.5 w-3.5" /> {t}
      </Chip>
    ))}
  </div>
)

export const WhenPicker = ({ value, onChange }) => {
  const presets = useMemo(timePresets, [])
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap gap-2">
        {presets.map((p) => (
          <Chip key={p.label} on={value === toLocalInput(p.date)} onClick={() => onChange(toLocalInput(p.date))}>
            {p.label}
          </Chip>
        ))}
      </div>
      <input type="datetime-local" value={value} min={toLocalInput(new Date())} onChange={(e) => onChange(e.target.value)} className={INPUT} aria-label="Date and time" />
      {value && <p className="text-xs text-gray-500">Scheduled for <b className="text-gray-700">{fmtWhen(value)}</b></p>}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Schedule / reschedule a follow-up                                  */
/* ------------------------------------------------------------------ */
export const ScheduleFollowUpModal = ({ lead, followUp = null, employees = [], onClose, onSaved }) => {
  const editing = !!followUp
  const [form, setForm] = useState(() => ({
    type: followUp?.type || 'Call',
    when: followUp ? toLocalInput(followUp.scheduledDate) : '',
    assignedTo: idOf(followUp?.assignedTo) || idOf(lead?.assignedTo) || '',
    notes: followUp?.notes || ''
  }))
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const set = (k, v) => { setForm((f) => ({ ...f, [k]: v })); setError('') }

  const submit = async () => {
    if (!form.when) return setError('Choose when the follow-up should happen.')
    const date = new Date(form.when)
    if (Number.isNaN(date.getTime())) return setError('The date and time are not valid.')
    if (date < new Date(Date.now() - 6e4)) return setError('Pick a time in the future.')
    setSaving(true)
    try {
      const body = { type: form.type, scheduledDate: date.toISOString(), notes: form.notes.trim(), assignedTo: form.assignedTo || undefined }
      if (editing) await api.put(`/api/crm/followups/${followUp._id}`, body)
      else await api.post('/api/crm/followups', { ...body, leadId: lead._id })
      onSaved?.(editing ? `Follow-up moved to ${fmtWhen(date)}.` : `Follow-up scheduled for ${fmtWhen(date)}.`)
      onClose()
    } catch (e) {
      setError(errMsg(e, 'Could not save the follow-up.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={editing ? 'Reschedule follow-up' : 'Schedule follow-up'}
      subtitle={`${leadName(lead || followUp?.leadId)}${(lead || followUp?.leadId)?.leadNumber ? ` · ${(lead || followUp?.leadId).leadNumber}` : ''}`}
      icon="calendar"
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="button" onClick={submit} disabled={saving} className={BTN_PRIMARY}>{saving ? 'Saving…' : editing ? 'Save new time' : 'Schedule follow-up'}</button>
      </>}
    >
      <div className="space-y-5 p-6">
        <div><span className={LABEL}>Type</span><TypeChips value={form.type} onChange={(v) => set('type', v)} /></div>
        <div><span className={LABEL}>When *</span><WhenPicker value={form.when} onChange={(v) => set('when', v)} /></div>
        <div>
          <label className={LABEL} htmlFor="fu-owner">Assigned to</label>
          <select id="fu-owner" value={form.assignedTo} onChange={(e) => set('assignedTo', e.target.value)} className={INPUT}>
            <option value="">Me</option>
            {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}{idOf(lead?.assignedTo) === e._id ? ' (lead owner)' : ''}</option>)}
          </select>
        </div>
        <div>
          <label className={LABEL} htmlFor="fu-notes">Agenda / notes</label>
          <textarea id="fu-notes" rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} className={INPUT} placeholder="e.g. Share revised quotation and confirm delivery timeline" />
        </div>
        <FormError>{error}</FormError>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Complete a follow-up                                               */
/* ------------------------------------------------------------------ */
export const CompleteFollowUpModal = ({ followUp, lead = null, onClose, onSaved }) => {
  const leadInfo = lead || (followUp.leadId && typeof followUp.leadId === 'object' ? followUp.leadId : null)
  const leadId = idOf(followUp.leadId) || lead?._id
  const [outcome, setOutcome] = useState('')
  const [notes, setNotes] = useState('')
  const [scheduleNext, setScheduleNext] = useState(true)
  const [nextWhen, setNextWhen] = useState('')
  const [nextType, setNextType] = useState(followUp.type || 'Call')
  const [updateStatus, setUpdateStatus] = useState(true)
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const meta = OUTCOMES.find((o) => o.v === outcome)
  const statusSuggestion = meta?.status && leadInfo && leadInfo.status !== meta.status && !CLOSED.includes(leadInfo.status) ? meta.status : null

  const pickOutcome = (v) => {
    setOutcome(v)
    setScheduleNext(OUTCOMES.find((o) => o.v === v)?.next ?? true)
    setError('')
  }

  const submit = async () => {
    if (!outcome) return setError('Choose the outcome of this follow-up.')
    let next
    if (scheduleNext) {
      if (!nextWhen) return setError('Choose when the next follow-up should happen, or turn it off.')
      next = new Date(nextWhen)
      if (next < new Date(Date.now() - 6e4)) return setError('The next follow-up must be in the future.')
    }
    setSaving(true)
    try {
      await api.put(`/api/crm/followups/${followUp._id}/complete`, {
        outcome,
        notes: notes.trim() || undefined,
        nextFollowUpDate: next ? next.toISOString() : undefined,
        nextType: next ? nextType : undefined
      })
      if (statusSuggestion && updateStatus && leadId) {
        await api.post('/api/crm/leads/bulk-status', { leadIds: [leadId], status: statusSuggestion }).catch(() => {})
      }
      onSaved?.(next ? `Follow-up completed. Next one on ${fmtWhen(next)}.` : 'Follow-up completed.')
      onClose()
    } catch (e) {
      setError(errMsg(e, 'Could not complete the follow-up.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title="Complete follow-up"
      subtitle={`${followUp.type} · ${fmtWhen(followUp.scheduledDate)}${leadInfo ? ` · ${leadName(leadInfo)}` : ''}`}
      icon="check"
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="button" onClick={submit} disabled={saving} className={`${BTN} bg-green-600 text-white hover:bg-green-700`}>{saving ? 'Saving…' : 'Mark as done'}</button>
      </>}
    >
      <div className="space-y-5 p-6">
        {followUp.notes && <p className="rounded-lg bg-gray-50 px-3 py-2 text-sm text-gray-600"><span className="font-semibold text-gray-500">Agenda:</span> {followUp.notes}</p>}
        <div>
          <span className={LABEL}>Outcome *</span>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {OUTCOMES.map((o) => (
              <button key={o.v} type="button" onClick={() => pickOutcome(o.v)} aria-pressed={outcome === o.v}
                className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${outcome === o.v ? `${o.cls} shadow-sm` : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300'}`}>
                {outcome === o.v && <TIcon name="check" className="-ml-1 mr-1 inline h-3.5 w-3.5" sw={3} />}{o.v}
              </button>
            ))}
          </div>
        </div>
        <div>
          <label className={LABEL} htmlFor="fu-done-notes">What happened?</label>
          <textarea id="fu-done-notes" rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} className={INPUT} placeholder="Summary of the conversation, objections, next steps…" />
        </div>
        {statusSuggestion && (
          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 px-4 py-3 text-sm">
            <input type="checkbox" checked={updateStatus} onChange={(e) => setUpdateStatus(e.target.checked)} className="h-4 w-4 accent-[#F41703]" />
            <span>Also change lead status from <b>{leadInfo.status}</b> to <b>{statusSuggestion}</b></span>
          </label>
        )}
        <div className="rounded-xl border border-gray-200">
          <label className="flex cursor-pointer items-center justify-between gap-3 px-4 py-3">
            <span>
              <span className="block text-sm font-semibold text-gray-800">Schedule the next follow-up</span>
              <span className="block text-xs text-gray-500">Keeps this lead moving, assigned to the same person</span>
            </span>
            <input type="checkbox" checked={scheduleNext} onChange={(e) => { setScheduleNext(e.target.checked); setError('') }} className="h-5 w-5 accent-[#F41703]" />
          </label>
          {scheduleNext && (
            <div className="space-y-4 border-t border-gray-100 px-4 py-4">
              <TypeChips value={nextType} onChange={setNextType} />
              <WhenPicker value={nextWhen} onChange={(v) => { setNextWhen(v); setError('') }} />
            </div>
          )}
        </div>
        <FormError>{error}</FormError>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Transfer one or many leads                                         */
/* ------------------------------------------------------------------ */
export const TransferLeadsModal = ({ leads, allLeads = [], employees = [], onClose, onDone }) => {
  const [toId, setToId] = useState('')
  const [reason, setReason] = useState('')
  const [moveFollowUps, setMoveFollowUps] = useState(true)
  const [q, setQ] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const single = leads.length === 1 ? leads[0] : null

  const workload = useMemo(() => {
    const m = {}
    allLeads.forEach((l) => {
      if (CLOSED.includes(l.status)) return
      const id = idOf(l.assignedTo)
      if (id) m[id] = (m[id] || 0) + 1
    })
    return m
  }, [allLeads])

  const fromSummary = useMemo(() => {
    const m = new Map()
    leads.forEach((l) => {
      const n = personName(l.assignedTo) || 'Unassigned'
      m.set(n, (m.get(n) || 0) + 1)
    })
    return [...m.entries()]
  }, [leads])

  // only owners that differ for a single lead
  const ownerIds = new Set(leads.map((l) => idOf(l.assignedTo)).filter(Boolean))
  const list = employees
    .filter((e) => !(single && ownerIds.has(e._id)))
    .filter((e) => !q.trim() || `${personName(e)} ${e.email || ''} ${e.department || ''}`.toLowerCase().includes(q.trim().toLowerCase()))
  const target = employees.find((e) => e._id === toId)
  const allAlreadyOwned = target && leads.every((l) => idOf(l.assignedTo) === target._id)

  const submit = async () => {
    if (!toId) return setError('Choose who should own the lead.')
    if (!reason.trim()) return setError('Give a short reason for the transfer — it is saved in the lead history.')
    if (allAlreadyOwned) return setError(`${personName(target)} already owns ${single ? 'this lead' : 'all of these leads'}.`)
    setSaving(true)
    try {
      const res = await api.post('/api/crm/leads/transfer', { leadIds: leads.map((l) => l._id), toId, reason: reason.trim(), moveFollowUps })
      const d = res.data?.data || {}
      const parts = [`${d.transferred ?? leads.length} lead${(d.transferred ?? leads.length) === 1 ? '' : 's'} transferred to ${personName(target)}`]
      if (d.movedFollowUps) parts.push(`${d.movedFollowUps} follow-up${d.movedFollowUps === 1 ? '' : 's'} moved`)
      if (d.skipped) parts.push(`${d.skipped} already owned by them`)
      onDone?.(parts.join(' · ') + '.')
      onClose()
    } catch (e) {
      setError(errMsg(e, 'Could not transfer the lead.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      title={single ? 'Transfer lead' : `Transfer ${leads.length} leads`}
      subtitle={single ? `${leadName(single)}${single.leadNumber ? ` · ${single.leadNumber}` : ''}` : 'Move ownership to another team member'}
      icon="users"
      size="max-w-2xl"
      onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="button" onClick={submit} disabled={saving} className={BTN_PRIMARY}>
          {saving ? 'Transferring…' : target ? `Transfer to ${personName(target).split(' ')[0]}` : 'Transfer'}
        </button>
      </>}
    >
      <div className="space-y-5 p-6">
        {/* from -> to */}
        <div className="flex items-center gap-3 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">From</p>
            {single ? (
              <div className="mt-1 flex items-center gap-2">
                <Initials name={personName(single.assignedTo)} muted={!single.assignedTo} />
                <span className="truncate text-sm font-semibold text-gray-800">{personName(single.assignedTo) || 'Unassigned'}</span>
              </div>
            ) : (
              <p className="mt-1 text-sm text-gray-700">{fromSummary.map(([n, c]) => `${c} from ${n}`).join(' · ')}</p>
            )}
          </div>
          <span className="flex h-8 w-8 flex-shrink-0 items-center justify-center rounded-full bg-white text-[#F41703] shadow-sm"><TIcon name="arrow" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold uppercase tracking-wider text-gray-400">To</p>
            <div className="mt-1 flex items-center gap-2">
              <Initials name={personName(target)} muted={!target} />
              <span className={`truncate text-sm font-semibold ${target ? 'text-gray-800' : 'text-gray-400'}`}>{target ? personName(target) : 'Choose below'}</span>
            </div>
          </div>
        </div>

        {/* people */}
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className={`${LABEL} mb-0`}>New owner *</span>
            <div className="relative w-48">
              <TIcon name="search" className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-gray-400" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search team" aria-label="Search team members" className="w-full rounded-lg border border-gray-200 py-1.5 pl-8 pr-2 text-xs outline-none focus:border-[#F41703]" />
            </div>
          </div>
          <div className="grid max-h-56 gap-2 overflow-y-auto pr-1 sm:grid-cols-2">
            {list.map((e) => {
              const on = toId === e._id
              const load = workload[e._id] || 0
              return (
                <button key={e._id} type="button" onClick={() => { setToId(e._id); setError('') }} aria-pressed={on}
                  className={`flex items-center gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition ${on ? 'border-[#F41703] bg-[#FFF5F2]' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
                  <Initials name={personName(e)} />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-semibold text-gray-900">{personName(e)}</span>
                    <span className="block truncate text-xs text-gray-500">{[e.department, e.role === 'employee' ? 'Employee' : e.role ? 'Admin' : ''].filter(Boolean).join(' · ') || e.email}</span>
                  </span>
                  <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[11px] font-bold ${load >= 25 ? 'bg-red-50 text-red-700' : load >= 10 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-600'}`} title="Open leads they own">
                    {load} open
                  </span>
                </button>
              )
            })}
            {list.length === 0 && <p className="col-span-full rounded-xl border border-dashed border-gray-300 py-6 text-center text-sm text-gray-500">No team members found.</p>}
          </div>
        </div>

        {/* reason */}
        <div>
          <label className={LABEL} htmlFor="tr-reason">Reason *</label>
          <div className="mb-2 flex flex-wrap gap-2">
            {TRANSFER_REASONS.map((r) => <Chip key={r} on={reason === r} onClick={() => { setReason(r); setError('') }}>{r}</Chip>)}
          </div>
          <input id="tr-reason" value={reason} onChange={(e) => { setReason(e.target.value); setError('') }} maxLength={300} className={INPUT} placeholder="Or type a reason" />
        </div>

        <label className="flex cursor-pointer items-start gap-3 rounded-xl border border-gray-200 px-4 py-3">
          <input type="checkbox" checked={moveFollowUps} onChange={(e) => setMoveFollowUps(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[#F41703]" />
          <span>
            <span className="block text-sm font-semibold text-gray-800">Move open follow-ups too</span>
            <span className="block text-xs text-gray-500">Scheduled follow-ups are reassigned to the new owner so nothing is missed. Completed ones stay as history.</span>
          </span>
        </label>
        <FormError>{error}</FormError>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Bulk status                                                        */
/* ------------------------------------------------------------------ */
export const BulkStatusModal = ({ count, statuses, statusColors = {}, onClose, onApply }) => {
  const [status, setStatus] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const submit = async () => {
    if (!status) return setError('Choose the new status.')
    setSaving(true)
    try {
      await onApply(status)
      onClose()
    } catch (e) {
      setError(errMsg(e, 'Could not update the leads.'))
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal title="Change status" subtitle={`${count} lead${count === 1 ? '' : 's'} selected`} icon="flag" onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="button" onClick={submit} disabled={saving} className={BTN_PRIMARY}>{saving ? 'Updating…' : status ? `Set to ${status}` : 'Update'}</button>
      </>}>
      <div className="space-y-4 p-6">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
          {statuses.map((s) => (
            <button key={s} type="button" onClick={() => { setStatus(s); setError('') }} aria-pressed={status === s}
              className={`rounded-xl border-2 px-3 py-2.5 text-sm font-semibold transition ${status === s ? 'border-[#F41703] bg-[#FFF5F2] text-[#F41703]' : 'border-gray-200 text-gray-700 hover:border-gray-300'}`}>
              <span className={`mr-2 inline-block h-2 w-2 rounded-full ring-2 ${statusColors[s] || 'bg-gray-200'}`} />{s}
            </button>
          ))}
        </div>
        {status === 'Won' && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Leads marked Won are turned into customers automatically.</p>}
        <p className="text-xs text-gray-500">The change is recorded in each lead’s activity timeline.</p>
        <FormError>{error}</FormError>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Ownership history (drawer)                                         */
/* ------------------------------------------------------------------ */
export const OwnershipHistory = ({ lead, refreshKey }) => {
  const [history, setHistory] = useState(null)
  useEffect(() => {
    let live = true
    api.get(`/api/crm/leads/${lead._id}`)
      .then((r) => live && setHistory(r.data?.data?.transferHistory || []))
      .catch(() => live && setHistory([]))
    return () => { live = false }
  }, [lead._id, refreshKey])

  const items = history && history.length
    ? [...history].sort((a, b) => new Date(b.date) - new Date(a.date))
    : lead.transferTo || lead.transferFrom
      ? [{ _id: 'legacy', from: lead.transferFrom, to: lead.transferTo || lead.assignedTo, reason: lead.transferReason, date: lead.transferDate }]
      : []

  return (
    <div>
      <div className="flex items-center gap-3">
        <Initials name={personName(lead.assignedTo)} muted={!lead.assignedTo} size="h-10 w-10 text-xs" />
        <div>
          <p className="text-sm font-bold text-gray-900">{personName(lead.assignedTo) || 'Unassigned'}</p>
          <p className="text-xs text-gray-500">Current owner{lead.assignedTo?.department ? ` · ${lead.assignedTo.department}` : ''}</p>
        </div>
      </div>
      {history === null ? (
        <div className="mt-4 h-10 animate-pulse rounded-lg bg-gray-100" />
      ) : items.length === 0 ? (
        <p className="mt-4 text-xs text-gray-500">This lead has never been transferred.</p>
      ) : (
        <ol className="relative mt-4 space-y-4 border-l-2 border-gray-100 pl-5">
          {items.map((h, i) => (
            <li key={h._id || i} className="relative">
              <span className="absolute -left-[27px] top-0.5 flex h-4 w-4 items-center justify-center rounded-full bg-purple-100 ring-4 ring-white"><span className="h-1.5 w-1.5 rounded-full bg-purple-600" /></span>
              <p className="text-sm text-gray-800">
                <b>{personName(h.from) || 'Unassigned'}</b> <span className="text-gray-400">→</span> <b>{personName(h.to) || '—'}</b>
              </p>
              <p className="text-xs text-gray-500">
                {h.date ? fmtWhen(h.date) : ''}{personName(h.by) ? ` · by ${personName(h.by)}` : ''}{h.movedFollowUps ? ` · ${h.movedFollowUps} follow-up${h.movedFollowUps === 1 ? '' : 's'} moved` : ''}
              </p>
              {h.reason && <p className="mt-1 inline-block rounded-md bg-gray-50 px-2 py-1 text-xs text-gray-600">{h.reason}</p>}
            </li>
          ))}
        </ol>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pipeline board                                                     */
/* ------------------------------------------------------------------ */
const BOARD = [
  { key: 'New', dot: '#3B82F6', prob: 5 },
  { key: 'Contacted', dot: '#EAB308', prob: 10 },
  { key: 'Follow-Up', dot: '#F59E0B', prob: 15 },
  { key: 'Interested', dot: '#06B6D4', prob: 25 },
  { key: 'Site Visit', dot: '#6366F1', prob: 35 },
  { key: 'Quotation Sent', dot: '#A855F7', prob: 50 },
  { key: 'Negotiation', dot: '#EC4899', prob: 70 },
  { key: 'Qualified', dot: '#22C55E', prob: 80 },
  { key: 'Won', dot: '#059669', prob: 100 },
  { key: 'Closed', label: 'Lost / closed', dot: '#9CA3AF', statuses: ['Lost', 'Junk', 'Duplicate'], drop: 'Lost', prob: 0 }
]
const RATING_DOT = { Hot: '#EF4444', Warm: '#F59E0B', Cold: '#38BDF8' }
const dueChip = (l) => {
  if (CLOSED.includes(l.status)) return null
  if (!l.followUpDate) return { text: 'No follow-up', cls: 'bg-gray-100 text-gray-500', icon: 'calendar' }
  const d = dayDelta(l.followUpDate)
  if (d < 0) return { text: `Overdue ${-d}d`, cls: 'bg-red-50 text-red-700 ring-1 ring-red-200', icon: 'alert' }
  if (d === 0) return { text: 'Today', cls: 'bg-amber-50 text-amber-800 ring-1 ring-amber-200', icon: 'clock' }
  if (d === 1) return { text: 'Tomorrow', cls: 'bg-blue-50 text-blue-700', icon: 'clock' }
  return { text: `In ${d}d`, cls: 'bg-gray-100 text-gray-600', icon: 'calendar' }
}
const money = (v) => {
  const n = Number(v) || 0
  if (!n) return ''
  if (n >= 1e7) return `₹${(n / 1e7).toFixed(1).replace(/\.0$/, '')}Cr`
  if (n >= 1e5) return `₹${(n / 1e5).toFixed(1).replace(/\.0$/, '')}L`
  if (n >= 1e3) return `₹${Math.round(n / 1e3)}K`
  return `₹${n}`
}
const probOf = (l, col) => (l.probabilityOfClosure != null && l.probabilityOfClosure !== '' ? Number(l.probabilityOfClosure) : col.prob)
const ageDays = (l) => (l.createdAt ? Math.max(0, -dayDelta(l.createdAt)) : null)

const BoardStat = ({ label, value, hint, tone = 'text-gray-900' }) => (
  <div className="min-w-0 px-4 py-3">
    <p className="truncate text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
    <p className={`text-xl font-extrabold tracking-tight ${tone}`}>{value}</p>
    {hint && <p className="truncate text-xs text-gray-400">{hint}</p>}
  </div>
)

export const PipelineBoard = ({ leads, canEdit, onOpen, onMove, onFollowUp, onStatus, onTransfer }) => {
  const [over, setOver] = useState(null)
  const [dragId, setDragId] = useState(null)
  const [sort, setSort] = useState('score')
  const [hideClosed, setHideClosed] = useState(false)
  const scrollRef = React.useRef(null)
  // scroll the board when a card is dragged near its left / right edge
  const edgeScroll = (e) => {
    const el = scrollRef.current
    if (!el || !dragId) return
    const r = el.getBoundingClientRect()
    const zone = 90
    if (e.clientX > r.right - zone) el.scrollLeft += Math.ceil((e.clientX - (r.right - zone)) / 4)
    else if (e.clientX < r.left + zone) el.scrollLeft -= Math.ceil((r.left + zone - e.clientX) / 4)
  }

  const sorters = {
    score: (a, b) => (b.leadScore ?? 0) - (a.leadScore ?? 0),
    value: (a, b) => (Number(b.expectedOrderValue) || 0) - (Number(a.expectedOrderValue) || 0),
    due: (a, b) => (a.followUpDate ? new Date(a.followUpDate) : Infinity) - (b.followUpDate ? new Date(b.followUpDate) : Infinity),
    newest: (a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)
  }
  const cols = BOARD.filter((c) => !(hideClosed && c.key === 'Closed')).map((c) => {
    const st = c.statuses || [c.key]
    const items = leads.filter((l) => st.includes(l.status)).sort(sorters[sort])
    const value = items.reduce((s, l) => s + (Number(l.expectedOrderValue) || 0), 0)
    const weighted = items.reduce((s, l) => s + ((Number(l.expectedOrderValue) || 0) * probOf(l, c)) / 100, 0)
    return { ...c, items, value, weighted }
  })

  const open = leads.filter((l) => !CLOSED.includes(l.status))
  const openValue = open.reduce((s, l) => s + (Number(l.expectedOrderValue) || 0), 0)
  const weightedTotal = cols.filter((c) => c.key !== 'Won' && c.key !== 'Closed').reduce((s, c) => s + c.weighted, 0)
  const won = leads.filter((l) => l.status === 'Won').length
  const lost = leads.filter((l) => l.status === 'Lost').length
  const winRate = won + lost ? Math.round((won / (won + lost)) * 100) : null
  const stuck = open.filter((l) => l.followUpDate && dayDelta(l.followUpDate) < 0).length
  const maxCount = Math.max(1, ...cols.map((c) => c.items.length))

  const drop = (col) => (e) => {
    e.preventDefault()
    setOver(null)
    const id = e.dataTransfer.getData('text/plain') || dragId
    setDragId(null)
    const lead = leads.find((l) => l._id === id)
    if (!lead || (col.statuses || [col.key]).includes(lead.status)) return
    onMove(lead, col.drop || col.key)
  }
  const dragLead = dragId ? leads.find((l) => l._id === dragId) : null

  return (
    <div className="space-y-4">
      {/* summary */}
      <div className="grid grid-cols-2 divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm sm:grid-cols-3 lg:grid-cols-5 lg:divide-x">
        <BoardStat label="Open leads" value={open.length} hint={`${leads.length} in view`} />
        <BoardStat label="Pipeline value" value={money(openValue) || '₹0'} hint="Expected order value, open leads" />
        <BoardStat label="Weighted forecast" value={money(weightedTotal) || '₹0'} hint="Value × chance of closing" tone="text-[#F41703]" />
        <BoardStat label="Win rate" value={winRate === null ? '—' : `${winRate}%`} hint={`${won} won · ${lost} lost`} tone={winRate !== null && winRate >= 50 ? 'text-emerald-600' : 'text-gray-900'} />
        <BoardStat label="Overdue follow-ups" value={stuck} hint={stuck ? 'Open leads needing action' : 'All on track'} tone={stuck ? 'text-red-600' : 'text-emerald-600'} />
      </div>

      {/* stage funnel */}
      <div className="hidden overflow-hidden rounded-full bg-gray-100 sm:flex" aria-hidden="true" style={{ height: 6 }}>
        {cols.filter((c) => c.items.length).map((c) => <span key={c.key} title={`${c.label || c.key}: ${c.items.length}`} style={{ flexGrow: c.items.length, background: c.dot }} />)}
      </div>

      {/* toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-sm text-gray-500">
          <span>Sort cards by</span>
          <div className="inline-flex rounded-lg bg-gray-100 p-0.5" role="group" aria-label="Sort cards">
            {[['score', 'Score'], ['value', 'Value'], ['due', 'Follow-up'], ['newest', 'Newest']].map(([k, l]) => (
              <button key={k} type="button" onClick={() => setSort(k)} aria-pressed={sort === k}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold transition ${sort === k ? 'bg-white text-[#F41703] shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>{l}</button>
            ))}
          </div>
        </div>
        <label className="flex cursor-pointer items-center gap-2 text-sm text-gray-600">
          <input type="checkbox" checked={hideClosed} onChange={(e) => setHideClosed(e.target.checked)} className="h-4 w-4 accent-[#F41703]" />
          Hide lost / closed
        </label>
      </div>

      {/* board */}
      <div ref={scrollRef} onDragOver={edgeScroll} className="overflow-x-auto pb-3" data-board-scroll>
        <div className="flex min-w-max gap-3">
          {cols.map((c) => {
            const isOver = over === c.key
            const canDropHere = dragLead && !(c.statuses || [c.key]).includes(dragLead.status)
            return (
              <section key={c.key}
                onDragOver={canEdit ? (e) => { e.preventDefault(); if (over !== c.key) setOver(c.key) } : undefined}
                onDragLeave={canEdit ? (e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(null) } : undefined}
                onDrop={canEdit ? drop(c) : undefined}
                className={`flex w-[272px] flex-shrink-0 flex-col overflow-hidden rounded-2xl border bg-gray-50/70 transition ${isOver && canDropHere ? 'border-transparent ring-2 ring-offset-2' : 'border-gray-200'}`}
                style={isOver && canDropHere ? { '--tw-ring-color': c.dot } : undefined}
                aria-label={`${c.label || c.key} column`}>
                <header className="border-b border-gray-200/80 bg-white px-3 pb-2.5 pt-3" style={{ boxShadow: `inset 0 3px 0 ${c.dot}` }}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="flex min-w-0 items-center gap-2">
                      <span className="h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: c.dot }} />
                      <span className="truncate text-sm font-bold text-gray-900">{c.label || c.key}</span>
                    </span>
                    <span className="rounded-full px-2 py-0.5 text-xs font-bold" style={{ background: `${c.dot}1A`, color: c.dot }}>{c.items.length}</span>
                  </div>
                  <div className="mt-2 flex items-center justify-between text-[11px] text-gray-500">
                    <span>{c.value ? <><b className="text-gray-700">{money(c.value)}</b>{c.key !== 'Won' && c.key !== 'Closed' ? ` · ${c.prob}% chance` : ''}</> : 'No value set'}</span>
                    <span>{Math.round((c.items.length / Math.max(1, leads.length)) * 100)}%</span>
                  </div>
                  <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-gray-100">
                    <div className="h-full rounded-full transition-all" style={{ width: `${(c.items.length / maxCount) * 100}%`, background: c.dot }} />
                  </div>
                </header>

                <div className={`relative flex max-h-[64vh] min-h-[160px] flex-col gap-2.5 overflow-y-auto p-2.5 ${isOver && canDropHere ? 'bg-white/70' : ''}`}>
                  {isOver && canDropHere && (
                    <div className="rounded-xl border-2 border-dashed px-3 py-3 text-center text-xs font-semibold" style={{ borderColor: c.dot, color: c.dot }}>
                      Move {leadName(dragLead)} to {c.drop || c.key}
                    </div>
                  )}
                  {c.items.slice(0, 60).map((l) => {
                    const due = dueChip(l)
                    const owner = personName(l.assignedTo)
                    const score = l.leadScore ?? 0
                    const age = ageDays(l)
                    return (
                      <article key={l._id} draggable={canEdit}
                        onDragStart={(e) => { e.dataTransfer.setData('text/plain', l._id); e.dataTransfer.effectAllowed = 'move'; setDragId(l._id) }}
                        onDragEnd={() => { setDragId(null); setOver(null) }}
                        onClick={() => onOpen(l)} onKeyDown={(e) => e.key === 'Enter' && e.target === e.currentTarget && onOpen(l)} tabIndex={0}
                        className={`group relative cursor-pointer rounded-xl border border-gray-200 bg-white p-3 shadow-sm transition duration-200 hover:-translate-y-0.5 hover:border-gray-300 hover:shadow-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[#F41703] ${canEdit ? 'active:cursor-grabbing' : ''} ${dragId === l._id ? 'rotate-1 opacity-40' : ''}`}>
                        <span className="absolute inset-y-3 left-0 w-[3px] rounded-r-full" style={{ background: c.dot }} aria-hidden="true" />
                        <div className="flex items-start gap-2.5">
                          <span className="relative flex-shrink-0">
                            <Initials name={leadName(l)} size="h-9 w-9 text-[11px]" />
                            {l.leadRating && <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full ring-2 ring-white" style={{ background: RATING_DOT[l.leadRating] || '#9CA3AF' }} title={`${l.leadRating} lead`} />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-sm font-bold text-gray-900">{leadName(l)}</p>
                            <p className="truncate text-xs text-gray-500">{l.companyName || l.leadNumber || '—'}</p>
                          </div>
                          <span className={`flex h-7 min-w-[28px] flex-shrink-0 items-center justify-center rounded-lg px-1 text-[11px] font-extrabold ${score >= 80 ? 'bg-red-50 text-red-600' : score >= 60 ? 'bg-orange-50 text-orange-600' : score >= 40 ? 'bg-amber-50 text-amber-700' : 'bg-gray-100 text-gray-500'}`} title="Lead score">{score}</span>
                        </div>

                        {(l.productRequirement || l.productInterest) && (
                          <p className="mt-2 line-clamp-2 rounded-lg bg-gray-50 px-2 py-1.5 text-xs leading-snug text-gray-600">{l.productRequirement || l.productInterest}</p>
                        )}

                        <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[10px] font-semibold text-gray-500">
                          {l.leadNumber && l.companyName && <span>{l.leadNumber}</span>}
                          {l.source && <span className="rounded bg-gray-100 px-1.5 py-0.5">{l.source}</span>}
                          {c.key === 'Closed' && <span className="rounded bg-gray-100 px-1.5 py-0.5">{l.status}</span>}
                          {age !== null && age >= 1 && <span title="Days since the lead came in">{age}d old</span>}
                        </div>

                        <div className="mt-2.5 flex items-center justify-between gap-2 border-t border-gray-100 pt-2.5">
                          {due ? (
                            <span className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${due.cls}`}><TIcon name={due.icon} className="h-3 w-3" />{due.text}</span>
                          ) : <span className="text-[10px] font-semibold text-gray-400">{l.status === 'Won' ? 'Converted' : 'Closed'}</span>}
                          <span className="flex items-center gap-1.5">
                            {l.expectedOrderValue ? <span className="text-xs font-bold text-gray-800">{money(l.expectedOrderValue)}</span> : null}
                            <span title={owner ? `Owner: ${owner}` : 'Unassigned'}><Initials name={owner} muted={!owner} size="h-6 w-6 text-[9px]" /></span>
                          </span>
                        </div>

                        {/* hover quick actions */}
                        {(onFollowUp || onStatus || onTransfer) && (
                          <div className="pointer-events-none absolute right-2 top-2 flex gap-1 rounded-lg bg-white/95 p-0.5 opacity-0 shadow-md ring-1 ring-gray-200 transition group-hover:pointer-events-auto group-hover:opacity-100 group-focus-within:pointer-events-auto group-focus-within:opacity-100" onClick={(e) => e.stopPropagation()}>
                            {onFollowUp && !CLOSED.includes(l.status) && <button type="button" onClick={() => onFollowUp(l)} title="Schedule follow-up" aria-label="Schedule follow-up" className="rounded-md p-1.5 text-[#F41703] hover:bg-orange-50"><TIcon name="calendar" className="h-3.5 w-3.5" /></button>}
                            {onStatus && <button type="button" onClick={() => onStatus(l)} title="Change status" aria-label="Change status" className="rounded-md p-1.5 text-emerald-600 hover:bg-emerald-50"><TIcon name="check" className="h-3.5 w-3.5" sw={2.5} /></button>}
                            {onTransfer && <button type="button" onClick={() => onTransfer(l)} title="Transfer" aria-label="Transfer lead" className="rounded-md p-1.5 text-purple-600 hover:bg-purple-50"><TIcon name="userPlus" className="h-3.5 w-3.5" /></button>}
                          </div>
                        )}
                      </article>
                    )
                  })}
                  {c.items.length > 60 && <p className="px-1 py-1 text-center text-[11px] text-gray-400">+{c.items.length - 60} more — use filters to narrow</p>}
                  {c.items.length === 0 && !(isOver && canDropHere) && (
                    <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 px-2 py-8 text-center">
                      <span className="mb-2 flex h-9 w-9 items-center justify-center rounded-full bg-white text-gray-300 shadow-sm"><TIcon name="inbox" className="h-4 w-4" /></span>
                      <p className="text-xs text-gray-400">{canEdit ? 'Drag a lead here' : 'No leads'}</p>
                    </div>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      </div>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Follow-up agenda                                                   */
/* ------------------------------------------------------------------ */
const GROUPS = [
  { key: 'overdue', label: 'Overdue', tone: 'text-red-700', dot: 'bg-red-500', test: (d) => d < 0 },
  { key: 'today', label: 'Today', tone: 'text-amber-700', dot: 'bg-amber-500', test: (d) => d === 0 },
  { key: 'tomorrow', label: 'Tomorrow', tone: 'text-blue-700', dot: 'bg-blue-500', test: (d) => d === 1 },
  { key: 'week', label: 'Next 7 days', tone: 'text-gray-700', dot: 'bg-gray-400', test: (d) => d > 1 && d <= 7 },
  { key: 'later', label: 'Later', tone: 'text-gray-500', dot: 'bg-gray-300', test: (d) => d > 7 }
]

export const FollowUpAgenda = ({ user, isManager, leads = [], employees = [], canEdit, onOpenLead, notify, onChanged, hideSummary = false }) => {
  const myId = user?._id || user?.id
  const [scope, setScope] = useState(isManager ? 'all' : 'mine')
  const [person, setPerson] = useState('')
  const [type, setType] = useState('')
  const [q, setQ] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [completing, setCompleting] = useState(null)
  const [rescheduling, setRescheduling] = useState(null)

  const leadMap = useMemo(() => new Map(leads.map((l) => [l._id, l])), [leads])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const params = { status: 'Scheduled' }
      if (scope === 'mine' && myId) params.assignedTo = myId
      else if (scope === 'person' && person) params.assignedTo = person
      const res = await api.get('/api/crm/followups', { params })
      setItems((res.data?.data || []).filter((f) => f.leadId || f.customerId))
      setError('')
    } catch (e) {
      setError(errMsg(e, 'Could not load follow-ups.'))
    } finally {
      setLoading(false)
    }
  }, [scope, person, myId])

  useEffect(() => { load() }, [load])

  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return items
      .map((f) => ({ ...f, lead: leadMap.get(idOf(f.leadId)) || (f.leadId && typeof f.leadId === 'object' ? f.leadId : null) || (f.customerId && typeof f.customerId === 'object' ? f.customerId : null) }))
      .filter((f) => !type || f.type === type)
      .filter((f) => !s || [leadName(f.lead), f.lead?.leadNumber, f.lead?.companyName, f.notes, personName(f.assignedTo)].filter(Boolean).join(' ').toLowerCase().includes(s))
  }, [items, leadMap, type, q])

  const grouped = GROUPS.map((g) => ({ ...g, rows: rows.filter((f) => g.test(dayDelta(f.scheduledDate))) }))
  const count = (k) => grouped.find((g) => g.key === k).rows.length

  const afterSave = (msg) => {
    notify?.('success', msg)
    load()
    onChanged?.()
  }

  return (
    <div className="space-y-4">
      {/* summary */}
      <div className={`grid grid-cols-2 gap-3 md:grid-cols-4 ${hideSummary ? 'hidden' : ''}`}>
        {[
          ['Overdue', count('overdue'), 'text-red-700', 'bg-red-50', 'alert'],
          ['Due today', count('today'), 'text-amber-700', 'bg-amber-50', 'clock'],
          ['Tomorrow', count('tomorrow'), 'text-blue-700', 'bg-blue-50', 'calendar'],
          ['Next 7 days', count('week'), 'text-gray-700', 'bg-gray-100', 'calendar']
        ].map(([label, n, tone, bg, icon]) => (
          <div key={label} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <span className={`flex h-10 w-10 items-center justify-center rounded-lg ${bg} ${tone}`}><TIcon name={icon} className="h-5 w-5" /></span>
            <span>
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</span>
              <span className={`block text-xl font-extrabold ${n && label === 'Overdue' ? 'text-red-700' : 'text-gray-900'}`}>{loading ? '–' : n}</span>
            </span>
          </div>
        ))}
      </div>

      {/* filters */}
      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="inline-flex rounded-xl bg-gray-100 p-1" role="group" aria-label="Whose follow-ups">
          {[['mine', 'My follow-ups'], ['all', 'Everyone'], ...(isManager ? [['person', 'By person']] : [])].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setScope(k)} aria-pressed={scope === k}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${scope === k ? 'bg-white text-[#F41703] shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>{l}</button>
          ))}
        </div>
        {scope === 'person' && (
          <select value={person} onChange={(e) => setPerson(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm" aria-label="Team member">
            <option value="">Choose a team member</option>
            {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}</option>)}
          </select>
        )}
        <div className="flex flex-wrap gap-1.5">
          <Chip on={!type} onClick={() => setType('')}>All types</Chip>
          {FOLLOWUP_TYPES.map((t) => <Chip key={t} on={type === t} onClick={() => setType(type === t ? '' : t)}><TIcon name={TYPE_META[t].icon} className="h-3.5 w-3.5" />{t}</Chip>)}
        </div>
        <div className="relative lg:ml-auto lg:w-64">
          <TIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lead, company, notes" aria-label="Search follow-ups" className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15" />
        </div>
        <button type="button" onClick={load} aria-label="Refresh follow-ups" className="self-start rounded-xl border border-gray-200 p-2 text-gray-500 hover:text-[#F41703]"><TIcon name="refresh" className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /></button>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error} <button type="button" onClick={load} className="ml-2 font-semibold underline">Try again</button></div>
      ) : loading && items.length === 0 ? (
        <div className="space-y-2">{[0, 1, 2, 3].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center shadow-sm">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-green-50 text-green-600"><TIcon name="check" className="h-7 w-7" sw={2.5} /></span>
          <p className="font-semibold text-gray-800">{items.length ? 'No follow-ups match these filters' : 'All caught up'}</p>
          <p className="mt-1 text-sm text-gray-500">{items.length ? 'Try another type or clear the search.' : scope === 'mine' ? 'You have no open follow-ups. Schedule one from any lead.' : 'There are no open follow-ups.'}</p>
        </div>
      ) : (
        <div className="space-y-5">
          {grouped.filter((g) => g.rows.length).map((g) => (
            <section key={g.key}>
              <h3 className={`mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest ${g.tone}`}>
                <span className={`h-2 w-2 rounded-full ${g.dot}`} /> {g.label} <span className="text-gray-400">({g.rows.length})</span>
              </h3>
              <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
                {g.rows.map((f) => {
                  const l = f.lead
                  const phone = l?.mobileNumber || l?.phone
                  const wa = l?.whatsapp || phone
                  const late = new Date(f.scheduledDate) < new Date()
                  const meta = TYPE_META[f.type] || TYPE_META.Other
                  return (
                    <li key={f._id} className="flex flex-col gap-3 px-4 py-3 transition hover:bg-[#FFF9F7] sm:flex-row sm:items-center" style={late ? { boxShadow: 'inset 3px 0 0 #DC2626' } : undefined}>
                      <div className="flex min-w-0 flex-1 items-start gap-3">
                        <span className={`mt-0.5 flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-xl ${meta.cls}`}><TIcon name={meta.icon} className="h-5 w-5" /></span>
                        <div className="min-w-0">
                          <p className="flex flex-wrap items-center gap-x-2 text-sm">
                            {f.leadId ? <button type="button" onClick={() => onOpenLead(idOf(f.leadId))} className="truncate font-bold text-gray-900 hover:text-[#F41703] hover:underline">{leadName(l)}</button> : <span className="truncate font-bold text-gray-900">{leadName(l)} <span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold text-blue-700">Customer</span></span>}
                            <span className="text-xs text-gray-500">{[l?.leadNumber, l?.companyName].filter(Boolean).join(' · ')}</span>
                          </p>
                          <p className={`text-xs font-semibold ${late ? 'text-red-600' : 'text-gray-600'}`}>
                            {f.type} · {fmtWhen(f.scheduledDate)}{late && g.key === 'overdue' ? ` · ${-dayDelta(f.scheduledDate)}d overdue` : late ? ' · time passed' : ''}
                          </p>
                          {f.notes && <p className="mt-0.5 line-clamp-1 text-xs text-gray-500">{f.notes}</p>}
                        </div>
                      </div>
                      <div className="flex flex-shrink-0 items-center gap-1.5 pl-[52px] sm:pl-0">
                        <span className="mr-1 hidden items-center gap-1.5 text-xs text-gray-500 md:flex" title="Assigned to"><Initials name={personName(f.assignedTo)} muted={!f.assignedTo} size="h-6 w-6 text-[9px]" />{personName(f.assignedTo).split(' ')[0] || '—'}</span>
                        {phone && <a href={`tel:+${waNumber(phone)}`} title={`Call ${phone}`} aria-label="Call" className="rounded-lg p-2 text-green-700 hover:bg-green-50"><TIcon name="phone" /></a>}
                        {wa && <a href={`https://wa.me/${waNumber(wa)}`} target="_blank" rel="noopener noreferrer" title="WhatsApp" aria-label="WhatsApp" className="rounded-lg p-2 text-emerald-700 hover:bg-emerald-50"><TIcon name="message" /></a>}
                        {canEdit && <button type="button" onClick={() => setRescheduling(f)} className="rounded-lg border border-gray-200 px-2.5 py-1.5 text-xs font-semibold text-gray-700 hover:border-[#F41703] hover:text-[#F41703]">Reschedule</button>}
                        {canEdit && <button type="button" onClick={() => setCompleting(f)} className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700"><TIcon name="check" className="h-3.5 w-3.5" sw={3} />Done</button>}
                        {f.leadId && <button type="button" onClick={() => onOpenLead(idOf(f.leadId))} title="Open lead" aria-label="Open lead" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><TIcon name="eye" /></button>}
                      </div>
                    </li>
                  )
                })}
              </ul>
            </section>
          ))}
        </div>
      )}

      {completing && <CompleteFollowUpModal followUp={completing} lead={completing.lead} onClose={() => setCompleting(null)} onSaved={afterSave} />}
      {rescheduling && <ScheduleFollowUpModal followUp={rescheduling} lead={rescheduling.lead} employees={employees} onClose={() => setRescheduling(null)} onSaved={afterSave} />}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Pick a lead (for scheduling from the follow-ups page)              */
/* ------------------------------------------------------------------ */
export const LeadPickerModal = ({ leads = [], onClose, onPick }) => {
  const [q, setQ] = useState('')
  const s = q.trim().toLowerCase()
  const list = leads
    .filter((l) => !CLOSED.includes(l.status))
    .filter((l) => !s || [leadName(l), l.leadNumber, l.companyName, l.mobileNumber, l.phone, l.email].filter(Boolean).join(' ').toLowerCase().includes(s))
    .slice(0, 50)
  return (
    <Modal title="Schedule a follow-up" subtitle="Choose the lead first" icon="calendar" onClose={onClose}>
      <div className="space-y-3 p-6">
        <div className="relative">
          <TIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search name, lead ID, company, phone" aria-label="Search leads" className={`${INPUT} pl-9`} />
        </div>
        <ul className="max-h-80 divide-y divide-gray-100 overflow-y-auto rounded-xl border border-gray-200">
          {list.map((l) => (
            <li key={l._id}>
              <button type="button" onClick={() => onPick(l)} className="flex w-full items-center gap-3 px-3 py-2.5 text-left hover:bg-[#FFF7F4]">
                <Initials name={leadName(l)} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-semibold text-gray-900">{leadName(l)}</span>
                  <span className="block truncate text-xs text-gray-500">{[l.leadNumber, l.companyName, l.status].filter(Boolean).join(' · ')}</span>
                </span>
                <span className="text-xs text-gray-400">{personName(l.assignedTo) || 'Unassigned'}</span>
              </button>
            </li>
          ))}
          {list.length === 0 && <li className="px-3 py-8 text-center text-sm text-gray-500">No open leads found.</li>}
        </ul>
      </div>
    </Modal>
  )
}

/* ------------------------------------------------------------------ */
/* Follow-up history & results                                        */
/* ------------------------------------------------------------------ */
const OUTCOME_BAR = { Interested: '#22C55E', 'Quote Sent': '#A855F7', 'Follow-up Later': '#F59E0B', 'No Response': '#9CA3AF', 'Not Interested': '#EF4444' }
const RANGES = [['7', 'Last 7 days'], ['30', 'Last 30 days'], ['90', 'Last 90 days']]

export const FollowUpHistory = ({ user, isManager, leads = [], employees = [], onOpenLead }) => {
  const myId = user?._id || user?.id
  const leadMap = useMemo(() => new Map(leads.map((l) => [l._id, l])), [leads])
  const subjectOf = (f) => leadMap.get(idOf(f.leadId)) || (f.leadId && typeof f.leadId === "object" && f.leadId.customerName ? f.leadId : null) || (f.customerId && typeof f.customerId === "object" ? f.customerId : null)
  const [range, setRange] = useState('30')
  const [scope, setScope] = useState(isManager ? 'all' : 'mine')
  const [person, setPerson] = useState('')
  const [outcome, setOutcome] = useState('')
  const [status, setStatus] = useState('')
  const [q, setQ] = useState('')
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [limit, setLimit] = useState(30)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const from = new Date()
      from.setDate(from.getDate() - Number(range))
      from.setHours(0, 0, 0, 0)
      const params = { dateFrom: from.toISOString(), dateTo: new Date().toISOString() }
      if (scope === 'mine' && myId) params.assignedTo = myId
      else if (scope === 'person' && person) params.assignedTo = person
      const res = await api.get('/api/crm/followups', { params })
      setItems((res.data?.data || []).filter((f) => f.status !== 'Scheduled'))
      setError('')
    } catch (e) {
      setError(errMsg(e, 'Could not load follow-up history.'))
    } finally {
      setLoading(false)
    }
  }, [range, scope, person, myId])
  useEffect(() => { load() }, [load])
  useEffect(() => setLimit(30), [range, scope, person, outcome, status, q])

  const completed = items.filter((f) => f.status === 'Completed')
  const onTime = completed.filter((f) => f.completedDate && dayDelta(f.completedDate) - dayDelta(f.scheduledDate) <= 0).length
  const positive = completed.filter((f) => ['Interested', 'Quote Sent'].includes(f.outcome)).length
  const outcomeCounts = Object.keys(OUTCOME_BAR).map((k) => [k, completed.filter((f) => f.outcome === k).length])
  const withOutcome = outcomeCounts.reduce((s, [, n]) => s + n, 0)

  const s = q.trim().toLowerCase()
  const rows = items
    .filter((f) => !status || f.status === status)
    .filter((f) => !outcome || f.outcome === outcome)
    .filter((f) => {
      if (!s) return true
      const l = subjectOf(f)
      return [leadName(l), l?.leadNumber, l?.companyName, f.notes, personName(f.assignedTo)].filter(Boolean).join(' ').toLowerCase().includes(s)
    })
    .sort((a, b) => new Date(b.completedDate || b.scheduledDate) - new Date(a.completedDate || a.scheduledDate))
  const pct = (n, d) => (d ? Math.round((n / d) * 100) : 0)

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        {[
          ['Completed', completed.length, `in the ${RANGES.find((r) => r[0] === range)[1].toLowerCase()}`],
          ['On time', `${pct(onTime, completed.length)}%`, `${onTime} done on or before the day`],
          ['Positive outcome', `${pct(positive, completed.length)}%`, 'Interested or quote sent'],
          ['Missed / cancelled', items.length - completed.length, 'Not carried out']
        ].map(([label, v, hint]) => (
          <div key={label} className="rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
            <p className="text-2xl font-extrabold text-gray-900">{loading ? '–' : v}</p>
            <p className="truncate text-xs text-gray-400">{hint}</p>
          </div>
        ))}
      </div>

      <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
        <div className="mb-2 flex items-center justify-between">
          <p className="text-xs font-bold uppercase tracking-widest text-gray-400">Outcomes</p>
          <p className="text-xs text-gray-400">{withOutcome} with an outcome recorded</p>
        </div>
        <div className="flex h-3 overflow-hidden rounded-full bg-gray-100">
          {outcomeCounts.filter(([, n]) => n).map(([k, n]) => <span key={k} title={`${k}: ${n}`} style={{ width: `${pct(n, withOutcome)}%`, background: OUTCOME_BAR[k] }} />)}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          {outcomeCounts.map(([k, n]) => (
            <button key={k} type="button" onClick={() => setOutcome(outcome === k ? '' : k)} aria-pressed={outcome === k}
              className={`inline-flex items-center gap-2 rounded-full border px-3 py-1 text-xs font-semibold transition ${outcome === k ? 'border-gray-800 bg-gray-800 text-white' : 'border-gray-200 text-gray-600 hover:border-gray-300'}`}>
              <span className="h-2 w-2 rounded-full" style={{ background: OUTCOME_BAR[k] }} />{k} <span className={outcome === k ? 'text-white/70' : 'text-gray-400'}>{n}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white p-3 shadow-sm lg:flex-row lg:items-center">
        <div className="inline-flex rounded-xl bg-gray-100 p-1" role="group" aria-label="Date range">
          {RANGES.map(([k, l]) => (
            <button key={k} type="button" onClick={() => setRange(k)} aria-pressed={range === k}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${range === k ? 'bg-white text-[#F41703] shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>{l}</button>
          ))}
        </div>
        <div className="inline-flex rounded-xl bg-gray-100 p-1" role="group" aria-label="Whose follow-ups">
          {[['mine', 'Mine'], ['all', 'Everyone'], ...(isManager ? [['person', 'By person']] : [])].map(([k, l]) => (
            <button key={k} type="button" onClick={() => setScope(k)} aria-pressed={scope === k}
              className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-semibold transition ${scope === k ? 'bg-white text-[#F41703] shadow-sm' : 'text-gray-600 hover:text-gray-900'}`}>{l}</button>
          ))}
        </div>
        {scope === 'person' && (
          <select value={person} onChange={(e) => setPerson(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm" aria-label="Team member">
            <option value="">Choose a team member</option>
            {employees.map((e) => <option key={e._id} value={e._id}>{personName(e)}</option>)}
          </select>
        )}
        <select value={status} onChange={(e) => setStatus(e.target.value)} className="rounded-xl border border-gray-200 px-3 py-2 text-sm" aria-label="Status">
          <option value="">All results</option>
          <option value="Completed">Completed</option>
          <option value="Missed">Missed</option>
          <option value="Cancelled">Cancelled</option>
        </select>
        <div className="relative lg:ml-auto lg:w-64">
          <TIcon name="search" className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
          <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search lead, notes, person" aria-label="Search history" className="w-full rounded-xl border border-gray-200 py-2 pl-9 pr-3 text-sm outline-none focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15" />
        </div>
      </div>

      {error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-4 text-sm text-red-700">{error} <button type="button" onClick={load} className="ml-2 font-semibold underline">Try again</button></div>
      ) : loading && items.length === 0 ? (
        <div className="space-y-2">{[0, 1, 2].map((i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-white" />)}</div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-gray-200 bg-white px-6 py-14 text-center text-sm text-gray-500 shadow-sm">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400"><TIcon name="inbox" className="h-7 w-7" /></span>
          {items.length ? 'No follow-ups match these filters.' : 'No completed follow-ups in this period yet.'}
        </div>
      ) : (
        <ul className="divide-y divide-gray-100 overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          {rows.slice(0, limit).map((f) => {
            const l = subjectOf(f)
            const meta = TYPE_META[f.type] || TYPE_META.Other
            const late = f.completedDate && dayDelta(f.completedDate) - dayDelta(f.scheduledDate) > 0
            return (
              <li key={f._id} className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center">
                <div className="flex min-w-0 flex-1 items-start gap-3">
                  <span className={`mt-0.5 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-xl ${meta.cls}`}><TIcon name={meta.icon} className="h-4 w-4" /></span>
                  <div className="min-w-0">
                    <p className="flex flex-wrap items-center gap-x-2 text-sm">
                      {f.leadId ? <button type="button" onClick={() => onOpenLead(idOf(f.leadId))} className="font-bold text-gray-900 hover:text-[#F41703] hover:underline">{leadName(l)}</button> : <span className="font-bold text-gray-900">{leadName(l)}</span>}
                      <span className="text-xs text-gray-500">{[l?.leadNumber, l?.companyName].filter(Boolean).join(' · ')}</span>
                    </p>
                    <p className="text-xs text-gray-500">
                      {f.type} · planned {fmtWhen(f.scheduledDate)}
                      {f.completedDate ? <> · done {fmtWhen(f.completedDate)}{late && <span className="font-semibold text-amber-700"> (late)</span>}</> : ''}
                    </p>
                    {f.notes && <p className="mt-0.5 line-clamp-2 text-xs text-gray-600">{f.notes}</p>}
                  </div>
                </div>
                <div className="flex flex-shrink-0 items-center gap-2 pl-12 sm:pl-0">
                  {f.status === 'Completed' ? (
                    f.outcome ? <span className="inline-flex items-center gap-1.5 rounded-full bg-gray-50 px-2.5 py-1 text-xs font-semibold text-gray-700 ring-1 ring-gray-200"><span className="h-2 w-2 rounded-full" style={{ background: OUTCOME_BAR[f.outcome] || '#9CA3AF' }} />{f.outcome}</span>
                      : <span className="rounded-full bg-green-50 px-2.5 py-1 text-xs font-semibold text-green-700">Completed</span>
                  ) : (
                    <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${f.status === 'Missed' ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-500'}`}>{f.status}</span>
                  )}
                  <span className="flex items-center gap-1.5 text-xs text-gray-500" title="Assigned to"><Initials name={personName(f.assignedTo)} muted={!f.assignedTo} size="h-6 w-6 text-[9px]" />{personName(f.assignedTo).split(' ')[0] || '—'}</span>
                </div>
              </li>
            )
          })}
          {rows.length > limit && (
            <li className="px-4 py-3 text-center"><button type="button" onClick={() => setLimit((n) => n + 30)} className="text-sm font-semibold text-[#F41703] hover:underline">Show more ({rows.length - limit} left)</button></li>
          )}
        </ul>
      )}
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* Change qualification status + lead status                          */
/* ------------------------------------------------------------------ */
export const QUALIFICATION_OPTIONS = [
  { v: 'Pending', hint: 'Not reviewed yet', dot: '#9CA3AF' },
  { v: 'Contacted', hint: 'Spoken to, still qualifying', dot: '#3B82F6' },
  { v: 'Qualified', hint: 'Need, budget, authority and timeline fit', dot: '#22C55E' },
  { v: 'On Hold', hint: 'Interested but paused for now', dot: '#F59E0B' },
  { v: 'Not Qualified', hint: 'Does not fit right now', dot: '#F97316' },
  { v: 'Disqualified', hint: 'Should not be pursued', dot: '#DC2626' },
  { v: 'Won', hint: 'Order confirmed — becomes a customer', dot: '#059669' },
  { v: 'Lost', hint: 'Went elsewhere or dropped', dot: '#6B7280' }
]
const DISQUALIFY_REASONS = ['No Budget', 'No Requirement', 'Wrong Product', 'Invalid Contact', 'Duplicate', 'Not Interested', 'Outside Service Area', 'Spam / Test Enquiry']
const WON_LOST = ['Price', 'Quality', 'Delivery', 'Competitor', 'Budget', 'No Requirement', 'Other']
const STATUS_FOR_QUAL = { Qualified: 'Qualified', Won: 'Won', Lost: 'Lost' }

export const LeadStatusModal = ({ lead, statuses = [], onClose, onSaved }) => {
  const [qual, setQual] = useState(lead.qualificationStatus || 'Pending')
  const [status, setStatus] = useState(lead.status || 'New')
  const [disq, setDisq] = useState(lead.disqualificationReason || '')
  const [reason, setReason] = useState(lead.wonLostReason || '')
  const [competitor, setCompetitor] = useState(lead.lostCompetitor || '')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)

  const pickQual = (v) => {
    setQual(v)
    setError('')
    if (STATUS_FOR_QUAL[v]) setStatus(STATUS_FOR_QUAL[v])
    else if (['Qualified', 'Won', 'Lost'].includes(status) && status === STATUS_FOR_QUAL[lead.qualificationStatus]) setStatus(lead.status && !['Qualified', 'Won', 'Lost'].includes(lead.status) ? lead.status : 'Contacted')
  }
  const isWonLost = ['Won', 'Lost'].includes(qual) || ['Won', 'Lost'].includes(status)
  const isLost = qual === 'Lost' || status === 'Lost'
  const changed = qual !== (lead.qualificationStatus || 'Pending') || status !== (lead.status || 'New')

  const submit = async () => {
    if (!changed && !note.trim() && disq === (lead.disqualificationReason || '') && reason === (lead.wonLostReason || '')) return setError('Nothing has changed.')
    if (qual === 'Disqualified' && !disq) return setError('Choose why this lead is disqualified.')
    if (isWonLost && !reason) return setError(`Choose why this lead was ${isLost ? 'lost' : 'won'}.`)
    setSaving(true)
    try {
      const body = { qualificationStatus: qual, status }
      if (qual === 'Qualified') body.leadStage = 'Qualified'
      if (qual === 'Disqualified') { body.leadStage = 'Disqualified'; body.disqualificationReason = disq }
      else if (lead.disqualificationReason) body.disqualificationReason = ''
      if (isWonLost) { body.wonLostReason = reason; body.lostCompetitor = isLost ? competitor.trim() : ''; body.actualClosingDate = lead.actualClosingDate || new Date().toISOString() }
      await api.put(`/api/crm/leads/${lead._id}`, body)
      const parts = []
      if (qual !== (lead.qualificationStatus || 'Pending')) parts.push(`Qualification: ${lead.qualificationStatus || 'Pending'} → ${qual}`)
      if (status !== (lead.status || 'New')) parts.push(`Status: ${lead.status || 'New'} → ${status}`)
      if (qual === 'Disqualified') parts.push(`Reason: ${disq}`)
      if (isWonLost) parts.push(`${isLost ? 'Lost' : 'Won'} because of: ${reason}${isLost && competitor.trim() ? ` (to ${competitor.trim()})` : ''}`)
      if (note.trim()) parts.push(note.trim())
      await api.post(`/api/crm/leads/${lead._id}/activities`, {
        type: 'System',
        subject: changed ? `Marked ${qual}${status !== qual ? ` · ${status}` : ''}` : 'Status note',
        description: parts.join('\n'),
        activityDate: new Date().toISOString()
      }).catch(() => {})
      onSaved?.(`${leadName(lead)} is now ${qual}${status !== qual ? ` (${status})` : ''}.${qual === 'Won' || status === 'Won' ? ' Customer account created.' : ''}`)
      onClose()
    } catch (e) {
      setError(errMsg(e, 'Could not update the status.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal title="Change status" subtitle={`${leadName(lead)}${lead.leadNumber ? ` · ${lead.leadNumber}` : ''}`} icon="flag" size="max-w-2xl" onClose={onClose}
      footer={<>
        <button type="button" onClick={onClose} className={BTN_SECONDARY}>Cancel</button>
        <button type="button" onClick={submit} disabled={saving} className={BTN_PRIMARY}>{saving ? 'Saving…' : 'Save status'}</button>
      </>}>
      <div className="space-y-5 p-6">
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-gray-50 px-4 py-3 text-sm text-gray-600">
          Now: <b className="text-gray-900">{lead.qualificationStatus || 'Pending'}</b> · <b className="text-gray-900">{lead.status || 'New'}</b>
          {changed && <><TIcon name="arrow" className="h-4 w-4 text-[#F41703]" /><b className="text-[#F41703]">{qual} · {status}</b></>}
        </div>

        <div>
          <span className={LABEL}>Qualification status</span>
          <div className="grid gap-2 sm:grid-cols-2">
            {QUALIFICATION_OPTIONS.map((o) => (
              <button key={o.v} type="button" onClick={() => pickQual(o.v)} aria-pressed={qual === o.v}
                className={`flex items-start gap-3 rounded-xl border-2 px-3 py-2.5 text-left transition ${qual === o.v ? 'border-[#F41703] bg-[#FFF5F2]' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
                <span className="mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full" style={{ background: o.dot }} />
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-gray-900">{o.v}</span>
                  <span className="block text-xs text-gray-500">{o.hint}</span>
                </span>
                {qual === o.v && <TIcon name="check" className="ml-auto mt-1 h-4 w-4 flex-shrink-0 text-[#F41703]" sw={3} />}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label className={LABEL} htmlFor="ls-status">Pipeline status</label>
          <select id="ls-status" value={status} onChange={(e) => { setStatus(e.target.value); setError('') }} className={INPUT}>
            {statuses.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <p className="mt-1 text-xs text-gray-500">Set automatically for Qualified, Won and Lost — change it if needed.</p>
        </div>

        {qual === 'Disqualified' && (
          <div>
            <span className={LABEL}>Disqualification reason *</span>
            <div className="flex flex-wrap gap-2">{DISQUALIFY_REASONS.map((r) => <Chip key={r} on={disq === r} onClick={() => { setDisq(r); setError('') }}>{r}</Chip>)}</div>
          </div>
        )}
        {isWonLost && (
          <div className="space-y-3">
            <div>
              <span className={LABEL}>{isLost ? 'Why was it lost?' : 'Why did we win?'} *</span>
              <div className="flex flex-wrap gap-2">{WON_LOST.map((r) => <Chip key={r} on={reason === r} onClick={() => { setReason(r); setError('') }}>{r}</Chip>)}</div>
            </div>
            {isLost && <input value={competitor} onChange={(e) => setCompetitor(e.target.value)} placeholder="Lost to which competitor? (optional)" aria-label="Competitor" className={INPUT} />}
            {(qual === 'Won' || status === 'Won') && !lead.convertedToCustomer && <p className="rounded-lg bg-emerald-50 px-3 py-2 text-xs text-emerald-800">Saving as Won creates a customer account for this lead automatically.</p>}
          </div>
        )}

        <div>
          <label className={LABEL} htmlFor="ls-note">Note (optional)</label>
          <textarea id="ls-note" rows={2} value={note} onChange={(e) => setNote(e.target.value)} className={INPUT} placeholder="Anything the team should know about this change" />
          <p className="mt-1 text-xs text-gray-500">The change is saved in the lead’s activity timeline.</p>
        </div>
        <FormError>{error}</FormError>
      </div>
    </Modal>
  )
}
