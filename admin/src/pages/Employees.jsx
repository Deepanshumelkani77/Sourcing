import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../config/axios'
import { MODULES, ACTION_LABELS, ALL_ACTIONS, buildPermissions, permissionsToMatrix } from '../utils/permissions'
import { useAuth } from '../context/AuthProvider'
import { listTasks, teamWorkload, employeeWorkload, deleteTask, apiMessage } from '../services/taskApi'
import {
  Avatar, Button, ConfirmModal, EmptyState, Field, Icon, Input, Modal, SearchInput, Select, cx, toast
} from '../components/suppliers/ui'
import TaskFormModal from '../components/tasks/TaskFormModal'
import TaskItem from '../components/tasks/TaskItem'
import { TASK_PRIORITY, isOverdue, personName } from '../components/tasks/taskMeta'

const DEPARTMENTS = ['Management', 'Operations', 'Sales', 'Support', 'Other']
const EMPTY_FORM = { firstName: '', lastName: '', email: '', password: '', phone: '', department: 'Sales', permissions: [], isActive: true }

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : '—')
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const timeAgo = (d) => {
  if (!d) return 'Never signed in'
  const m = Math.round((Date.now() - new Date(d)) / 60000)
  if (m < 1) return 'Active just now'
  if (m < 60) return `Active ${m} min ago`
  if (m < 1440) return `Active ${Math.round(m / 60)} h ago`
  return `Active ${Math.round(m / 1440)} d ago`
}
const leadName = (l) => l?.customerName || `${l?.firstName || ''} ${l?.lastName || ''}`.trim() || 'Unnamed lead'

/* ---------------- small pieces ---------------- */
const Kpi = ({ label, value, sub, tone = 'gray', icon }) => {
  const tones = { gray: 'bg-gray-100 text-gray-600', red: 'bg-red-50 text-[#F41703]', blue: 'bg-blue-50 text-blue-600', green: 'bg-emerald-50 text-emerald-600', amber: 'bg-amber-50 text-amber-600' }
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <span className={cx('flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl', tones[tone])}><Icon name={icon} className="h-5 w-5" /></span>
      <div className="min-w-0">
        <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
        <p className="text-2xl font-extrabold text-gray-900">{value}</p>
        {sub && <p className="truncate text-xs text-gray-500">{sub}</p>}
      </div>
    </div>
  )
}

const LoadChip = ({ label, value, warn }) => (
  <span className={cx('inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[11px] font-semibold', value ? (warn ? 'bg-red-50 text-red-700' : 'bg-gray-100 text-gray-700') : 'bg-gray-50 text-gray-400')}>
    <b>{value}</b> {label}
  </span>
)

const StatusDot = ({ active }) => (
  <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-semibold', active ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-500')}>
    <span className={cx('h-1.5 w-1.5 rounded-full', active ? 'bg-emerald-500' : 'bg-gray-400')} />
    {active ? 'Active' : 'Inactive'}
  </span>
)

/* ---------------- employee profile panel ---------------- */
const EmployeePanel = ({ employee, onClose, onAssign, onEdit, refreshKey, onTasksChanged }) => {
  const [tab, setTab] = useState('tasks')
  const [work, setWork] = useState(null)
  const [tasks, setTasks] = useState([])
  const [taskFilter, setTaskFilter] = useState('open')
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)

  const load = useCallback(async () => {
    try {
      const [w, t] = await Promise.all([employeeWorkload(employee._id), listTasks({ assignedTo: employee._id, status: taskFilter === 'all' ? undefined : taskFilter })])
      setWork(w.data)
      setTasks(t.data || [])
    } catch (err) {
      toast(apiMessage(err, 'Could not load this employee'), 'error')
    }
  }, [employee._id, taskFilter])
  useEffect(() => { load() }, [load, refreshKey])

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && !editing && !deleting && onClose()
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [onClose, editing, deleting])

  const c = work?.counts
  const tabs = [
    ['tasks', 'Tasks', c?.openTasks],
    ['leads', 'Leads', c?.activeLeads],
    ['followups', 'Lead follow-ups', c?.followUps],
    ['supplier', 'Supplier follow-ups', c?.supplierFollowUps]
  ]

  const removeTask = async () => {
    try {
      await deleteTask(deleting._id)
      toast('Task deleted')
      setDeleting(null)
      load()
      onTasksChanged?.()
    } catch (err) {
      toast(apiMessage(err, 'Could not delete the task'), 'error')
    }
  }

  return (
    <div className="fixed inset-0 z-[900] flex justify-end bg-gray-900/40 backdrop-blur-[2px]" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="flex h-full w-full max-w-2xl flex-col bg-gray-50 shadow-2xl" role="dialog" aria-label={`${personName(employee)} details`}>
        {/* Header */}
        <div className="border-b border-gray-200 bg-white px-6 py-5">
          <div className="flex items-start gap-4">
            <Avatar name={personName(employee)} size="lg" />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-xl font-bold text-gray-900">{personName(employee)}</h2>
                <StatusDot active={employee.isActive} />
              </div>
              <p className="text-sm text-gray-500">{employee.department || 'No department'} · {timeAgo(employee.lastLogin)}</p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-sm">
                <a href={`mailto:${employee.email}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-[#F41703]"><Icon name="mail" className="h-4 w-4 text-gray-400" />{employee.email}</a>
                {employee.phone && <a href={`tel:${employee.phone}`} className="inline-flex items-center gap-1.5 text-gray-700 hover:text-[#F41703]"><Icon name="phone" className="h-4 w-4 text-gray-400" />{employee.phone}</a>}
              </div>
            </div>
            <button onClick={onClose} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" aria-label="Close"><Icon name="close" className="h-5 w-5" /></button>
          </div>
          <div className="mt-4 flex gap-2">
            <Button icon="plus" size="sm" onClick={() => onAssign(employee)} disabled={!employee.isActive}>Assign task</Button>
            <Button variant="secondary" size="sm" icon="edit" onClick={() => onEdit(employee)}>Edit profile & access</Button>
          </div>
        </div>

        {/* Workload */}
        <div className="grid grid-cols-2 gap-3 px-6 pt-5 sm:grid-cols-4">
          {[
            ['Open tasks', c?.openTasks, c?.overdueTasks ? `${c.overdueTasks} overdue` : ''],
            ['Active leads', c?.activeLeads, ''],
            ['Lead follow-ups', c?.followUps, c?.followUpsOverdue ? `${c.followUpsOverdue} overdue` : ''],
            ['Supplier follow-ups', c?.supplierFollowUps, c?.supplierOverdue ? `${c.supplierOverdue} overdue` : '']
          ].map(([label, v, sub]) => (
            <div key={label} className="rounded-xl border border-gray-200 bg-white p-3">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-500">{label}</p>
              <p className="text-xl font-extrabold text-gray-900">{c ? v : '–'}</p>
              <p className="h-4 text-[11px] font-semibold text-red-600">{sub}</p>
            </div>
          ))}
        </div>
        {c && <p className="px-6 pt-2 text-xs text-gray-500">{c.tasksDone30} task{c.tasksDone30 === 1 ? '' : 's'} completed in the last 30 days</p>}

        {/* Tabs */}
        <div className="mt-4 flex gap-1 overflow-x-auto border-b border-gray-200 px-6" role="tablist">
          {tabs.map(([k, label, n]) => (
            <button key={k} role="tab" aria-selected={tab === k} onClick={() => setTab(k)} className={cx('-mb-px whitespace-nowrap border-b-2 px-3 py-2.5 text-sm font-semibold transition', tab === k ? 'border-[#F41703] text-[#F41703]' : 'border-transparent text-gray-500 hover:text-gray-800')}>
              {label}{n ? <span className="ml-1.5 rounded-full bg-gray-200 px-1.5 text-[11px] text-gray-700">{n}</span> : null}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-y-auto px-6 py-4">
          {tab === 'tasks' && (
            <>
              <div className="mb-3 flex items-center justify-between">
                <Select value={taskFilter} onChange={(e) => setTaskFilter(e.target.value)} className="w-auto" options={[{ value: 'open', label: 'Open tasks' }, { value: 'overdue', label: 'Overdue' }, { value: 'done', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'all', label: 'All tasks' }]} />
              </div>
              {tasks.length === 0 ? (
                <EmptyState compact icon="check" title="No tasks here" message={employee.isActive ? 'Assign a task and it shows on this employee\'s dashboard.' : 'This employee is inactive.'} action={employee.isActive && <Button size="sm" icon="plus" onClick={() => onAssign(employee)}>Assign task</Button>} />
              ) : (
                <ul className="space-y-2">
                  {tasks.map((t) => (
                    <TaskItem key={t._id} task={t} mode="admin" onChanged={() => { load(); onTasksChanged?.() }} onEdit={setEditing} onDelete={setDeleting} />
                  ))}
                </ul>
              )}
            </>
          )}

          {tab === 'leads' && (
            !work?.leads?.length ? <EmptyState compact icon="users" title="No active leads" message="Leads assigned to this employee appear here." /> : (
              <ul className="space-y-2">
                {work.leads.map((l) => (
                  <li key={l._id}>
                    <Link to={`/crm/leads?open=${l._id}`} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 hover:border-gray-300">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">{leadName(l)}</p>
                        <p className="truncate text-xs text-gray-500">{[l.leadNumber, l.companyName, l.followUpDate && `Follow-up ${fmtDate(l.followUpDate)}`].filter(Boolean).join(' · ')}</p>
                      </div>
                      <span className="rounded-full bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">{l.qualificationStatus || l.status}</span>
                    </Link>
                  </li>
                ))}
              </ul>
            )
          )}

          {tab === 'followups' && (
            !work?.followUps?.length ? <EmptyState compact icon="clock" title="No scheduled follow-ups" message="Lead follow-ups assigned to this employee appear here." /> : (
              <ul className="space-y-2">
                {work.followUps.map((f) => {
                  const late = new Date(f.scheduledDate) < new Date()
                  return (
                    <li key={f._id} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-gray-900">{f.leadId ? leadName(f.leadId) : f.type}</p>
                        <p className={cx('text-xs', late ? 'font-semibold text-red-600' : 'text-gray-500')}>{f.type} · {fmtDateTime(f.scheduledDate)}{late ? ' · Overdue' : ''}</p>
                      </div>
                    </li>
                  )
                })}
              </ul>
            )
          )}

          {tab === 'supplier' && (
            !work?.supplierFollowUps?.length ? <EmptyState compact icon="building" title="No supplier follow-ups" message="Supplier communications handled by this employee appear here." /> : (
              <ul className="space-y-2">
                {work.supplierFollowUps.map((a) => {
                  const late = a.followUpDate && new Date(a.followUpDate) < new Date()
                  return (
                    <li key={a._id}>
                      <Link to={a.supplier?._id ? `/suppliers/${a.supplier._id}?tab=communication` : '#'} className="flex items-center gap-3 rounded-xl border border-gray-200 bg-white px-3.5 py-2.5 hover:border-gray-300">
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-semibold text-gray-900">{a.subject}</p>
                          <p className={cx('truncate text-xs', late ? 'font-semibold text-red-600' : 'text-gray-500')}>{[a.supplier?.companyName, a.followUpDate && fmtDate(a.followUpDate)].filter(Boolean).join(' · ')}{late ? ' · Overdue' : ''}</p>
                        </div>
                      </Link>
                    </li>
                  )
                })}
              </ul>
            )
          )}
        </div>
      </aside>

      <TaskFormModal open={!!editing} task={editing} employees={[employee]} onClose={() => setEditing(null)} onSaved={() => { load(); onTasksChanged?.() }} />
      <ConfirmModal open={!!deleting} title="Delete task" message={`Delete "${deleting?.title}"? This cannot be undone.`} confirmLabel="Delete" onConfirm={removeTask} onClose={() => setDeleting(null)} />
    </div>
  )
}

/* ---------------- page ---------------- */
const Employees = () => {
  const { user } = useAuth()
  const isMainAdmin = user?.role === 'main_admin'
  const [view, setView] = useState('team')
  const [employees, setEmployees] = useState([])
  const [workload, setWorkload] = useState({})
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState('')
  const [dept, setDept] = useState('')
  const [statusFilter, setStatusFilter] = useState('')

  const [showForm, setShowForm] = useState(false)
  const [editingEmployee, setEditingEmployee] = useState(null)
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [permMatrix, setPermMatrix] = useState({})
  const [savingEmployee, setSavingEmployee] = useState(false)
  const [deletingEmployee, setDeletingEmployee] = useState(null)

  const [panelEmployee, setPanelEmployee] = useState(null)
  const [taskModal, setTaskModal] = useState(null) // { task, assignee }
  const [refreshKey, setRefreshKey] = useState(0)

  // Tasks board
  const [tasks, setTasks] = useState([])
  const [taskFilters, setTaskFilters] = useState({ status: 'open', assignedTo: '', priority: '', search: '' })
  const [tasksLoading, setTasksLoading] = useState(false)
  const [deletingTask, setDeletingTask] = useState(null)

  const fetchEmployees = useCallback(async () => {
    try {
      const [res, w] = await Promise.all([api.get('/api/admin/employees'), teamWorkload().catch(() => ({ data: {} }))])
      setEmployees(res.data.data || [])
      setWorkload(w.data || {})
    } catch (err) {
      toast(apiMessage(err, 'Could not load employees'), 'error')
    } finally {
      setLoading(false)
    }
  }, [])

  const fetchTasks = useCallback(async () => {
    setTasksLoading(true)
    try {
      const f = taskFilters
      const res = await listTasks({ status: f.status === 'all' ? undefined : f.status, assignedTo: f.assignedTo || undefined, priority: f.priority || undefined, search: f.search || undefined })
      setTasks(res.data || [])
    } catch (err) {
      toast(apiMessage(err, 'Could not load tasks'), 'error')
    } finally {
      setTasksLoading(false)
    }
  }, [taskFilters])

  useEffect(() => { if (isMainAdmin) fetchEmployees() }, [isMainAdmin, fetchEmployees])
  useEffect(() => { if (isMainAdmin && view === 'tasks') fetchTasks() }, [isMainAdmin, view, fetchTasks])

  const afterTaskChange = () => {
    fetchEmployees()
    if (view === 'tasks') fetchTasks()
    setRefreshKey((k) => k + 1)
  }

  /* ----- employee form ----- */
  const togglePerm = (mod, action) => {
    setPermMatrix((prev) => {
      const cur = new Set(prev[mod] || [])
      if (cur.has(action)) cur.delete(action)
      else cur.add(action)
      const next = { ...prev }
      if (cur.size) next[mod] = [...cur]
      else delete next[mod]
      return next
    })
  }
  const setAllPerms = (mode) => {
    const m = {}
    if (mode === 'full') MODULES.forEach((mod) => { m[mod.key] = [...mod.actions] })
    if (mode === 'view') MODULES.forEach((mod) => { m[mod.key] = ['view'] })
    setPermMatrix(m)
  }
  const openNewEmployee = () => {
    setEditingEmployee(null)
    setFormData(EMPTY_FORM)
    setPermMatrix({})
    setShowForm(true)
  }
  const openEditEmployee = (e) => {
    setEditingEmployee(e)
    setFormData({ firstName: e.firstName, lastName: e.lastName, email: e.email, password: '', phone: e.phone || '', department: e.department, permissions: e.permissions || [], isActive: e.isActive })
    setPermMatrix(permissionsToMatrix(e.permissions || []))
    setShowForm(true)
  }
  const saveEmployee = async () => {
    if (!formData.firstName.trim() || !formData.lastName.trim() || !formData.email.trim()) return toast('First name, last name and email are required', 'error')
    if (!editingEmployee && formData.password.length < 6) return toast('Password must be at least 6 characters', 'error')
    setSavingEmployee(true)
    try {
      const payload = { ...formData, permissions: buildPermissions(permMatrix) }
      if (editingEmployee) {
        if (!payload.password) delete payload.password
        await api.put(`/api/admin/employees/${editingEmployee._id}`, payload)
        toast('Employee updated')
      } else {
        await api.post('/api/admin/employees', payload)
        toast(`${formData.firstName} added to the team`)
      }
      setShowForm(false)
      await fetchEmployees()
      if (panelEmployee && editingEmployee && panelEmployee._id === editingEmployee._id) {
        setPanelEmployee((p) => ({ ...p, ...payload }))
      }
    } catch (err) {
      toast(apiMessage(err, 'Could not save the employee'), 'error')
    } finally {
      setSavingEmployee(false)
    }
  }
  const toggleStatus = async (e) => {
    try {
      await api.patch(`/api/admin/employees/${e._id}/toggle-status`, {})
      toast(e.isActive ? `${e.firstName} deactivated` : `${e.firstName} activated`)
      fetchEmployees()
    } catch (err) {
      toast(apiMessage(err, 'Could not change the status'), 'error')
    }
  }
  const removeEmployee = async () => {
    try {
      await api.delete(`/api/admin/employees/${deletingEmployee._id}`)
      toast('Employee deleted')
      setDeletingEmployee(null)
      fetchEmployees()
    } catch (err) {
      toast(apiMessage(err, 'Could not delete the employee'), 'error')
    }
  }
  const removeTask = async () => {
    try {
      await deleteTask(deletingTask._id)
      toast('Task deleted')
      setDeletingTask(null)
      afterTaskChange()
    } catch (err) {
      toast(apiMessage(err, 'Could not delete the task'), 'error')
    }
  }

  /* ----- derived ----- */
  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return employees.filter((e) =>
      (!dept || e.department === dept) &&
      (!statusFilter || (statusFilter === 'active' ? e.isActive : !e.isActive)) &&
      (!q || `${e.firstName} ${e.lastName} ${e.email} ${e.phone || ''}`.toLowerCase().includes(q))
    )
  }, [employees, search, dept, statusFilter])

  const totals = useMemo(() => {
    const w = Object.values(workload)
    const sum = (k) => w.reduce((s, x) => s + (x[k] || 0), 0)
    return {
      active: employees.filter((e) => e.isActive).length,
      inactive: employees.filter((e) => !e.isActive).length,
      openTasks: sum('openTasks'),
      overdueTasks: sum('overdueTasks'),
      overdue: sum('overdue'),
      leads: sum('activeLeads'),
      done30: sum('tasksDone30')
    }
  }, [employees, workload])

  if (!isMainAdmin) {
    return (
      <div className="flex h-64 flex-col items-center justify-center text-center">
        <span className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-gray-100 text-gray-400"><Icon name="shield" className="h-7 w-7" /></span>
        <h2 className="text-lg font-bold text-gray-900">Main admin only</h2>
        <p className="mt-1 text-sm text-gray-500">Employee management is restricted to the main administrator.</p>
      </div>
    )
  }

  if (loading) {
    return <div className="flex h-64 items-center justify-center"><div className="h-12 w-12 animate-spin rounded-full border-b-2 border-[#F41703]" /></div>
  }

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-2xl font-bold text-gray-900">Employees</h2>
          <p className="mt-1 text-sm text-gray-500">Your team, their workload and the tasks you assign them.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" icon="check" onClick={() => setTaskModal({ task: null, assignee: '' })} disabled={!totals.active}>Assign task</Button>
          <Button icon="plus" onClick={openNewEmployee}>Add employee</Button>
        </div>
      </div>

      {/* KPIs */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <Kpi label="Team members" value={employees.length} sub={`${totals.active} active · ${totals.inactive} inactive`} icon="users" tone="red" />
        <Kpi label="Open tasks" value={totals.openTasks} sub={`${totals.done30} completed in 30 days`} icon="check" tone="blue" />
        <Kpi label="Overdue items" value={totals.overdue} sub="Tasks and follow-ups past due" icon="alert" tone={totals.overdue ? 'amber' : 'gray'} />
        <Kpi label="Leads assigned" value={totals.leads} sub="Open leads across the team" icon="chat" tone="green" />
      </div>

      {/* View switch */}
      <div className="flex gap-1 border-b border-gray-200" role="tablist">
        {[['team', 'Team', employees.length], ['tasks', 'Tasks', totals.openTasks]].map(([k, label, n]) => (
          <button key={k} role="tab" aria-selected={view === k} onClick={() => setView(k)} className={cx('-mb-px border-b-2 px-4 py-2.5 text-sm font-semibold transition', view === k ? 'border-[#F41703] text-[#F41703]' : 'border-transparent text-gray-500 hover:text-gray-800')}>
            {label}<span className="ml-1.5 rounded-full bg-gray-100 px-1.5 text-[11px] text-gray-600">{n}</span>
          </button>
        ))}
      </div>

      {view === 'team' && (
        <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
          <div className="flex flex-col gap-3 border-b border-gray-200 p-4 sm:flex-row sm:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder="Search name, email or phone" className="sm:max-w-xs" />
            <Select value={dept} onChange={(e) => setDept(e.target.value)} placeholder="All departments" options={DEPARTMENTS} className="sm:w-48" />
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} placeholder="Any status" options={[{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }]} className="sm:w-40" />
          </div>
          {filtered.length === 0 ? (
            <EmptyState icon="users" title={employees.length ? 'No employees match' : 'No employees yet'} message={employees.length ? 'Try a different search or filter.' : 'Add your first team member to start assigning leads and tasks.'} action={!employees.length && <Button icon="plus" onClick={openNewEmployee}>Add employee</Button>} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-5 py-3">Employee</th>
                    <th className="px-5 py-3">Department</th>
                    <th className="px-5 py-3">Workload</th>
                    <th className="px-5 py-3">Access</th>
                    <th className="px-5 py-3">Status</th>
                    <th className="px-5 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {filtered.map((e) => {
                    const w = workload[e._id] || {}
                    const modules = Object.keys(permissionsToMatrix(e.permissions || [])).length
                    return (
                      <tr key={e._id} className="hover:bg-gray-50/70">
                        <td className="px-5 py-3.5">
                          <button type="button" onClick={() => setPanelEmployee(e)} className="flex items-center gap-3 text-left">
                            <Avatar name={personName(e)} />
                            <span className="min-w-0">
                              <span className="block font-semibold text-gray-900 hover:text-[#F41703]">{personName(e)}</span>
                              <span className="block truncate text-xs text-gray-500">{e.email}</span>
                              <span className="block text-[11px] text-gray-400">{timeAgo(e.lastLogin)}</span>
                            </span>
                          </button>
                        </td>
                        <td className="px-5 py-3.5 text-gray-700">{e.department || '—'}</td>
                        <td className="px-5 py-3.5">
                          <div className="flex max-w-[260px] flex-wrap gap-1">
                            <LoadChip label="tasks" value={w.openTasks || 0} />
                            <LoadChip label="leads" value={w.activeLeads || 0} />
                            <LoadChip label="follow-ups" value={(w.followUps || 0) + (w.supplierFollowUps || 0)} />
                            {w.overdue > 0 && <LoadChip label="overdue" value={w.overdue} warn />}
                          </div>
                        </td>
                        <td className="px-5 py-3.5 text-gray-600">{modules ? `${modules} module${modules === 1 ? '' : 's'}` : <span className="text-gray-500">Full access</span>}</td>
                        <td className="px-5 py-3.5"><StatusDot active={e.isActive} /></td>
                        <td className="px-5 py-3.5">
                          <div className="flex items-center justify-end gap-1">
                            <Button size="sm" variant="secondary" icon="plus" onClick={() => setTaskModal({ task: null, assignee: e._id })} disabled={!e.isActive}>Task</Button>
                            <button onClick={() => setPanelEmployee(e)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" title="View workload" aria-label={`View ${personName(e)}`}><Icon name="eye" /></button>
                            <button onClick={() => openEditEmployee(e)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" title="Edit" aria-label={`Edit ${personName(e)}`}><Icon name="edit" /></button>
                            <button onClick={() => toggleStatus(e)} className="rounded-lg p-1.5 text-gray-400 hover:bg-gray-100 hover:text-gray-700" title={e.isActive ? 'Deactivate' : 'Activate'} aria-label={e.isActive ? 'Deactivate' : 'Activate'}><Icon name={e.isActive ? 'archive' : 'restore'} /></button>
                            <button onClick={() => setDeletingEmployee(e)} className="rounded-lg p-1.5 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Delete" aria-label={`Delete ${personName(e)}`}><Icon name="trash" /></button>
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {view === 'tasks' && (
        <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
          <div className="mb-4 flex flex-col gap-3 lg:flex-row lg:items-center">
            <SearchInput value={taskFilters.search} onChange={(v) => setTaskFilters((f) => ({ ...f, search: v }))} placeholder="Search tasks" className="lg:max-w-xs" />
            <Select value={taskFilters.status} onChange={(e) => setTaskFilters((f) => ({ ...f, status: e.target.value }))} options={[{ value: 'open', label: 'Open' }, { value: 'overdue', label: 'Overdue' }, { value: 'todo', label: 'To do' }, { value: 'in_progress', label: 'In progress' }, { value: 'done', label: 'Completed' }, { value: 'cancelled', label: 'Cancelled' }, { value: 'all', label: 'All' }]} className="lg:w-40" />
            <Select value={taskFilters.assignedTo} onChange={(e) => setTaskFilters((f) => ({ ...f, assignedTo: e.target.value }))} placeholder="Everyone" options={employees.map((e) => ({ value: e._id, label: personName(e) }))} className="lg:w-52" />
            <Select value={taskFilters.priority} onChange={(e) => setTaskFilters((f) => ({ ...f, priority: e.target.value }))} placeholder="Any priority" options={Object.entries(TASK_PRIORITY).map(([value, p]) => ({ value, label: p.label }))} className="lg:w-40" />
            <span className="text-xs text-gray-500 lg:ml-auto">{tasks.length} task{tasks.length === 1 ? '' : 's'}{tasks.filter(isOverdue).length ? ` · ${tasks.filter(isOverdue).length} overdue` : ''}</span>
          </div>
          {tasksLoading ? (
            <div className="space-y-2">{[...Array(4)].map((_, i) => <div key={i} className="h-14 animate-pulse rounded-xl bg-gray-100" />)}</div>
          ) : tasks.length === 0 ? (
            <EmptyState icon="check" title="No tasks found" message="Assign a task to an employee and track it here." action={<Button icon="plus" onClick={() => setTaskModal({ task: null, assignee: '' })} disabled={!totals.active}>Assign task</Button>} />
          ) : (
            <ul className="space-y-2">
              {tasks.map((t) => (
                <TaskItem key={t._id} task={t} mode="admin" showAssignee onChanged={afterTaskChange} onEdit={(task) => setTaskModal({ task, assignee: '' })} onDelete={setDeletingTask} />
              ))}
            </ul>
          )}
        </div>
      )}

      {/* Employee profile panel */}
      {panelEmployee && (
        <EmployeePanel
          employee={employees.find((e) => e._id === panelEmployee._id) || panelEmployee}
          refreshKey={refreshKey}
          onClose={() => setPanelEmployee(null)}
          onAssign={(e) => setTaskModal({ task: null, assignee: e._id })}
          onEdit={openEditEmployee}
          onTasksChanged={() => { fetchEmployees(); if (view === 'tasks') fetchTasks() }}
        />
      )}

      <TaskFormModal open={!!taskModal} task={taskModal?.task || null} employees={employees} defaultAssignee={taskModal?.assignee} onClose={() => setTaskModal(null)} onSaved={afterTaskChange} />
      <ConfirmModal open={!!deletingTask} title="Delete task" message={`Delete "${deletingTask?.title}"? This cannot be undone.`} confirmLabel="Delete" onConfirm={removeTask} onClose={() => setDeletingTask(null)} />
      <ConfirmModal open={!!deletingEmployee} title="Delete employee" message={`Delete ${personName(deletingEmployee)}? They lose access to the admin panel. Leads, follow-ups and tasks keep their history. To keep the account, deactivate it instead.`} confirmLabel="Delete employee" onConfirm={removeEmployee} onClose={() => setDeletingEmployee(null)} />

      {/* Add / edit employee */}
      <Modal
        open={showForm}
        onClose={() => !savingEmployee && setShowForm(false)}
        size="lg"
        title={editingEmployee ? `Edit ${personName(editingEmployee)}` : 'Add employee'}
        subtitle="Profile, sign-in details and what this person can access in the admin panel."
        footer={
          <>
            <Button variant="secondary" onClick={() => setShowForm(false)} disabled={savingEmployee}>Cancel</Button>
            <Button icon="check" loading={savingEmployee} onClick={saveEmployee}>{editingEmployee ? 'Save changes' : 'Add employee'}</Button>
          </>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" required><Input value={formData.firstName} onChange={(e) => setFormData({ ...formData, firstName: e.target.value })} autoFocus /></Field>
            <Field label="Last name" required><Input value={formData.lastName} onChange={(e) => setFormData({ ...formData, lastName: e.target.value })} /></Field>
            <Field label="Email" required hint="Used to sign in"><Input type="email" inputMode="email" value={formData.email} onChange={(e) => setFormData({ ...formData, email: e.target.value })} /></Field>
            <Field label="Phone"><Input type="tel" inputMode="tel" value={formData.phone} onChange={(e) => setFormData({ ...formData, phone: e.target.value })} /></Field>
            <Field label={editingEmployee ? 'New password' : 'Password'} required={!editingEmployee} hint={editingEmployee ? 'Leave blank to keep the current password' : 'At least 6 characters'}>
              <Input type="password" autoComplete="new-password" value={formData.password} onChange={(e) => setFormData({ ...formData, password: e.target.value })} />
            </Field>
            <Field label="Department" required>
              <Select value={formData.department} onChange={(e) => setFormData({ ...formData, department: e.target.value })} options={DEPARTMENTS} />
            </Field>
          </div>

          <div className="rounded-xl border border-gray-200">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-gray-200 bg-gray-50 px-4 py-2.5">
              <p className="text-sm font-semibold text-gray-800">Panel access & permissions</p>
              <div className="flex gap-2">
                <button type="button" onClick={() => setAllPerms('full')} className="rounded-md bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-600 hover:bg-red-100">Full access</button>
                <button type="button" onClick={() => setAllPerms('view')} className="rounded-md bg-blue-50 px-2.5 py-1 text-xs font-semibold text-blue-600 hover:bg-blue-100">View only</button>
                <button type="button" onClick={() => setAllPerms('clear')} className="rounded-md bg-gray-100 px-2.5 py-1 text-xs font-semibold text-gray-600 hover:bg-gray-200">Unrestricted</button>
              </div>
            </div>
            <p className="border-b border-gray-100 bg-amber-50/60 px-4 py-1.5 text-[11px] text-amber-700">Nothing selected means unrestricted full access. Select specific permissions to limit what this employee can do.</p>
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead>
                  <tr className="border-b border-gray-100 text-left text-[11px] font-semibold uppercase tracking-wide text-gray-500">
                    <th className="px-4 py-2">Module</th>
                    {ALL_ACTIONS.map((a) => <th key={a} className="px-3 py-2 text-center">{ACTION_LABELS[a]}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {MODULES.map((mod) => (
                    <tr key={mod.key} className="border-b border-gray-50 last:border-0">
                      <td className="px-4 py-1.5 text-sm font-medium text-gray-700">{mod.label}</td>
                      {ALL_ACTIONS.map((a) => {
                        const supported = mod.actions.includes(a)
                        const checked = supported && (permMatrix[mod.key] || []).includes(a)
                        return (
                          <td key={a} className="px-3 py-1.5 text-center">
                            <input type="checkbox" disabled={!supported} checked={!!checked} onChange={() => togglePerm(mod.key, a)} aria-label={`${mod.label}: ${ACTION_LABELS[a]}`} className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500 disabled:opacity-30" />
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <label className="flex items-center gap-2 text-sm font-medium text-gray-700">
            <input type="checkbox" checked={formData.isActive} onChange={(e) => setFormData({ ...formData, isActive: e.target.checked })} className="h-4 w-4 rounded border-gray-300 text-red-600 focus:ring-red-500" />
            Active (can sign in)
          </label>
        </div>
      </Modal>
    </div>
  )
}

export default Employees
