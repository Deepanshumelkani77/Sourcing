import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { listRecords, createRecord, updateRecord, deleteRecord, completeFollowUp, apiError } from '../../../services/supplierApi'
import { ACTIVITY_TYPES, fmtDate, fmtDateTime, toInputDate, daysUntil, userName } from '../../../utils/supplierConstants'
import {
  Button, Card, Badge, Modal, ConfirmModal, Field, Input, Select, Textarea, EmptyState, Spinner, ErrorBanner, FilterChips, toast, cx
} from '../../../components/suppliers/ui'

const TYPE_OPTIONS = Object.entries(ACTIVITY_TYPES).map(([value, v]) => ({ value, label: `${v.icon} ${v.label}` }))

// datetime-local wants local time without timezone
const toLocalInput = (d) => {
  const date = d ? new Date(d) : new Date()
  const off = date.getTimezoneOffset() * 60000
  return new Date(date.getTime() - off).toISOString().slice(0, 16)
}

const emptyForm = () => ({ type: 'call', subject: '', contactName: '', activityDate: toLocalInput(), notes: '', followUpDate: '' })

const ActivityFields = ({ form, set, contactNames, listId }) => (
  <div className="space-y-4">
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Type"><Select options={TYPE_OPTIONS} value={form.type} onChange={(e) => set('type', e.target.value)} /></Field>
      <Field label="Subject" required className="sm:col-span-2"><Input value={form.subject} onChange={(e) => set('subject', e.target.value)} placeholder="e.g. Discussed revised price for LED panels" /></Field>
      <Field label="Contact person">
        <Input list={listId} value={form.contactName} onChange={(e) => set('contactName', e.target.value)} placeholder="Who did you speak with?" />
        <datalist id={listId}>{contactNames.map((n) => <option key={n} value={n} />)}</datalist>
      </Field>
      <Field label="Date & time"><Input type="datetime-local" value={form.activityDate} onChange={(e) => set('activityDate', e.target.value)} /></Field>
      <Field label="Follow-up date" hint="Optional – creates a reminder"><Input type="date" value={form.followUpDate} onChange={(e) => set('followUpDate', e.target.value)} /></Field>
    </div>
    <Field label="Notes"><Textarea rows={3} value={form.notes} onChange={(e) => set('notes', e.target.value)} placeholder="What was discussed, agreed or requested?" /></Field>
  </div>
)

const toPayload = (form) => ({
  ...form,
  subject: form.subject.trim(),
  activityDate: form.activityDate ? new Date(form.activityDate).toISOString() : new Date().toISOString()
})

const FollowUpPill = ({ a, canEdit, onDone, busy }) => {
  if (a.followUpStatus === 'done') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700">
        ✓ Follow-up completed{a.completedBy ? ` by ${userName(a.completedBy)}` : ''}{a.completedAt ? ` on ${fmtDate(a.completedAt)}` : ''}
      </span>
    )
  }
  if (a.followUpStatus !== 'pending' || !a.followUpDate) return null
  const d = daysUntil(a.followUpDate)
  const cls = d < 0 ? 'bg-red-50 text-red-700 border-red-200' : d === 0 ? 'bg-amber-50 text-amber-700 border-amber-200' : 'bg-blue-50 text-blue-700 border-blue-200'
  const text = d < 0 ? `Overdue by ${-d}d` : d === 0 ? 'Due today' : `Due in ${d}d`
  return (
    <span className={cx('inline-flex items-center gap-2 rounded-full border px-2.5 py-1 text-xs font-semibold', cls)}>
      ⏰ Follow-up {fmtDate(a.followUpDate)} · {text}
      {canEdit && (
        <button onClick={onDone} disabled={busy} className="rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-gray-700 shadow-sm hover:bg-gray-50 disabled:opacity-50">
          Mark done
        </button>
      )}
    </span>
  )
}

const CommunicationTab = ({ supplier, perms, readOnly, onChanged }) => {
  const [items, setItems] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [filter, setFilter] = useState('all')
  const [form, setForm] = useState(emptyForm())
  const [saving, setSaving] = useState(false)
  const [editing, setEditing] = useState(null)
  const [editForm, setEditForm] = useState(emptyForm())
  const [deleting, setDeleting] = useState(null)
  const [busyId, setBusyId] = useState(null)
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

  const changed = () => { load(); onChanged?.() }

  const add = async (e) => {
    e.preventDefault()
    if (!form.subject.trim()) return toast('Subject is required', 'error')
    setSaving(true)
    try {
      await createRecord(supplier._id, 'activities', toPayload(form))
      toast('Activity logged')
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
    setEditForm({ type: a.type, subject: a.subject, contactName: a.contactName || '', activityDate: toLocalInput(a.activityDate), notes: a.notes || '', followUpDate: toInputDate(a.followUpDate) })
  }

  const saveEdit = async () => {
    if (!editForm.subject.trim()) return toast('Subject is required', 'error')
    setSaving(true)
    try {
      const payload = toPayload(editForm)
      // Clearing the date removes the reminder; setting one re-opens it
      if (!payload.followUpDate) payload.followUpStatus = 'none'
      else if (editing.followUpStatus !== 'done' || toInputDate(editing.followUpDate) !== payload.followUpDate) payload.followUpStatus = 'pending'
      await updateRecord(supplier._id, 'activities', editing._id, payload)
      toast('Activity updated')
      setEditing(null)
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const markDone = async (a) => {
    setBusyId(a._id)
    try {
      await completeFollowUp(supplier._id, a._id)
      toast('Follow-up completed')
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const remove = async () => {
    setBusyId(deleting._id)
    try {
      await deleteRecord(supplier._id, 'activities', deleting._id)
      toast('Activity deleted')
      setDeleting(null)
      changed()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const pendingCount = items.filter((a) => a.followUpStatus === 'pending').length
  const typeCounts = items.reduce((m, a) => ({ ...m, [a.type]: (m[a.type] || 0) + 1 }), {})
  const chips = [
    { value: 'all', label: 'All', count: items.length },
    { value: 'pending', label: 'Pending follow-ups', count: pendingCount },
    ...Object.entries(ACTIVITY_TYPES).filter(([k]) => typeCounts[k]).map(([k, v]) => ({ value: k, label: `${v.icon} ${v.label}`, count: typeCounts[k] }))
  ]
  const visible = items.filter((a) => (filter === 'all' ? true : filter === 'pending' ? a.followUpStatus === 'pending' : a.type === filter))

  return (
    <div className="space-y-6">
      {canEdit && (
        <Card title="Log communication" subtitle="Calls, emails, meetings, WeChat discussions and follow-up tasks">
          <form onSubmit={add} className="space-y-4">
            <ActivityFields form={form} set={(k, v) => setForm((f) => ({ ...f, [k]: v }))} contactNames={contactNames} listId="activity-contacts-new" />
            <div className="flex justify-end">
              <Button type="submit" icon="plus" loading={saving}>Add to timeline</Button>
            </div>
          </form>
        </Card>
      )}

      <Card title="Timeline" noBody>
        <div className="border-b border-gray-100 px-6 py-3"><FilterChips options={chips} value={filter} onChange={setFilter} /></div>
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
              return (
                <li key={a._id} className="relative flex gap-4 pb-6 last:pb-0">
                  <span className="z-10 flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full border border-gray-200 bg-white text-base shadow-sm">{t.icon}</span>
                  <div className="min-w-0 flex-1 rounded-lg border border-gray-100 bg-gray-50/60 p-4">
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
                    {(a.followUpStatus === 'pending' || a.followUpStatus === 'done') && (
                      <div className="mt-3"><FollowUpPill a={a} canEdit={canEdit} busy={busyId === a._id} onDone={() => markDone(a)} /></div>
                    )}
                  </div>
                </li>
              )
            })}
          </ol>
        )}
      </Card>

      <Modal open={!!editing} title="Edit activity" onClose={() => setEditing(null)} size="md"
        footer={<><Button variant="secondary" onClick={() => setEditing(null)}>Cancel</Button><Button loading={saving} onClick={saveEdit}>Save changes</Button></>}>
        <ActivityFields form={editForm} set={(k, v) => setEditForm((f) => ({ ...f, [k]: v }))} contactNames={contactNames} listId="activity-contacts-edit" />
      </Modal>
      <ConfirmModal open={!!deleting} title="Delete activity?" message={deleting && <>Delete “{deleting.subject}” from the timeline?</>}
        confirmLabel="Delete" busy={!!busyId} onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  )
}

export default CommunicationTab
