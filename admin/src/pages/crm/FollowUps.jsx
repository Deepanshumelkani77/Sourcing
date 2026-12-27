import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import api from '../../config/axios'
import { useAuth } from '../../context/AuthProvider'
import { can, FULL_ACCESS_ROLES } from '../../utils/permissions'
import { useNotice } from '../../components/ops/OpsUI'
import { FollowUpAgenda, FollowUpHistory, LeadPickerModal, ScheduleFollowUpModal, TIcon } from './leadTools'

const FollowUps = () => {
  const { user } = useAuth()
  const navigate = useNavigate()
  const perm = (a) => can(user, 'followups', a)
  const isManager = FULL_ACCESS_ROLES.includes(user?.role)
  const [show, noticeNode] = useNotice()
  const notify = useCallback((type, msg) => show(msg, type), [show])
  const [tab, setTab] = useState('open')
  const [leads, setLeads] = useState([])
  const [employees, setEmployees] = useState([])
  const [picking, setPicking] = useState(false)
  const [scheduleFor, setScheduleFor] = useState(null)
  const [agendaKey, setAgendaKey] = useState(0)

  const loadLeads = useCallback(() => {
    if (!can(user, 'leads', 'view')) return
    api.get('/api/crm/leads').then((r) => setLeads(r.data?.data || [])).catch(() => {})
  }, [user])

  useEffect(() => {
    loadLeads()
    api.get('/api/crm/employees?forAssignment=true').then((r) => setEmployees(r.data?.data || [])).catch(() => {})
  }, [loadLeads])

  const openLead = (id) => (can(user, 'leads', 'view') ? navigate(`/crm/leads?open=${id}`) : null)
  const notScheduled = useMemo(() => leads.filter((l) => !['Won', 'Lost', 'Junk', 'Duplicate'].includes(l.status) && !l.followUpDate).length, [leads])

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight text-gray-900">Follow-ups</h2>
          <p className="mt-1 text-sm text-gray-500">
            Plan, complete and review every customer touch-point
            {notScheduled > 0 && (
              <> · <button type="button" onClick={() => navigate('/crm/leads')} className="font-semibold text-amber-700 hover:underline">{notScheduled} open lead{notScheduled === 1 ? '' : 's'} with no follow-up</button></>
            )}
          </p>
        </div>
        {perm('create') && can(user, 'leads', 'view') && (
          <button type="button" onClick={() => setPicking(true)} className="inline-flex items-center gap-2 self-start rounded-xl bg-gradient-to-r from-[#F41703] to-[#F97316] px-5 py-2.5 text-sm font-semibold text-white shadow-md shadow-[#F41703]/25 transition hover:shadow-lg">
            <TIcon name="calendar" /> Schedule follow-up
          </button>
        )}
      </div>

      <div className="inline-flex rounded-xl border border-gray-200 bg-white p-1 shadow-sm" role="tablist" aria-label="Follow-up views">
        {[['open', 'Upcoming & overdue', 'clock'], ['history', 'History & results', 'check']].map(([k, label, icon]) => (
          <button key={k} type="button" role="tab" aria-selected={tab === k} onClick={() => setTab(k)}
            className={`inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition ${tab === k ? 'bg-gradient-to-r from-[#F41703] to-[#F97316] text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50 hover:text-gray-900'}`}>
            <TIcon name={icon} /> {label}
          </button>
        ))}
      </div>

      {tab === 'open' ? (
        <FollowUpAgenda key={agendaKey} user={user} isManager={isManager} leads={leads} employees={employees} canEdit={perm('edit')} onOpenLead={openLead} notify={notify} onChanged={loadLeads} />
      ) : (
        <FollowUpHistory user={user} isManager={isManager} leads={leads} employees={employees} onOpenLead={openLead} />
      )}

      {picking && <LeadPickerModal leads={leads} onClose={() => setPicking(false)} onPick={(l) => { setPicking(false); setScheduleFor(l) }} />}
      {scheduleFor && (
        <ScheduleFollowUpModal
          lead={scheduleFor}
          employees={employees}
          onClose={() => setScheduleFor(null)}
          onSaved={(msg) => { notify('success', msg); setAgendaKey((k) => k + 1); setTab('open'); loadLeads() }}
        />
      )}
      {noticeNode}
    </div>
  )
}

export default FollowUps
