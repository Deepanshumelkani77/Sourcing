// Labels and colours for employee tasks
export const TASK_STATUS = {
  todo: { label: 'To do', badge: 'bg-gray-100 text-gray-700', dot: 'bg-gray-400' },
  in_progress: { label: 'In progress', badge: 'bg-blue-50 text-blue-700', dot: 'bg-blue-500' },
  done: { label: 'Done', badge: 'bg-emerald-50 text-emerald-700', dot: 'bg-emerald-500' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-400 line-through', dot: 'bg-gray-300' }
}

export const TASK_PRIORITY = {
  low: { label: 'Low', badge: 'bg-gray-50 text-gray-500 ring-1 ring-gray-200' },
  medium: { label: 'Medium', badge: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200' },
  high: { label: 'High', badge: 'bg-amber-50 text-amber-700 ring-1 ring-amber-200' },
  urgent: { label: 'Urgent', badge: 'bg-red-50 text-red-700 ring-1 ring-red-200' }
}

export const RELATED_TYPES = [
  { value: 'none', label: 'Nothing specific' },
  { value: 'lead', label: 'Lead' },
  { value: 'customer', label: 'Customer' },
  { value: 'supplier', label: 'Supplier' },
  { value: 'order', label: 'Order' },
  { value: 'container', label: 'Container' },
  { value: 'other', label: 'Other' }
]

export const personName = (p) => (p ? `${p.firstName || ''} ${p.lastName || ''}`.trim() || p.email || '—' : '—')
export const isOpen = (t) => t.status === 'todo' || t.status === 'in_progress'
export const isOverdue = (t) => isOpen(t) && t.dueDate && new Date(t.dueDate) < new Date()

export const fmtDue = (d) => {
  if (!d) return 'No due date'
  const date = new Date(d)
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const day = new Date(date); day.setHours(0, 0, 0, 0)
  const diff = Math.round((day - today) / 864e5)
  if (diff === 0) return 'Due today'
  if (diff === 1) return 'Due tomorrow'
  if (diff === -1) return 'Due yesterday'
  if (diff < 0) return `${-diff} days overdue`
  if (diff < 7) return `Due ${date.toLocaleDateString('en-GB', { weekday: 'long' })}`
  return `Due ${date.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`
}
export const fmtWhen = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
// yyyy-mm-dd for <input type="date">
export const toDateInput = (d) => (d ? new Date(d).toISOString().slice(0, 10) : '')
