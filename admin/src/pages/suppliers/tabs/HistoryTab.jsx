import React, { useCallback, useEffect, useState } from 'react'
import { getSupplierHistory, apiError } from '../../../services/supplierApi'
import { AUDIT_ACTIONS, fmtDateTime, timeAgo, humanize } from '../../../utils/supplierConstants'
import { Card, Button, EmptyState, PageLoader, ErrorBanner, Icon, cx } from '../../../components/suppliers/ui'

const ENTITY_COLORS = {
  product: 'bg-indigo-500',
  quotation: 'bg-purple-500',
  sample: 'bg-cyan-500',
  order: 'bg-orange-500',
  document: 'bg-teal-500',
  activity: 'bg-sky-500',
  evaluation: 'bg-amber-500'
}

const describeAction = (log) => {
  if (AUDIT_ACTIONS[log.action]) return { label: AUDIT_ACTIONS[log.action].label, color: AUDIT_ACTIONS[log.action].color }
  // e.g. "quotation_created" → "Quotation created"
  const h = humanize(log.action)
  const label = h.charAt(0) + h.slice(1).toLowerCase()
  const color = log.action.endsWith('_deleted') ? 'bg-red-500' : ENTITY_COLORS[log.entityType] || 'bg-gray-400'
  return { label, color }
}

const Value = ({ v }) =>
  v === null || v === undefined || v === '' ? <span className="italic text-gray-400">empty</span> : <span className="break-words">{String(v)}</span>

const LogItem = ({ log, last }) => {
  const [open, setOpen] = useState(false)
  const { label, color } = describeAction(log)
  const changes = log.changes || []
  return (
    <li className="relative flex gap-4 pb-6">
      {!last && <span className="absolute left-[7px] top-5 h-full w-px bg-gray-200" />}
      <span className={cx('relative mt-1.5 h-3.5 w-3.5 flex-shrink-0 rounded-full ring-4 ring-white', color)} />
      <div className="min-w-0 flex-1">
        <div className="flex flex-col gap-1 sm:flex-row sm:items-start sm:justify-between">
          <div className="min-w-0">
            <p className="text-sm text-gray-900">
              <span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold uppercase tracking-wide text-gray-600">{label}</span>
              {log.summary}
            </p>
            <p className="mt-0.5 text-xs text-gray-500">by <span className="font-medium text-gray-700">{log.performedByName || 'System'}</span></p>
          </div>
          <p className="flex-shrink-0 text-xs text-gray-400" title={fmtDateTime(log.createdAt)}>
            {fmtDateTime(log.createdAt)} · {timeAgo(log.createdAt)}
          </p>
        </div>
        {changes.length > 0 && (
          <div className="mt-2">
            <button onClick={() => setOpen((o) => !o)} className="flex items-center gap-1 text-xs font-semibold text-[#F41703] hover:underline">
              <Icon name={open ? 'chevronDown' : 'chevronRight'} className="h-3 w-3" />
              {open ? 'Hide' : 'Show'} {changes.length} change{changes.length > 1 ? 's' : ''}
            </button>
            {open && (
              <div className="mt-2 overflow-x-auto rounded-lg border border-gray-200">
                <table className="w-full text-xs">
                  <thead className="bg-gray-50">
                    <tr>
                      <th className="px-3 py-2 text-left font-medium uppercase tracking-wider text-gray-500">Field</th>
                      <th className="px-3 py-2 text-left font-medium uppercase tracking-wider text-gray-500">From</th>
                      <th className="px-3 py-2 text-left font-medium uppercase tracking-wider text-gray-500">To</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gray-100">
                    {changes.map((c, i) => (
                      <tr key={i}>
                        <td className="px-3 py-2 font-medium text-gray-700">{humanize(String(c.field).split('.').pop())}<span className="block text-[10px] text-gray-400">{c.field}</span></td>
                        <td className="max-w-[240px] px-3 py-2 text-gray-500"><Value v={c.from} /></td>
                        <td className="max-w-[240px] px-3 py-2 text-gray-900"><Value v={c.to} /></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}
      </div>
    </li>
  )
}

const HistoryTab = ({ supplier }) => {
  const id = supplier._id
  const [logs, setLogs] = useState([])
  const [page, setPage] = useState(1)
  const [pages, setPages] = useState(1)
  const [total, setTotal] = useState(0)
  const [loading, setLoading] = useState(true)
  const [loadingMore, setLoadingMore] = useState(false)
  const [error, setError] = useState('')

  const fetchPage = useCallback(async (p) => {
    const res = await getSupplierHistory(id, { page: p, limit: 50 })
    setPages(res.pagination?.pages || 1)
    setTotal(res.pagination?.total || 0)
    setPage(p)
    return res.data || []
  }, [id])

  const load = useCallback(async () => {
    setLoading(true)
    try {
      setLogs(await fetchPage(1))
      setError('')
    } catch (err) {
      setError(apiError(err, 'Failed to load history'))
    } finally {
      setLoading(false)
    }
  }, [fetchPage])

  useEffect(() => { load() }, [load])

  const loadMore = async () => {
    setLoadingMore(true)
    try {
      const more = await fetchPage(page + 1)
      setLogs((l) => [...l, ...more])
    } catch (err) {
      setError(apiError(err, 'Failed to load more history'))
    } finally {
      setLoadingMore(false)
    }
  }

  if (loading) return <PageLoader />

  return (
    <Card
      title="Audit history"
      subtitle={`Every create, edit, status change, approval, document access, archive and export — ${total} event${total === 1 ? '' : 's'}`}
      actions={<Button size="sm" variant="secondary" icon="restore" onClick={load}>Refresh</Button>}
    >
      <ErrorBanner message={error} onRetry={load} />
      {logs.length === 0 ? (
        <EmptyState icon="history" title="No history yet" />
      ) : (
        <>
          <ul className={error ? 'mt-4' : ''}>
            {logs.map((log, i) => <LogItem key={log._id} log={log} last={i === logs.length - 1} />)}
          </ul>
          {page < pages && (
            <div className="text-center">
              <Button variant="secondary" size="sm" loading={loadingMore} onClick={loadMore}>Load more</Button>
            </div>
          )}
        </>
      )}
    </Card>
  )
}

export default HistoryTab
