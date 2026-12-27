import React, { useState } from 'react'
import { Link } from 'react-router-dom'
import { commentOnTask, setTaskStatus, apiMessage } from '../../services/taskApi'
import { Button, Icon, Modal, Textarea, cx, toast } from '../suppliers/ui'
import { TASK_PRIORITY, TASK_STATUS, fmtDue, fmtWhen, isOpen, isOverdue, personName } from './taskMeta'

const ACTION_TEXT = { created: 'created the task', updated: 'edited the task', reassigned: 'reassigned the task', comment: 'commented' }
const STATUS_TEXT = { todo: 'moved it to To do', in_progress: 'started work', done: 'completed it', cancelled: 'cancelled it' }

/**
 * One task with its actions.
 *   mode "employee": Start / Complete / comment (the assignee)
 *   mode "admin":    also shows who it is assigned to, with Edit / Cancel / Delete
 */
const TaskItem = ({ task, mode = 'employee', onChanged, onEdit, onDelete, showAssignee = false }) => {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [completing, setCompleting] = useState(false)
  const [note, setNote] = useState('')
  const [comment, setComment] = useState('')
  const overdue = isOverdue(task)
  const status = TASK_STATUS[task.status] || TASK_STATUS.todo
  const priority = TASK_PRIORITY[task.priority] || TASK_PRIORITY.medium

  const move = async (next, withNote = '') => {
    setBusy(true)
    try {
      const res = await setTaskStatus(task._id, next, withNote)
      toast(res.message || 'Updated')
      onChanged?.(res.data)
      setCompleting(false)
      setNote('')
    } catch (err) {
      toast(apiMessage(err, 'Could not update the task'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const addComment = async () => {
    if (!comment.trim()) return
    setBusy(true)
    try {
      const res = await commentOnTask(task._id, comment.trim())
      onChanged?.(res.data)
      setComment('')
    } catch (err) {
      toast(apiMessage(err, 'Could not add the comment'), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <li className={cx('rounded-xl border bg-white transition', overdue ? 'border-red-200' : 'border-gray-200', !isOpen(task) && 'bg-gray-50/60')}>
      <div className="flex items-start gap-3 p-3.5">
        {/* Quick complete */}
        {mode === 'employee' && isOpen(task) ? (
          <button
            type="button"
            onClick={() => setCompleting(true)}
            disabled={busy}
            title="Mark as done"
            aria-label={`Mark "${task.title}" as done`}
            className="mt-0.5 flex h-5 w-5 flex-shrink-0 items-center justify-center rounded-full border-2 border-gray-300 text-transparent transition hover:border-emerald-500 hover:text-emerald-500"
          >
            <Icon name="check" className="h-3 w-3" strokeWidth={3} />
          </button>
        ) : (
          <span className={cx('mt-1.5 h-2.5 w-2.5 flex-shrink-0 rounded-full', status.dot)} />
        )}

        <div className="min-w-0 flex-1">
          <button type="button" onClick={() => setOpen((o) => !o)} className="block w-full text-left">
            <p className={cx('text-sm font-semibold', task.status === 'done' || task.status === 'cancelled' ? 'text-gray-500 line-through' : 'text-gray-900')}>{task.title}</p>
          </button>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs">
            <span className={cx('rounded-full px-2 py-0.5 font-semibold', priority.badge)}>{priority.label}</span>
            <span className={cx('rounded-full px-2 py-0.5 font-semibold', status.badge)}>{status.label}</span>
            {isOpen(task) && <span className={cx('font-medium', overdue ? 'text-red-600' : 'text-gray-500')}>{fmtDue(task.dueDate)}</span>}
            {task.status === 'done' && task.completedAt && <span className="text-gray-500">Completed {fmtWhen(task.completedAt)}</span>}
            {showAssignee && <span className="text-gray-500">· {personName(task.assignedTo)}</span>}
            {task.related?.type && task.related.type !== 'none' && (
              task.related.link
                ? <Link to={task.related.link} className="font-medium text-[#F41703] hover:underline">{task.related.label || task.related.type} ↗</Link>
                : <span className="text-gray-500">· {task.related.label || task.related.type}</span>
            )}
          </div>
        </div>

        <div className="flex flex-shrink-0 items-center gap-1">
          {mode === 'employee' && task.status === 'todo' && (
            <Button size="sm" variant="secondary" onClick={() => move('in_progress')} disabled={busy}>Start</Button>
          )}
          {mode === 'employee' && task.status === 'in_progress' && (
            <Button size="sm" onClick={() => setCompleting(true)} disabled={busy}>Complete</Button>
          )}
          {mode === 'admin' && (
            <>
              {isOpen(task) && <button type="button" onClick={() => onEdit?.(task)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" title="Edit" aria-label="Edit task"><Icon name="edit" /></button>}
              <button type="button" onClick={() => onDelete?.(task)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Delete" aria-label="Delete task"><Icon name="trash" /></button>
            </>
          )}
          <button type="button" onClick={() => setOpen((o) => !o)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100" aria-label={open ? 'Hide details' : 'Show details'} aria-expanded={open}>
            <Icon name="chevronDown" className={cx('transition', open && 'rotate-180')} />
          </button>
        </div>
      </div>

      {open && (
        <div className="space-y-3 border-t border-gray-100 px-3.5 py-3 text-sm">
          {task.description ? <p className="whitespace-pre-line text-gray-700">{task.description}</p> : <p className="text-gray-400">No details added.</p>}
          {task.completionNote && (
            <p className="rounded-lg bg-emerald-50 px-3 py-2 text-emerald-800"><b>Result:</b> {task.completionNote}</p>
          )}
          <p className="text-xs text-gray-500">Assigned by {personName(task.assignedBy)} · {fmtWhen(task.createdAt)}{task.dueDate ? ` · Due ${new Date(task.dueDate).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}` : ''}</p>

          {task.history?.length > 0 && (
            <ol className="space-y-1.5 border-l-2 border-gray-100 pl-3">
              {task.history.slice().reverse().slice(0, 8).map((h) => (
                <li key={h._id} className="text-xs text-gray-600">
                  <b className="text-gray-800">{personName(h.by)}</b> {h.action === 'status' ? STATUS_TEXT[h.status] || 'updated it' : ACTION_TEXT[h.action] || h.action}
                  {h.note ? <>: <span className="text-gray-800">“{h.note}”</span></> : ''}
                  <span className="text-gray-400"> · {fmtWhen(h.at)}</span>
                </li>
              ))}
            </ol>
          )}

          {(isOpen(task) || mode === 'admin') && (
            <div className="flex gap-2">
              <input
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && addComment()}
                placeholder={mode === 'employee' ? 'Add an update for your manager…' : 'Add a comment…'}
                maxLength={2000}
                className="min-w-0 flex-1 rounded-lg border border-gray-300 px-3 py-1.5 text-sm outline-none focus:border-[#F41703] focus:ring-2 focus:ring-[#F41703]/15"
              />
              <Button size="sm" variant="secondary" onClick={addComment} disabled={busy || !comment.trim()}>Post</Button>
            </div>
          )}

          {mode === 'employee' && task.status === 'in_progress' && (
            <button type="button" onClick={() => move('todo')} className="text-xs font-medium text-gray-500 hover:text-gray-800">Move back to To do</button>
          )}
          {mode === 'employee' && task.status === 'done' && (
            <button type="button" onClick={() => move('in_progress')} className="text-xs font-medium text-gray-500 hover:text-gray-800">Reopen task</button>
          )}
          {mode === 'admin' && isOpen(task) && (
            <button type="button" onClick={() => move('cancelled')} className="text-xs font-medium text-gray-500 hover:text-red-600">Cancel this task</button>
          )}
        </div>
      )}

      <Modal
        open={completing}
        onClose={() => !busy && setCompleting(false)}
        size="sm"
        title="Complete task"
        subtitle={task.title}
        footer={
          <>
            <Button variant="secondary" onClick={() => setCompleting(false)} disabled={busy}>Cancel</Button>
            <Button icon="check" loading={busy} onClick={() => move('done', note.trim())}>Mark as done</Button>
          </>
        }
      >
        <label className="mb-1 block text-xs font-bold uppercase tracking-wide text-gray-500">Result (optional)</label>
        <Textarea rows={3} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g. Supplier confirmed samples ship on Friday" maxLength={2000} />
        <p className="mt-1 text-xs text-gray-400">Your manager sees this note on the task.</p>
      </Modal>
    </li>
  )
}

export default TaskItem
