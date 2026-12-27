import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import api from '../config/axios'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'
import MySupplierFollowUps from '../components/suppliers/MySupplierFollowUps'
import MyTasks from '../components/tasks/MyTasks'

const CLOSED = ['Won', 'Lost', 'Junk', 'Duplicate']

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')
const fmtDateTime = (d) => (d ? new Date(d).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '')
const leadName = (l) => (l.customerName || `${l.firstName || ''} ${l.lastName || ''}`.trim() || 'Unnamed lead')

const statusPill = (s) => {
  const map = {
    New: 'bg-blue-50 text-blue-700 ring-blue-600/20',
    Contacted: 'bg-cyan-50 text-cyan-700 ring-cyan-600/20',
    'Follow-Up': 'bg-amber-50 text-amber-700 ring-amber-600/20',
    Interested: 'bg-purple-50 text-purple-700 ring-purple-600/20',
    'Site Visit': 'bg-indigo-50 text-indigo-700 ring-indigo-600/20',
    'Quotation Sent': 'bg-violet-50 text-violet-700 ring-violet-600/20',
    Negotiation: 'bg-fuchsia-50 text-fuchsia-700 ring-fuchsia-600/20',
    Qualified: 'bg-emerald-50 text-emerald-700 ring-emerald-600/20',
    Won: 'bg-green-50 text-green-700 ring-green-600/20',
    Lost: 'bg-red-50 text-red-700 ring-red-600/20',
    Junk: 'bg-gray-100 text-gray-500 ring-gray-500/20',
    Duplicate: 'bg-gray-100 text-gray-500 ring-gray-500/20'
  }
  return map[s] || 'bg-gray-100 text-gray-600 ring-gray-500/20'
}

const fuStatusPill = (s) => ({
  Scheduled: 'bg-blue-50 text-blue-700 ring-blue-600/20',
  Completed: 'bg-green-50 text-green-700 ring-green-600/20',
  Missed: 'bg-red-50 text-red-700 ring-red-600/20',
  Cancelled: 'bg-gray-100 text-gray-500 ring-gray-500/20'
}[s] || 'bg-gray-100 text-gray-600 ring-gray-500/20')

const TYPE_ICON = { Call: '📞', Email: '✉️', WhatsApp: '💬', Meeting: '🤝', Visit: '📍', Other: '•' }

const Card = ({ title, subtitle, action, children }) => (
  <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-center justify-between gap-3">
      <div>
        <h3 className="font-bold text-gray-900">{title}</h3>
        {subtitle && <p className="text-xs text-gray-500">{subtitle}</p>}
      </div>
      {action}
    </div>
    {children}
  </section>
)

const EmployeeDashboard = () => {
  const { user } = useAuth()
  const [followUps, setFollowUps] = useState([])
  const [leads, setLeads] = useState([])
  const [loading, setLoading] = useState(true)
  const [supplierOpen, setSupplierOpen] = useState(null)
  const [taskCounts, setTaskCounts] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    try {
      const [fuRes, leadRes] = await Promise.all([
        api.get('/api/crm/followups', { params: { assignedTo: user?.id } }),
        api.get('/api/crm/leads', { params: { assignedTo: user?.id } })
      ])
      setFollowUps(fuRes.data?.data || [])
      setLeads(leadRes.data?.data || [])
    } catch (e) {
      console.error('Employee dashboard load failed:', e)
    } finally {
      setLoading(false)
    }
  }, [user?.id])

  useEffect(() => { load() }, [load])

  const stats = useMemo(() => {
    const now = new Date()
    const todayEnd = new Date(now); todayEnd.setHours(23, 59, 59, 999)
    const weekEnd = new Date(now); weekEnd.setDate(weekEnd.getDate() + 7)
    const scheduled = followUps.filter((f) => f.status === 'Scheduled')
    return {
      today: scheduled.filter((f) => new Date(f.scheduledDate) <= todayEnd).length,
      overdue: scheduled.filter((f) => new Date(f.scheduledDate) < now).length,
      week: scheduled.filter((f) => { const d = new Date(f.scheduledDate); return d >= now && d <= weekEnd }).length,
      supplier: supplierOpen,
      tasks: taskCounts ? taskCounts.open : null,
      leads: leads.filter((l) => !CLOSED.includes(l.status) && !CLOSED.includes(l.qualificationStatus)).length
    }
  }, [followUps, leads, supplierOpen, taskCounts])

  const upcoming = useMemo(
    () => [...followUps].filter((f) => f.status === 'Scheduled').sort((a, b) => new Date(a.scheduledDate) - new Date(b.scheduledDate)).slice(0, 8),
    [followUps]
  )
  const myLeads = useMemo(() => [...leads].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0)).slice(0, 8), [leads])

  const hour = new Date().getHours()
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
  const today = new Date().toLocaleDateString('en-US', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

  const statCards = [
    { label: 'Open tasks', value: stats.tasks ?? '–', sub: taskCounts?.overdue ? `${taskCounts.overdue} overdue` : '', color: '#2563EB', icon: 'M9 5H7a2 2 0 00-2 2v12a2 2 0 002 2h10a2 2 0 002-2V7a2 2 0 00-2-2h-2M9 5a2 2 0 002 2h2a2 2 0 002-2M9 5a2 2 0 012-2h2a2 2 0 012 2m-6 9l2 2 4-4' },
    { label: 'Follow-ups today', value: stats.today, color: '#F41703', icon: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z' },
    { label: 'Overdue', value: stats.overdue, color: '#DC2626', icon: 'M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z' },
    { label: 'Next 7 days', value: stats.week, color: '#D97706', icon: 'M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z' },
    { label: 'Supplier follow-ups', value: stats.supplier ?? '–', color: '#7C3AED', icon: 'M19 21V5a2 2 0 00-2-2H7a2 2 0 00-2 2v16m14 0h2m-2 0h-5m-9 0H3m2 0h5M9 7h1m-1 4h1m4-4h1m-1 4h1m-5 10v-5a1 1 0 011-1h2a1 1 0 011 1v5m-4 0h4' },
    { label: 'My active leads', value: stats.leads, color: '#059669', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0z' }
  ]

  return (
    <div className="space-y-6">
      {/* Greeting */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-gray-900">{greeting}, {user?.firstName || 'there'}</h1>
          <p className="mt-1 text-sm text-gray-500">
            {today}
            {user?.department ? <span className="ml-2 rounded-full bg-[#F41703]/10 px-2.5 py-0.5 text-xs font-semibold text-[#F41703]">{user.department}</span> : null}
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/crm/leads" className="rounded-xl bg-[#F41703] px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-[#d31402]">My Leads</Link>
          <Link to="/crm/followups" className="rounded-xl border border-gray-200 bg-white px-4 py-2.5 text-sm font-semibold text-gray-700 shadow-sm hover:border-[#F41703] hover:text-[#F41703]">Follow-ups</Link>
        </div>
      </div>

      {/* Stat cards */}
      <div className="grid grid-cols-2 gap-4 md:grid-cols-3 xl:grid-cols-6">
        {statCards.map((c) => (
          <div key={c.label} className="relative flex items-center gap-3 overflow-hidden rounded-xl border border-gray-200 bg-white px-4 py-3 shadow-sm">
            <span className="pointer-events-none absolute -right-6 -top-6 h-16 w-16 rounded-full opacity-10" style={{ background: c.color }} />
            <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg" style={{ background: `${c.color}18`, color: c.color }}>
              <svg className="h-5 w-5" fill="none" stroke="currentColor" viewBox="0 0 24 24"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d={c.icon} /></svg>
            </span>
            <span className="min-w-0">
              <span className="block text-[11px] font-semibold uppercase tracking-wide text-gray-500">{c.label}</span>
              <span className="text-xl font-extrabold text-gray-900">{loading ? '–' : c.value}</span>
              {c.sub && <span className="ml-1.5 text-[11px] font-semibold text-red-600">{c.sub}</span>}
            </span>
          </div>
        ))}
      </div>

      {/* Tasks assigned by the main admin */}
      <MyTasks onCountChange={setTaskCounts} />

      {/* Supplier communications this employee handles */}
      <MySupplierFollowUps canOpenSupplier={can(user, 'suppliers', 'view')} onCountChange={setSupplierOpen} />

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Upcoming follow-ups */}
        <Card title="My upcoming follow-ups" subtitle="Scheduled follow-ups assigned to you" action={<Link to="/crm/followups" className="text-xs font-semibold text-[#F41703] hover:underline">View all</Link>}>
          {loading ? (
            <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100" />)}</div>
          ) : upcoming.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">No follow-ups scheduled. Open a lead to schedule one.</p>
          ) : (
            <ul className="space-y-2">
              {upcoming.map((fu) => {
                const overdue = fu.status === 'Scheduled' && new Date(fu.scheduledDate) < new Date()
                const leadObj = fu.leadId && typeof fu.leadId === 'object' ? fu.leadId : null
                return (
                  <li key={fu._id} className="flex items-center gap-3 rounded-xl border border-gray-200 px-3.5 py-2.5">
                    <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-base">{TYPE_ICON[fu.type] || '•'}</span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">{leadObj ? leadName(leadObj) : fu.type}</p>
                      <p className={`text-xs ${overdue ? 'font-semibold text-red-600' : 'text-gray-500'}`}>{fmtDateTime(fu.scheduledDate)}{overdue ? ' · Overdue' : ''}</p>
                    </div>
                    <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${fuStatusPill(fu.status)}`}>{fu.status}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        {/* My leads */}
        <Card title="My leads" subtitle="Leads assigned to you" action={<Link to="/crm/leads" className="text-xs font-semibold text-[#F41703] hover:underline">View all</Link>}>
          {loading ? (
            <div className="space-y-3">{[...Array(4)].map((_, i) => <div key={i} className="h-12 animate-pulse rounded-lg bg-gray-100" />)}</div>
          ) : myLeads.length === 0 ? (
            <p className="py-8 text-center text-sm text-gray-500">No leads assigned to you yet.</p>
          ) : (
            <ul className="space-y-2">
              {myLeads.map((l) => {
                const st = l.qualificationStatus || l.status
                return (
                  <li key={l._id} className="flex items-center gap-3 rounded-xl border border-gray-200 px-3.5 py-2.5">
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">{leadName(l)}</p>
                      <p className="truncate text-xs text-gray-500">{l.companyName || l.leadNumber || ''}{l.followUpDate ? ` · Follow-up ${fmtDate(l.followUpDate)}` : ''}</p>
                    </div>
                    <span className={`flex-shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ring-1 ${statusPill(st)}`}>{st}</span>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

export default EmployeeDashboard
