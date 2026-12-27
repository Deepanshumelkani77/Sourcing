import React, { useEffect, useState } from 'react'
import { createTask, updateTask, apiMessage } from '../../services/taskApi'
import { Button, Field, Input, Modal, Select, Textarea, toast } from '../suppliers/ui'
import { RELATED_TYPES, TASK_PRIORITY, personName, toDateInput } from './taskMeta'

const blank = (assignedTo) => ({ title: '', description: '', priority: 'medium', dueDate: '', assignedTo: assignedTo || '', related: { type: 'none', label: '', link: '' } })

/**
 * Create or edit a task. props: open, task (null = new), employees [{_id, firstName...}],
 * defaultAssignee (employee id), onClose, onSaved(task)
 */
const TaskFormModal = ({ open, task, employees, defaultAssignee, onClose, onSaved }) => {
  const [f, setF] = useState(blank(defaultAssignee))
  const [saving, setSaving] = useState(false)
  const [errors, setErrors] = useState({})

  useEffect(() => {
    if (!open) return
    setErrors({})
    setF(task
      ? {
          title: task.title,
          description: task.description || '',
          priority: task.priority,
          dueDate: toDateInput(task.dueDate),
          assignedTo: task.assignedTo?._id || task.assignedTo || '',
          related: { type: task.related?.type || 'none', label: task.related?.label || '', link: task.related?.link || '' }
        }
      : blank(defaultAssignee))
  }, [open, task, defaultAssignee])

  const set = (k, v) => { setF((s) => ({ ...s, [k]: v })); setErrors((e) => ({ ...e, [k]: undefined })) }
  const setRel = (k, v) => setF((s) => ({ ...s, related: { ...s.related, [k]: v } }))

  const save = async () => {
    const errs = {}
    if (!f.title.trim()) errs.title = 'Give the task a short title'
    if (!f.assignedTo) errs.assignedTo = 'Choose who should do it'
    if (Object.keys(errs).length) return setErrors(errs)
    setSaving(true)
    try {
      const body = { ...f, title: f.title.trim(), dueDate: f.dueDate || null }
      const res = task ? await updateTask(task._id, body) : await createTask(body)
      toast(res.message || 'Saved')
      onSaved?.(res.data)
      onClose()
    } catch (err) {
      toast(apiMessage(err, 'Could not save the task'), 'error')
    } finally {
      setSaving(false)
    }
  }

  const active = employees.filter((e) => e.isActive !== false || e._id === f.assignedTo)
  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      title={task ? 'Edit task' : 'Assign a task'}
      subtitle={task ? 'Changes are recorded in the task history.' : 'The task appears on the employee\'s dashboard right away.'}
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button icon="check" loading={saving} onClick={save}>{task ? 'Save task' : 'Assign task'}</Button>
        </>
      }
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Task" required error={errors.title} className="sm:col-span-2">
          <Input value={f.title} onChange={(e) => set('title', e.target.value)} placeholder="e.g. Call Sunrise Machinery about the sample order" maxLength={200} autoFocus />
        </Field>
        <Field label="Details" className="sm:col-span-2" hint="What needs to be done, and what a good result looks like">
          <Textarea rows={4} value={f.description} onChange={(e) => set('description', e.target.value)} maxLength={4000} />
        </Field>
        <Field label="Assign to" required error={errors.assignedTo}>
          <Select value={f.assignedTo} onChange={(e) => set('assignedTo', e.target.value)} placeholder="Choose employee" options={active.map((e) => ({ value: e._id, label: `${personName(e)}${e.department ? ` · ${e.department}` : ''}` }))} />
        </Field>
        <Field label="Due date">
          <Input type="date" value={f.dueDate} onChange={(e) => set('dueDate', e.target.value)} />
        </Field>
        <Field label="Priority" className="sm:col-span-2">
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Priority">
            {Object.entries(TASK_PRIORITY).map(([k, p]) => (
              <button
                key={k}
                type="button"
                role="radio"
                aria-checked={f.priority === k}
                onClick={() => set('priority', k)}
                className={`rounded-full px-3.5 py-1.5 text-sm font-semibold transition ${f.priority === k ? `${p.badge} ring-2` : 'bg-white text-gray-500 ring-1 ring-gray-200 hover:ring-gray-300'}`}
              >
                {p.label}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Related to">
          <Select value={f.related.type} onChange={(e) => setRel('type', e.target.value)} options={RELATED_TYPES} />
        </Field>
        {f.related.type !== 'none' && (
          <Field label="Name or reference" hint="e.g. Sunrise Machinery, LD-0042, Order #1234">
            <Input value={f.related.label} onChange={(e) => setRel('label', e.target.value)} maxLength={200} />
          </Field>
        )}
        {f.related.type !== 'none' && (
          <Field label="Admin panel link (optional)" className="sm:col-span-2" hint="Paste the page path, e.g. /suppliers/665f… or /crm/leads">
            <Input value={f.related.link} onChange={(e) => setRel('link', e.target.value.replace(/^https?:\/\/[^/]+/, '').replace(/^\/admin(?=\/)/, ''))} placeholder="/suppliers/…" maxLength={300} />
          </Field>
        )}
      </div>
    </Modal>
  )
}

export default TaskFormModal
