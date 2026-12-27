import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { myTasks, apiMessage } from '../../services/taskApi'
import { cx } from '../suppliers/ui'
import TaskItem from './TaskItem'
import { isOverdue } from './taskMeta'

const PRIORITY_RANK = { urgent: 0, high: 1, medium: 2, low: 3 }
// Overdue first, then by due date (no date last), then by priority
const sortOpen = (a, b) =>
  Number(isOverdue(b)) - Number(isOverdue(a)) ||
  (a.dueDate ? new Date(a.dueDate) : Infinity) - (b.dueDate ? new Date(b.dueDate) : Infinity) ||
  PRIORITY_RANK[a.priority] - PRIORITY_RANK[b.priority]

/** The signed-in employee's tasks, shown on their dashboard. */
const MyTasks = ({ onCountChange }) => {
  const [tab, setTab] = useState('open')
  const [tasks, setTasks] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await myTasks(tab)
      setTasks(res.data || [])
      if (tab === 'open') onCountChange?.({ open: (res.data || []).length, overdue: (res.data || []).filter(isOverdue).length })
    } catch (err) {
      setError(err?.response?.status === 404
        ? 'Tasks are not available yet. They will show here once the server is updated.'
        : apiMessage(err, 'Could not load your tasks'))
    } finally {
      setLoading(false)
    }
  }, [tab]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])

  // Status changes move a task between the tabs, so reload the list
  const changed = (t) => {
    const leaves = (tab === 'open' && (t.status === 'done' || t.status === 'cancelled')) || (tab === 'done' && t.status !== 'done')
    if (leaves) load()
    else setTasks((list) => list.map((x) => (x._id === t._id ? t : x)))
  }

  const sorted = useMemo(() => (tab === 'open' ? [...tasks].sort(sortOpen) : tasks), [tasks, tab])
  const overdue = tab === 'open' ? tasks.filter(isOverdue).length : 0

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-gray-900">
            My tasks
            {overdue > 0 && <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-bold text-red-600">{overdue} overdue</span>}
          </h3>
          <p className="text-xs text-gray-500">Work assigned to you by your manager. Start a task when you pick it up and complete it with a short result.</p>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5" role="tablist">
          {[['open', 'Open'], ['done', 'Completed']].map(([k, label]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('rounded-md px-3 py-1 text-sm font-semibold transition', tab === k ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="space-y-2">{[...Array(3)].map((_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100" />)}</div>
      ) : error ? (
        <p className="rounded-lg bg-red-50 px-3 py-3 text-sm text-red-700">{error} <button onClick={load} className="font-semibold underline">Retry</button></p>
      ) : sorted.length === 0 ? (
        <div className="py-8 text-center">
          <p className="text-sm font-semibold text-gray-700">{tab === 'open' ? 'You\'re all caught up' : 'No completed tasks yet'}</p>
          <p className="mt-1 text-xs text-gray-500">{tab === 'open' ? 'New tasks from your manager will appear here.' : 'Tasks you complete are kept here.'}</p>
        </div>
      ) : (
        <ul className="space-y-2">
          {sorted.map((t) => <TaskItem key={t._id} task={t} mode="employee" onChanged={changed} />)}
        </ul>
      )}
    </section>
  )
}

export default MyTasks
