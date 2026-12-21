import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useAuth } from '../../../context/AuthProvider'
import { listRecords, createRecord, updateRecord, deleteRecord, completeFollowUp, getAssignees, apiError } from '../../../services/supplierApi'
import { ACTIVITY_TYPES, fmtDate, fmtDateTime, daysUntil, timeAgo, userName } from '../../../utils/supplierConstants'
import {
  Button, Card, Badge, Modal, ConfirmModal, Field, Input, Select, Textarea, EmptyState, Spinner, ErrorBanner, FilterChips, StatCard, Avatar, toast, cx
} from '../../../components/suppliers/ui'

// datetime-local wants local time without timezone
const toLocalInput = (d) => {
  const date = d ? new Date(d) : new Date()
  const off = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - off).toISOString().slice(0, 16)
}

const emptyForm = () => ({ type: 'call', subject: '', contactName: '', activityDate: toLocalInput(), handledBy: '', notes: '' })

const idOf = (v) => (v && typeof v === 'object' ? v._id : v) || ''

const staffLabel = (a) => [userName(a), a.department].filter(Boolean).join(' · ')

// Employees first, then admins, so the people who usually handle follow-ups are on top
const StaffSelect = ({ staff, value, onChange }) => {
  const employees = staff.filter((a) => a.role !== 'main_admin')
  const admins = staff.filter((a) => a.role === 'main_admin')
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">Not assigned</option>
      {employees.length > 0 && <optgroup label="Employees">{employees.map((a) => <option key={a._id} value={a._id}>{staffLabel(a)}</option>)}</optgroup>}
      {admins.length > 0 && <optgroup label="Admins">{admins.map((a) => <option key={a._id} value={a._id}>{staffLabel(a)}</option>)}</optgroup>}
    </Select>
  )
}

const TypePicker = ({ value, onChange }) => (
  <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Type">
    {Object.entries(ACTIVITY_TYPES).map(([key, t]) => (
      <button key={key} type="button" role="radio" aria-checked={value === key} onClick={() => onChange(key)}
        className={cx('inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-medium transition-colors',
          value === key ? 'border-[#F41703] bg-red-50 text-[#F41703]' : 'border-gray-200 bg-white text-gray-600 hover:border-gray-300 hover:bg-gray-50')}>
        <span>{t.icon}</span>{t.label}
      </button>
    ))}
  </div>
)

const ActivityFields = ({ form, set, contactNames, listId, staff }) => (
  <div className="space-y-4">
    <Field label="Type"><TypePicker value={form.type} onChange={(v) => set('type', v)} /></Field>
    <Field label="Subject" required><Input value={form.subject} onChange={(e) => set('subject', e.target.value)} placeholder="e.g. Discussed revised price for LED panels" /></Field>
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Contact person">
        <Input list={listId} value={form.contactName} onChange={(e) => set('contactName', e.target.value)} placeholder="Who did you speak with?" />
        <datalist id={listId}>{contactNames.map((n) => <option key={n} value={n} />)}</datalist>
      </Field>
      <Field label="Date & time"><Input type="datetime-local" value={form.activityDate} onChange={(e) => set('activityDate', e.target.value)} /></Field>
      <Field label="Handled by" hint="Shows on this employee's dashboard until done">
        <StaffSelect staff={staff} value={form.handledBy} onChange={(v) => set('handledBy', v)} />
      </Field>
    </div>
    <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="What was discussed, agreed or requested? What needs to happen next?" /></Field>
  </div>
)

const toPayload = (form) => ({
  type: form.type,
  subject: form.subject.trim(),
  contactName: form.contactName.trim(),
  handledBy: form.handledBy || null,
  notes: form.notes,
  activityDate: form.activityDate ? new Date(form.activityDate).toISOString() : new Date().toISOString()
})

// Open / done state of an activity's follow-up
const FollowUpStatus = ({ a, canComplete, onDone }) => {
  if (a.followUpStatus === 'done') {
    return (
      <div className="rounded-lg border border-emerald-100 bg-emerald-50 px-3 py-2 text-xs text-emerald-800">
        <span className="font-semibold">✓ Done</span>
        {a.completedBy ? ` by ${userName(a.completedBy)}` : ''}{a.completedAt ? ` on ${fmtDate(a.completedAt)}` : ''}
        {a.completionNote && <p className="mt-0.5 text-emerald-900">“{a.completionNote}”</p>}
      </div>
    )
  }
  if (a.followUpStatus !== 'pending') return null
  // Older records may still carry a due date
  const d = a.followUpDate ? daysUntil(a.followUpDate) : null
  const due = d === null ? null : d < 0 ? `overdue by ${-d}d` : d === 0 ? 'due today' : `due ${fmtDate(a.followUpDate)}`
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold', d !== null && d < 0 ? 'bg-red-50 text-red-700' : 'bg-amber-50 text-amber-700')}>
        <span className={cx('h-1.5 w-1.5 rounded-full', d !== null && d < 0 ? 'bg-red-500' : 'bg-amber-500')} />
        Open follow-up{due ? ` · ${due}` : ''}
      </span>
      {canComplete && (
        <button onClick={onDone} className="rounded-full border border-gray-300 bg-white px-2.5 py-0.5 text-xs font-semibold text-gray-700 shadow-sm hover:bg-gray-50">
          ✓ Mark done
        </button>
      )}
    </div>
  )
}

export const CompleteFollowUpModal = ({ activity, busy, onConfirm, onClose }) => {
  const [note, setNote] = useState('')
  return (
    <Modal open title="Complete follow-up" subtitle={activity.subject} onClose={onClose} size="md"
      footer={<><Button variant="secondary" onClick={onClose}>Cancel</Button><Button variant="success" icon="check" loading={busy} onClick={() => onConfirm(note)}>Mark as done</Button></>}>
      <Field label="Outcome (optional)" hint="What was the result? This is saved on the supplier's timeline.">
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Supplier confirmed new price, sent revised quotation" autoFocus />
      </Field>
    </Modal>
  )
}

const CommunicationTab = ({ supplier, perms, readOnly, onChanged }) => {
  const { user } = useAuth()
  const myId = user?._id || user?.id
  const [items, setItems] = useState([])
  const [staff, setStaff] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [handlerFilter, setHandlerFilter] = useState('')
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState(emptyForm())
  const [deleting, setDeleting] = useState(null)
  const [completing, setCompleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const canEdit = perms.edit && !readOnly
  const canDelete = perms.remove && !readOnly
  const contactNames = useMemo(() => (supplier.contacts || []).map((c) => c.name).filter(Boolean), [supplier.contacts])

  const [reloadKey, setReloadKey] = useState(0)
  // Re-runs the fetch effect below (e.g. after a change)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    listRecords(supplier._id, 'activities')
      .then((res) => {
        if (!alive) return
        setItems(res.data || [])
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplier._id, reloadKey])

  useEffect(() => {
    getAssignees().then((res) => setStaff(res.data || [])).catch(() => setStaff([]))
  }, [])

  const changed = () => { load(); onChanged?.() }

  const add = async (e) => {
    e.preventDefault()
    if (!form.subject.trim()) return toast('Subject is required', 'error')
    setSaving(true)
    try {
      await createRecord(supplier._id, 'activities', toPayload(form))
      const handler = staff.find((s) => s._id === form.handledBy)
      toast(handler ? `Logged and assigned to ${userName(handler)}` : 'Communication logged')
      setForm(emptyForm())
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const openEdit = (a) => {
    setEditing(a)
    setEditForm({ type: a.type, subject: a.subject, contactName: a.contactName || '', activityDate: toLocalInput(a.activityDate), handledBy: idOf(a.handledBy), notes: a.notes || '' })
  }

  const saveEdit = async () => {
    if (!editForm.subject.trim()) return toast('Subject is required', 'error')
    setSaving(true)
    try {
      await updateRecord(supplier._id, 'activities', editing._id, toPayload(editForm))
      toast('Communication updated')
      setEditing(null)
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const markDone = async (note) => {
    setBusy(true)
    try {
      await completeFollowUp(supplier._id, completing._id, note)
      toast('Follow-up completed')
      setCompleting(null)
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteRecord(supplier._id, 'activities', deleting._id)
      toast('Communication deleted')
      setDeleting(null)
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const openCount = items.filter((a) => a.followUpStatus === 'pending').length
  const doneCount = items.filter((a) => a.followUpStatus === 'done').length
  const lastContact = items.reduce((d, a) => (!d || new Date(a.activityDate) > new Date(d) ? a.activityDate : d), null)
  const typeCounts = items.reduce((m, a) => ({ ...m, [a.type]: (m[a.type] || 0) + 1 }), {})
  const handlers = useMemo(() => {
    const map = new Map()
    items.forEach((a) => { if (a.handledBy?._id) map.set(a.handledBy._id, a.handledBy) })
    return [...map.values()]
  }, [items])

  const chips = [
    { value: 'all', label: 'All', count: items.length },
    { value: 'pending', label: 'Open follow-ups', count: openCount },
    { value: 'done', label: 'Completed', count: doneCount },
    ...Object.entries(ACTIVITY_TYPES).filter(([k]) => typeCounts[k]).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.label}`, count: typeCounts[k] }))
  ]
  const visible = items
    .filter((a) => (filter === 'all' ? true : filter === 'pending' || filter === 'done' ? a.followUpStatus === filter : a.type === filter))
    .filter((a) => !handlerFilter || idOf(a.handledBy) === handlerFilter)

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label="Interactions" value={items.length} icon="chat" tone="blue" />
        <StatCard label="Open follow-ups" value={openCount} icon="clock" tone={openCount ? 'amber' : 'gray'} sub={openCount ? 'Waiting on the handler' : 'Nothing pending'} />
        <StatCard label="Completed" value={doneCount} icon="check" tone="green" />
        <StatCard label="Last contact" value={lastContact ? timeAgo(lastContact) : '—'} sub={lastContact ? fmtDate(lastContact) : 'No contact logged'} icon="history" tone="purple" />
      </div>

      {canEdit && (
        <Card title="Log communication" subtitle="Record a call, email, meeting or WeChat conversation and choose who follows up">
          <form onSubmit={add} className="space-y-4">
            <ActivityFields form={form} set={(k, v) => setForm((f) => ({ ...f, [k]: v }))} contactNames={contactNames} listId="activity-contacts-new" staff={staff} />
            <div className="flex justify-end">
              <Button type="submit" icon="plus" loading={saving}>Add to timeline</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Communication timeline" subtitle="Full history of contact with this supplier" noBody>
        <div className="flex flex-col gap-3 border-b border-gray-100 px-6 py-3 lg:flex-row lg:items-center lg:justify-between">
          <FilterChips options={chips} value={filter} onChange={setFilter} />
          {handlers.length > 0 && (
            <Select className="lg:w-56" value={handlerFilter} onChange={(e) => setHandlerFilter(e.target.value)}>
              <option value="">Anyone handling</option>
              {handlers.map((h) => <option key={h._id} value={h._id}>{userName(h)}</option>)}
            </Select>
          )}
        </div>
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
        ) : visible.length === 0 ? (
          <EmptyState icon="chat" title={items.length ? 'Nothing matches this filter' : 'No communication logged yet'}
            message={items.length ? undefined : 'Record calls, emails, meetings and WeChat conversations so the whole team can see the relationship history.'} />
        ) : (
          <ol className="relative px-6 py-5">
            <span className="absolute bottom-6 left-[2.65rem] top-6 w-px bg-gray-200" aria-hidden="true" />
            {visible.map((a) => {
              const t = ACTIVITY_TYPES[a.type] || ACTIVITY_TYPES.note
              const isMine = myId && idOf(a.handledBy) === myId
              const canComplete = !readOnly && (perms.edit || isMine)
              return (
                <li key={a._id} className="relative flex gap-4 pb-6 last:pb-0">
                  <span className="z-10 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-base shadow-sm">{t.icon}</span>
                  <div className={cx('min-w-0 flex-1 rounded-xl border p-4', a.followUpStatus === 'pending' ? 'border-amber-200 bg-amber-50/30' : 'border-gray-100 bg-gray-50/60')}>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <Badge>{t.label}</Badge>
                          <span className="font-semibold text-gray-900">{a.subject}</span>
                        </div>
                        <p className="mt-1 text-xs text-gray-500">
                          {fmtDateTime(a.activityDate)}
                          {a.contactName && <> · with <b className="text-gray-700">{a.contactName}</b></>}
                          {a.createdBy && <> · logged by {userName(a.createdBy)}</>}
                        </p>
                      </div>
                      <div className="flex gap-3 text-sm">
                        {canEdit && <button onClick={() => openEdit(a)} className="font-medium text-blue-600 hover:text-blue-900">Edit</button>}
                        {canDelete && <button onClick={() => setDeleting(a)} className="font-medium text-red-600 hover:text-red-800">Delete</button>}
                      </div>
                    </div>
                    {a.notes && <p className="mt-2 whitespace-pre-line text-sm text-gray-700">{a.notes}</p>}
                    {(a.handledBy || a.followUpStatus !== 'none') && (
                      <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-gray-200/70 pt-3">
                        {a.handledBy ? (
                          <span className="flex items-center gap-2 text-xs text-gray-600">
                            <Avatar name={userName(a.handledBy)} size="sm" />
                            <span>Handled by <b className="text-gray-900">{userName(a.handledBy)}</b>{isMine && <span className="ml-1 rounded bg-blue-50 px-1.5 py-0.5 text-[10px] font-bold uppercase text-blue-700">You</span>}</span>
                          </span>
                        ) : <span />}
                        <FollowUpStatus a={a} canComplete={canComplete} onDone={() => setCompleting(a)} />
                      </div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Card>

      <Modal open={!!editing} title="Edit communication" onClose={() => setEditing(null)} size="lg"
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={saveEdit}>Save changes</Button></>}>
        <ActivityFields form={editForm} set={(k, v) => setEditForm((f) => ({ ...f, [k]: v }))} contactNames={contactNames} listId="activity-contacts-edit" staff={staff} />
      </Modal>
      {completing && <CompleteFollowUpModal activity={completing} busy={busy} onConfirm={markDone} onClose={() => setCompleting(null)} />}
      <ConfirmModal open={!!deleting} title="Delete communication?" message={deleting && <>Delete “{deleting.subject}” from the timeline?</>}
        confirmLabel="Delete" busy={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  )
}

export default CommunicationTab
