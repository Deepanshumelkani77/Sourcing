import React, { useEffect, useMemo, useState } from 'react'
import { getAllJobs, createJob, updateJob, deleteJob } from '../services/jobApi'
import { useAuth } from '../context/AuthProvider'
import { can } from '../utils/permissions'
import {
  BRAND, CONTROL, LABEL, Icon, Modal, ConfirmDialog, Button, IconButton, StatusPill,
  PageHeader, EmptyState, ErrorBanner, useNotice, formatDate
} from '../components/ops/OpsUI'

const STATUSES = [
  { value: 'Active', label: 'Active', tone: 'done', strip: 'from-emerald-400 to-emerald-500', hint: 'Visible on the careers page' },
  { value: 'Draft', label: 'Draft', tone: 'warn', strip: 'from-amber-300 to-amber-400', hint: 'Only visible to admins' },
  { value: 'Closed', label: 'Closed', tone: 'neutral', strip: 'from-gray-300 to-gray-400', hint: 'No longer accepting applications' }
]
const STATUS_MAP = Object.fromEntries(STATUSES.map(s => [s.value, s]))
const EMPLOYMENT_TYPES = ['Full-time', 'Part-time', 'Contract', 'Internship', 'Remote']
const EXPERIENCE_LEVELS = ['Entry-level', 'Mid-level', 'Senior', 'Lead', 'Executive']

const LIST_FIELDS = [
  { key: 'responsibilities', label: 'Responsibilities', single: 'responsibility', placeholder: 'e.g. Coordinate with suppliers in China', icon: 'checkCircle' },
  { key: 'requirements', label: 'Requirements', single: 'requirement', placeholder: 'e.g. 3+ years in procurement', icon: 'shield' },
  { key: 'skills', label: 'Skills', single: 'skill', placeholder: 'e.g. Negotiation', icon: 'star' },
  { key: 'benefits', label: 'Benefits', single: 'benefit', placeholder: 'e.g. Health insurance', icon: 'flag' }
]

const EMPTY_FORM = {
  title: '',
  department: '',
  location: '',
  employmentType: 'Full-time',
  experienceLevel: 'Entry-level',
  salary: '',
  description: '',
  requirements: [''],
  responsibilities: [''],
  benefits: [''],
  skills: [''],
  applicationDeadline: '',
  status: 'Active',
  applicationEmail: '',
  applicationUrl: ''
}

const daysUntil = (date) => {
  if (!date) return null
  const d = new Date(date)
  if (Number.isNaN(d.getTime())) return null
  const today = new Date(); today.setHours(0, 0, 0, 0)
  d.setHours(0, 0, 0, 0)
  return Math.round((d - today) / 86400000)
}

const DeadlineHint = ({ date, status }) => {
  const days = daysUntil(date)
  if (days === null) return <span className="text-gray-400">No deadline</span>
  if (status === 'Closed') return <span className="text-gray-500">Closed · deadline {formatDate(date)}</span>
  if (days < 0) return <span className="font-semibold text-red-600">Deadline passed {Math.abs(days)}d ago</span>
  if (days === 0) return <span className="font-semibold text-amber-600">Closes today</span>
  if (days <= 7) return <span className="font-semibold text-amber-600">Closes in {days} day{days === 1 ? '' : 's'}</span>
  return <span className="text-gray-600">Closes {formatDate(date)}</span>
}

const Meta = ({ icon, children }) => (
  <span className="inline-flex items-center gap-1.5 rounded-lg bg-gray-50 px-2.5 py-1 text-xs font-medium text-gray-600 ring-1 ring-gray-100">
    <Icon name={icon} className="h-3.5 w-3.5 text-gray-400" />{children}
  </span>
)

const FormSection = ({ step, title, text, children }) => (
  <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-3">
      <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${BRAND}`}>{step}</span>
      <div>
        <h3 className="text-sm font-bold text-gray-900">{title}</h3>
        {text && <p className="text-xs text-gray-500">{text}</p>}
      </div>
    </div>
    {children}
  </section>
)

const ListEditor = ({ field, items, onChange, onAdd, onRemove }) => {
  const filled = items.filter(i => i.trim()).length
  return (
    <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
      <div className="mb-3 flex items-center justify-between">
        <span className="flex items-center gap-2 text-sm font-semibold text-gray-800">
          <span className="text-[#F41703]"><Icon name={field.icon} /></span>{field.label}
        </span>
        <span className="rounded-full bg-white px-2 py-0.5 text-[11px] font-semibold text-gray-500 ring-1 ring-gray-200">{filled}</span>
      </div>
      <div className="space-y-2">
        {items.map((item, index) => (
          <div key={index} className="flex items-center gap-2">
            <span className="w-5 flex-shrink-0 text-right text-xs font-semibold text-gray-400">{index + 1}.</span>
            <input
              type="text"
              value={item}
              onChange={(e) => onChange(field.key, index, e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); onAdd(field.key) } }}
              className={CONTROL}
              placeholder={field.placeholder}
            />
            {items.length > 1 && (
              <button type="button" onClick={() => onRemove(field.key, index)} aria-label={`Remove ${field.label} ${index + 1}`}
                className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-600">
                <Icon name="close" />
              </button>
            )}
          </div>
        ))}
      </div>
      <button type="button" onClick={() => onAdd(field.key)} className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-[#F41703] hover:underline">
        <Icon name="plus" className="h-3.5 w-3.5" />Add {field.single}
      </button>
    </div>
  )
}

const CardSkeleton = () => (
  <div className="grid gap-4 xl:grid-cols-2">
    {Array.from({ length: 4 }).map((_, i) => (
      <div key={i} className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
        <div className="h-4 w-1/2 animate-pulse rounded bg-gray-100" />
        <div className="mt-2 h-3 w-1/4 animate-pulse rounded bg-gray-100" />
        <div className="mt-4 flex gap-2">{[1, 2, 3].map(k => <div key={k} className="h-6 w-20 animate-pulse rounded-lg bg-gray-100" />)}</div>
        <div className="mt-4 h-3 w-full animate-pulse rounded bg-gray-100" />
        <div className="mt-2 h-3 w-4/5 animate-pulse rounded bg-gray-100" />
      </div>
    ))}
  </div>
)

const AdminJobs = () => {
  const { user } = useAuth()
  const perm = (m, a = 'view') => can(user, m, a)
  const [notify, noticeNode] = useNotice()
  const [jobs, setJobs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [showModal, setShowModal] = useState(false)
  const [editingJob, setEditingJob] = useState(null)
  const [submitting, setSubmitting] = useState(false)
  const [formError, setFormError] = useState('')
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [deleteTarget, setDeleteTarget] = useState(null)
  const [deleting, setDeleting] = useState(false)
  const [statusBusy, setStatusBusy] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')
  const [department, setDepartment] = useState('')

  useEffect(() => {
    fetchJobs()
  }, [])

  const fetchJobs = async () => {
    try {
      setLoading(true)
      const result = await getAllJobs()
      if (result.success) {
        setJobs(result.jobs || [])
        setError('')
      } else {
        setError(result.message || 'Failed to fetch jobs')
      }
    } catch (err) {
      setError(err.message || 'Failed to fetch jobs')
    } finally {
      setLoading(false)
    }
  }

  const counts = useMemo(() => {
    const c = { all: jobs.length, Active: 0, Draft: 0, Closed: 0, closingSoon: 0 }
    jobs.forEach(j => {
      if (c[j.status] !== undefined) c[j.status] += 1
      const d = daysUntil(j.applicationDeadline)
      if (j.status === 'Active' && d !== null && d >= 0 && d <= 7) c.closingSoon += 1
    })
    return c
  }, [jobs])

  const departments = useMemo(
    () => [...new Set(jobs.map(j => (j.department || '').trim()).filter(Boolean))].sort(),
    [jobs]
  )

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase()
    return jobs.filter(j => {
      if (statusFilter && j.status !== statusFilter) return false
      if (department && (j.department || '').trim() !== department) return false
      if (!q) return true
      return [j.title, j.department, j.location, j.employmentType, j.experienceLevel, ...(j.skills || [])]
        .some(v => (v || '').toLowerCase().includes(q))
    })
  }, [jobs, statusFilter, department, search])

  const hasFilters = statusFilter || department || search.trim()
  const clearFilters = () => { setStatusFilter(''); setDepartment(''); setSearch('') }

  const handleAddJob = () => {
    setEditingJob(null)
    setFormData({ ...EMPTY_FORM, requirements: [''], responsibilities: [''], benefits: [''], skills: [''] })
    setFormError('')
    setShowModal(true)
  }

  const handleEditJob = (job) => {
    setEditingJob(job)
    setFormData({
      title: job.title || '',
      department: job.department || '',
      location: job.location || '',
      employmentType: job.employmentType || 'Full-time',
      experienceLevel: job.experienceLevel || 'Entry-level',
      salary: job.salary || '',
      description: job.description || '',
      requirements: job.requirements?.length > 0 ? job.requirements : [''],
      responsibilities: job.responsibilities?.length > 0 ? job.responsibilities : [''],
      benefits: job.benefits?.length > 0 ? job.benefits : [''],
      skills: job.skills?.length > 0 ? job.skills : [''],
      applicationDeadline: job.applicationDeadline ? job.applicationDeadline.split('T')[0] : '',
      status: job.status || 'Active',
      applicationEmail: job.applicationEmail || '',
      applicationUrl: job.applicationUrl || ''
    })
    setFormError('')
    setShowModal(true)
  }

  const handleDeleteJob = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      const result = await deleteJob(deleteTarget._id)
      if (result.success) {
        setJobs(prev => prev.filter(j => j._id !== deleteTarget._id))
        notify(`“${deleteTarget.title}” was deleted`)
        setDeleteTarget(null)
      } else {
        notify(result.message || 'Failed to delete job', 'error')
      }
    } catch (err) {
      notify(err.message || 'Failed to delete job', 'error')
    } finally {
      setDeleting(false)
    }
  }

  const handleQuickStatus = async (job, status) => {
    if (status === job.status) return
    setStatusBusy(job._id)
    try {
      const result = await updateJob(job._id, { status })
      if (result.success) {
        setJobs(prev => prev.map(j => j._id === job._id ? (result.job || { ...j, status }) : j))
        notify(`“${job.title}” is now ${status.toLowerCase()}`)
      } else {
        notify(result.message || 'Failed to update status', 'error')
      }
    } catch (err) {
      notify(err.message || 'Failed to update status', 'error')
    } finally {
      setStatusBusy('')
    }
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!formData.title.trim() || !formData.department.trim() || !formData.location.trim() || !formData.description.trim()) {
      setFormError('Please fill in the job title, department, location and description.')
      return
    }
    setFormError('')
    setSubmitting(true)

    try {
      const data = {
        ...formData,
        requirements: formData.requirements.filter(r => r.trim()),
        responsibilities: formData.responsibilities.filter(r => r.trim()),
        benefits: formData.benefits.filter(r => r.trim()),
        skills: formData.skills.filter(r => r.trim()),
        applicationDeadline: formData.applicationDeadline ? new Date(formData.applicationDeadline) : null
      }

      let result
      if (editingJob) {
        result = await updateJob(editingJob._id, data)
        if (result.success) {
          setJobs(prev => prev.map(j => j._id === editingJob._id ? result.job : j))
        }
      } else {
        result = await createJob(data)
        if (result.success) {
          setJobs(prev => [result.job, ...prev])
        }
      }

      if (result.success) {
        setShowModal(false)
        notify(editingJob ? 'Job updated' : 'Job created')
      } else {
        setFormError(result.message || 'Failed to save job')
      }
    } catch (err) {
      setFormError(err.message || 'Failed to save job')
    } finally {
      setSubmitting(false)
    }
  }

  const handleArrayChange = (field, index, value) => {
    setFormData(prev => {
      const arr = [...prev[field]]
      arr[index] = value
      return { ...prev, [field]: arr }
    })
  }

  const addArrayItem = (field) => {
    setFormData(prev => ({ ...prev, [field]: [...prev[field], ''] }))
  }

  const removeArrayItem = (field, index) => {
    setFormData(prev => ({ ...prev, [field]: prev[field].filter((_, i) => i !== index) }))
  }

  const set = (key) => (e) => { setFormError(''); setFormData(prev => ({ ...prev, [key]: e.target.value })) }

  const subtitle = loading ? 'Loading positions…' : (
    <span>
      <b className="text-gray-800">{counts.Active}</b> open position{counts.Active === 1 ? '' : 's'}
      <span className="mx-1.5 text-gray-300">·</span>{counts.Draft} draft{counts.Draft === 1 ? '' : 's'}
      <span className="mx-1.5 text-gray-300">·</span>{counts.Closed} closed
      {counts.closingSoon > 0 && <><span className="mx-1.5 text-gray-300">·</span><span className="font-semibold text-amber-600">{counts.closingSoon} closing within 7 days</span></>}
    </span>
  )

  const tabs = [
    { value: '', label: 'All jobs', count: counts.all },
    ...STATUSES.map(s => ({ value: s.value, label: s.label, count: counts[s.value], tone: s.tone }))
  ]

  return (
    <div className="space-y-5">
      <PageHeader
        title="Careers"
        subtitle={subtitle}
        actions={perm('careers', 'create') && <Button icon="plus" onClick={handleAddJob}>Add job opening</Button>}
      />

      {/* Toolbar */}
      <div className="rounded-2xl border border-gray-100 bg-white p-3 shadow-sm">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex flex-wrap gap-1 rounded-xl bg-gray-100/80 p-1">
            {tabs.map(t => {
              const active = statusFilter === t.value
              return (
                <button key={t.label} type="button" onClick={() => setStatusFilter(t.value)}
                  className={`inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-sm font-semibold transition ${active ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}>
                  {t.label}
                  <span className={`rounded-full px-1.5 text-[11px] ${active ? `${BRAND} text-white` : 'bg-white text-gray-500'}`}>{t.count}</span>
                </button>
              )
            })}
          </div>
          <div className="relative min-w-[220px] flex-1">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name="search" /></span>
            <input type="text" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search title, location, skill…" className={`${CONTROL} h-10 pl-9`} />
          </div>
          <div className="w-52">
            <select value={department} onChange={(e) => setDepartment(e.target.value)} className={`${CONTROL} h-10`} aria-label="Department">
              <option value="">All departments</option>
              {departments.map(d => <option key={d} value={d}>{d}</option>)}
            </select>
          </div>
        </div>
        {hasFilters && !loading && (
          <div className="mt-2 flex items-center justify-between px-1 text-xs text-gray-500">
            <span>Showing {filtered.length} of {jobs.length} jobs</span>
            <button type="button" onClick={clearFilters} className="font-semibold text-[#F41703] hover:underline">Clear filters</button>
          </div>
        )}
      </div>

      {error && <ErrorBanner message={error} onRetry={fetchJobs} />}

      {loading ? <CardSkeleton /> : filtered.length === 0 ? (
        <div className="rounded-2xl border border-gray-100 bg-white shadow-sm">
          {jobs.length === 0 ? (
            <EmptyState icon="briefcase" title="No job openings yet" text="Create your first opening and it will appear on the careers page once it is active.">
              {perm('careers', 'create') && <Button icon="plus" onClick={handleAddJob}>Add job opening</Button>}
            </EmptyState>
          ) : (
            <EmptyState icon="search" title="No jobs match your filters" text="Try a different search or clear the filters.">
              <Button variant="secondary" onClick={clearFilters}>Clear filters</Button>
            </EmptyState>
          )}
        </div>
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {filtered.map(job => {
            const st = STATUS_MAP[job.status] || STATUS_MAP.Draft
            const skills = (job.skills || []).filter(Boolean)
            return (
              <article key={job._id}
                className={`group relative flex flex-col overflow-hidden rounded-2xl border bg-white shadow-sm transition duration-200 hover:-translate-y-0.5 hover:shadow-lg hover:shadow-orange-500/10 ${job.status === 'Closed' ? 'border-dashed border-gray-200' : 'border-gray-200/80'}`}>
                <div className={`h-1 bg-gradient-to-r ${st.strip}`} />
                <div className="flex flex-1 flex-col p-5">
                  <div className="flex items-start gap-3">
                    <span className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-xl ${job.status === 'Active' ? 'bg-red-50 text-[#F41703]' : 'bg-gray-100 text-gray-400'}`}>
                      <Icon name="briefcase" className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <h3 className={`truncate text-base font-bold ${job.status === 'Closed' ? 'text-gray-500' : 'text-gray-900'}`} title={job.title}>{job.title}</h3>
                      <p className="truncate text-sm text-gray-500">{job.department || 'No department'}</p>
                    </div>
                    <StatusPill label={st.label} tone={st.tone} />
                  </div>

                  <div className="mt-4 flex flex-wrap gap-1.5">
                    {job.location && <Meta icon="pin">{job.location}</Meta>}
                    {job.employmentType && <Meta icon="clock">{job.employmentType}</Meta>}
                    {job.experienceLevel && <Meta icon="user">{job.experienceLevel}</Meta>}
                    {job.salary && <Meta icon="money">{job.salary}</Meta>}
                  </div>

                  {job.description && <p className="mt-3 line-clamp-2 text-sm leading-relaxed text-gray-600">{job.description}</p>}

                  {skills.length > 0 && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {skills.slice(0, 5).map((s, i) => (
                        <span key={i} className="rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700 ring-1 ring-orange-100">{s}</span>
                      ))}
                      {skills.length > 5 && <span className="rounded-full bg-gray-100 px-2.5 py-0.5 text-[11px] font-semibold text-gray-500">+{skills.length - 5}</span>}
                    </div>
                  )}

                  <div className="mt-auto pt-4">
                    <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-gray-100 pt-3 text-xs">
                      <span className="inline-flex items-center gap-1.5"><Icon name="calendar" className="h-3.5 w-3.5 text-gray-400" /><DeadlineHint date={job.applicationDeadline} status={job.status} /></span>
                      <span className="text-gray-400">Posted {formatDate(job.createdAt)}</span>
                      <div className="ml-auto flex items-center gap-1.5">
                        {perm('careers', 'edit') && (
                          <select value={job.status} disabled={statusBusy === job._id} onChange={(e) => handleQuickStatus(job, e.target.value)}
                            aria-label={`Status of ${job.title}`}
                            className="h-8 rounded-lg border border-gray-200 bg-white px-2 text-xs font-semibold text-gray-700 outline-none transition focus:border-[#F41703] disabled:opacity-60">
                            {STATUSES.map(s => <option key={s.value} value={s.value}>{statusBusy === job._id && s.value === job.status ? 'Saving…' : s.label}</option>)}
                          </select>
                        )}
                        {perm('careers', 'edit') && <IconButton icon="edit" label={`Edit ${job.title}`} onClick={() => handleEditJob(job)} />}
                        {perm('careers', 'delete') && <IconButton icon="trash" tone="danger" label={`Delete ${job.title}`} onClick={() => setDeleteTarget(job)} />}
                      </div>
                    </div>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {showModal && (
        <Modal
          title={editingJob ? 'Edit job opening' : 'New job opening'}
          subtitle={editingJob ? editingJob.title : 'Fill in the details candidates will see on the careers page'}
          icon="briefcase"
          size="max-w-4xl"
          closeOnBackdrop={false}
          onClose={() => !submitting && setShowModal(false)}
          footer={
            <>
              {formError && <span className="mr-auto flex items-center gap-1.5 self-center text-sm font-medium text-red-600"><Icon name="alert" />{formError}</span>}
              <Button variant="secondary" onClick={() => setShowModal(false)} disabled={submitting}>Cancel</Button>
              <Button type="submit" form="job-form" icon={submitting ? undefined : 'check'} disabled={submitting}>
                {submitting ? 'Saving…' : editingJob ? 'Save changes' : 'Create job'}
              </Button>
            </>
          }
        >
          <form id="job-form" onSubmit={handleSubmit} noValidate className="space-y-4 bg-gray-50/70 p-5">
            <FormSection step="1" title="Role basics" text="The headline information shown on the job card">
              <div className="grid gap-4 md:grid-cols-2">
                <div className="md:col-span-2">
                  <label className={LABEL}>Job title *</label>
                  <input type="text" value={formData.title} onChange={set('title')} className={CONTROL} placeholder="e.g. Sourcing Executive" />
                </div>
                <div>
                  <label className={LABEL}>Department *</label>
                  <input type="text" value={formData.department} onChange={set('department')} className={CONTROL} placeholder="e.g. Procurement" list="job-departments" />
                  <datalist id="job-departments">{departments.map(d => <option key={d} value={d} />)}</datalist>
                </div>
                <div>
                  <label className={LABEL}>Location *</label>
                  <input type="text" value={formData.location} onChange={set('location')} className={CONTROL} placeholder="e.g. New Delhi / Remote" />
                </div>
                <div>
                  <label className={LABEL}>Employment type *</label>
                  <select value={formData.employmentType} onChange={set('employmentType')} className={CONTROL}>
                    {EMPLOYMENT_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div>
                  <label className={LABEL}>Experience level *</label>
                  <select value={formData.experienceLevel} onChange={set('experienceLevel')} className={CONTROL}>
                    {EXPERIENCE_LEVELS.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                </div>
                <div className="md:col-span-2">
                  <label className={LABEL}>Salary range</label>
                  <input type="text" value={formData.salary} onChange={set('salary')} className={CONTROL} placeholder="e.g. ₹6 – 9 LPA (optional)" />
                </div>
              </div>
            </FormSection>

            <FormSection step="2" title="Job description" text="A short overview of the role and the team">
              <textarea value={formData.description} onChange={set('description')} rows={5} className={CONTROL} placeholder="Describe the role, the team and what success looks like…" />
              <p className="mt-1 text-right text-[11px] text-gray-400">{formData.description.length} characters</p>
            </FormSection>

            <FormSection step="3" title="Details" text="Press Enter to add the next line quickly. Empty lines are ignored.">
              <div className="grid gap-4 md:grid-cols-2">
                {LIST_FIELDS.map(f => (
                  <ListEditor key={f.key} field={f} items={formData[f.key]} onChange={handleArrayChange} onAdd={addArrayItem} onRemove={removeArrayItem} />
                ))}
              </div>
            </FormSection>

            <FormSection step="4" title="Applications & publishing" text="Where candidates apply and who can see this opening">
              <div className="grid gap-4 md:grid-cols-2">
                <div>
                  <label className={LABEL}>Application email</label>
                  <input type="email" value={formData.applicationEmail} onChange={set('applicationEmail')} className={CONTROL} placeholder="careers@company.com" />
                </div>
                <div>
                  <label className={LABEL}>Application URL</label>
                  <input type="url" value={formData.applicationUrl} onChange={set('applicationUrl')} className={CONTROL} placeholder="https://…" />
                </div>
                <div>
                  <label className={LABEL}>Application deadline</label>
                  <input type="date" value={formData.applicationDeadline} onChange={set('applicationDeadline')} className={CONTROL} />
                </div>
              </div>
              <label className={`${LABEL} mt-4`}>Status</label>
              <div className="grid gap-2 sm:grid-cols-3">
                {STATUSES.map(s => {
                  const active = formData.status === s.value
                  return (
                    <button key={s.value} type="button" onClick={() => setFormData(prev => ({ ...prev, status: s.value }))}
                      className={`rounded-xl border p-3 text-left transition ${active ? 'border-[#F41703] bg-red-50/60 ring-2 ring-[#F41703]/15' : 'border-gray-200 bg-white hover:border-gray-300'}`}>
                      <StatusPill label={s.label} tone={s.tone} />
                      <p className="mt-1.5 text-xs text-gray-500">{s.hint}</p>
                    </button>
                  )
                })}
              </div>
            </FormSection>
          </form>
        </Modal>
      )}

      {deleteTarget && (
        <ConfirmDialog
          title="Delete this job opening?"
          message={`“${deleteTarget.title}” will be removed permanently.`}
          hint="Tip: set it to Closed instead if you only want to stop applications."
          busy={deleting}
          onConfirm={handleDeleteJob}
          onCancel={() => setDeleteTarget(null)}
        />
      )}

      {noticeNode}
    </div>
  )
}

export default AdminJobs
