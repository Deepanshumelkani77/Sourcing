import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { listMyFollowUps, completeMyFollowUp, apiError } from '../../services/supplierApi'
import { ACTIVITY_TYPES, fmtDate, fmtDateTime, timeAgo, userName } from '../../utils/supplierConstants'
import { CompleteFollowUpModal } from '../../pages/suppliers/tabs/CommunicationTab'
import { toast, cx } from './ui'

/**
 * Supplier communications handed to the signed-in employee ("Handled by").
 * Each stays here until the employee marks it done.
 */
const MySupplierFollowUps = ({ canOpenSupplier = false, onCountChange }) => {
  const [view, setView] = useState('pending')
  const [items, setItems] = useState([])
  const [openCount, setOpenCount] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [completing, setCompleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const [reloadKey, setReloadKey] = useState(0)
  const reload = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    setLoading(true)
    listMyFollowUps(view === 'done' ? 'done' : undefined)
      .then((res) => {
        if (!alive) return
        const data = res.data || []
        setItems(data)
        setError('')
        if (view === 'pending') setOpenCount(data.length)
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [view, reloadKey])

  useEffect(() => { if (openCount !== null) onCountChange?.(openCount) }, [openCount, onCountChange])

  const markDone = async (note) => {
    setBusy(true)
    try {
      await completeMyFollowUp(completing._id, note)
      toast('Follow-up completed')
      setCompleting(null)
      setOpenCount((c) => (c ? c - 1 : 0))
      reload()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 font-bold text-gray-900">
            My supplier follow-ups
            {openCount > 0 && <span className="rounded-full bg-[#F41703] px-2 py-0.5 text-[11px] font-bold text-white">{openCount}</span>}
          </h3>
          <p className="text-xs text-gray-500">Supplier communications assigned to you to handle</p>
        </div>
        <div className="inline-flex rounded-lg border border-gray-200 bg-gray-50 p-0.5 text-xs font-semibold">
          {[['pending', 'Open'], ['done', 'Recently completed']].map(([key, label]) => (
            <button key={key} type="button" onClick={() => setView(key)}
              className={cx('rounded-md px-3 py-1.5 transition-colors', view === key ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800')}>
              {label}
            </button>
          ))}
        </div>
      </div>

      {error ? (
        <div className="flex items-center justify-between rounded-lg bg-red-50 px-4 py-3 text-sm text-red-700">
          <span>{error}</span>
          <button onClick={reload} className="font-semibold underline">Retry</button>
        </div>
      ) : loading ? (
        <div className="space-y-3">{[...Array(3)].map((_, i) => <div key={i} className="h-16 animate-pulse rounded-xl bg-gray-100" />)}</div>
      ) : items.length === 0 ? (
        <p className="py-8 text-center text-sm text-gray-500">
          {view === 'pending' ? 'No supplier follow-ups assigned to you. You are all caught up.' : 'No completed supplier follow-ups yet.'}
        </p>
      ) : (
        <ul className="space-y-2">
          {items.map((a) => {
            const t = ACTIVITY_TYPES[a.type] || ACTIVITY_TYPES.note
            const supplierName = a.supplier?.companyName || 'Supplier'
            return (
              <li key={a._id} className="flex flex-col gap-3 rounded-xl border border-gray-200 px-4 py-3 sm:flex-row sm:items-center">
                <span className="hidden h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-orange-50 text-lg sm:flex">{t.icon}</span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    {canOpenSupplier ? (
                      <Link to={`/suppliers/${a.supplier?._id}?tab=communication`} className="font-semibold text-gray-900 hover:text-[#F41703] hover:underline">{supplierName}</Link>
                    ) : (
                      <span className="font-semibold text-gray-900">{supplierName}</span>
                    )}
                    {a.supplier?.supplierCode && <span className="rounded bg-gray-100 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-gray-500">{a.supplier.supplierCode}</span>}
                    <span className="text-xs text-gray-400">· {t.label}</span>
                  </div>
                  <p className="truncate text-sm text-gray-700">{a.subject}</p>
                  {a.notes && view === 'pending' && <p className="line-clamp-2 text-xs text-gray-500">{a.notes}</p>}
                  <p className="mt-0.5 text-xs text-gray-400">
                    {view === 'done'
                      ? <>Done {fmtDate(a.completedAt)}{a.completionNote ? ` · “${a.completionNote}”` : ''}</>
                      : <>{fmtDateTime(a.activityDate)} · assigned by {userName(a.createdBy)} · {timeAgo(a.createdAt || a.activityDate)}{a.contactName ? ` · contact: ${a.contactName}` : ''}</>}
                  </p>
                </div>
                {view === 'pending' && (
                  <button onClick={() => setCompleting(a)}
                    className="flex-shrink-0 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-bold text-emerald-700 hover:bg-emerald-100">
                    ✓ Mark done
                  </button>
                )}
              </li>
            )
          })}
        </ul>
      )}

      {completing && <CompleteFollowUpModal activity={completing} busy={busy} onConfirm={markDone} onClose={() => setCompleting(null)} />}
    </section>
  )
}

export default MySupplierFollowUps
