import React, { useCallback, useEffect, useState } from 'react'
import { listRecords, createRecord, updateRecord, deleteRecord, apiError } from '../../../services/supplierApi'
import { EVALUATION_MEASURES, fmtDate, toInputDate, userName } from '../../../utils/supplierConstants'
import {
  Button, Card, Modal, ConfirmModal, Field, Input, Select, Textarea, EmptyState, Spinner, ErrorBanner, Rating, ProgressRow, Alert, toast, cx
} from '../../../components/suppliers/ui'

const MEASURES = Object.keys(EVALUATION_MEASURES)

const scoreColor = (v) => (v >= 4 ? 'bg-emerald-500' : v >= 3 ? 'bg-amber-500' : 'bg-red-500')

const emptyScores = () => MEASURES.reduce((m, k) => ({ ...m, [k]: { score: null, comment: '' } }), {})

const emptyForm = () => ({ evaluationDate: toInputDate(new Date()), period: '', relatedOrder: '', scores: emptyScores(), summary: '' })

const toForm = (e) => ({
  evaluationDate: toInputDate(e.evaluationDate),
  period: e.period || '',
  relatedOrder: e.relatedOrder?._id || e.relatedOrder || '',
  scores: MEASURES.reduce((m, k) => ({ ...m, [k]: { score: e.scores?.[k]?.score ?? null, comment: e.scores?.[k]?.comment || '' } }), {}),
  summary: e.summary || ''
})

const overallOf = (scores) => {
  const vals = MEASURES.map((k) => scores[k]?.score).filter((v) => typeof v === 'number')
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null
}

const ScoreSelector = ({ value, onChange }) => (
  <div className="inline-flex overflow-hidden rounded-lg border border-gray-300">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" onClick={() => onChange(n)}
        className={cx('w-9 border-r border-gray-200 py-1.5 text-sm font-bold transition-colors', value === n ? 'bg-[#F41703] text-white' : 'bg-white text-gray-600 hover:bg-gray-50')}>
        {n}
      </button>
    ))}
    <button type="button" onClick={() => onChange(null)}
      className={cx('px-3 py-1.5 text-xs font-semibold transition-colors', value === null ? 'bg-gray-700 text-white' : 'bg-white text-gray-500 hover:bg-gray-50')}>
      No evidence
    </button>
  </div>
)

// Mounted only while open, so state initialises from the record being edited
const EvaluationFormModal = ({ supplierId, editing, orders, onClose, onSaved }) => {
  const [form, setForm] = useState(() => (editing ? toForm(editing) : emptyForm()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setScore = (m, k, v) => setForm((f) => ({ ...f, scores: { ...f.scores, [m]: { ...f.scores[m], [k]: v } } }))
  const overall = overallOf(form.scores)

  const submit = async () => {
    if (overall === null) return setError('Score at least one measure. Use "No evidence" only where there is not enough information.')
    setSaving(true)
    setError('')
    try {
      if (editing) await updateRecord(supplierId, 'evaluations', editing._id, form)
      else await createRecord(supplierId, 'evaluations', form)
      toast(editing ? 'Evaluation updated' : 'Evaluation recorded')
      onSaved()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open size="lg" title={editing ? 'Edit evaluation' : 'New evaluation'} subtitle="Score each measure from 1 (poor) to 5 (excellent)" onClose={onClose}
      footer={
        <div className="flex w-full items-center justify-between">
          <span className="text-sm text-gray-600">Overall: {overall === null ? <span className="text-gray-400">—</span> : <Rating value={overall} />}</span>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button loading={saving} onClick={submit}>{editing ? 'Save changes' : 'Record evaluation'}</Button>
          </div>
        </div>
      }>
      <div className="space-y-5">
        <ErrorBanner message={error} />
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label="Evaluation date"><Input type="date" value={form.evaluationDate} onChange={(e) => set('evaluationDate', e.target.value)} /></Field>
          <Field label="Period / reference"><Input value={form.period} onChange={(e) => set('period', e.target.value)} placeholder="e.g. Q4 2026" /></Field>
          <Field label="Related order">
            <Select placeholder="None" value={form.relatedOrder} onChange={(e) => set('relatedOrder', e.target.value)} options={orders.map((o) => ({ value: o._id, label: o.poNumber }))} />
          </Field>
        </div>
        <div className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {MEASURES.map((m) => (
            <div key={m} className="space-y-2 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-gray-900">{EVALUATION_MEASURES[m].label}</p>
                  <p className="text-xs text-gray-500">{EVALUATION_MEASURES[m].hint}</p>
                </div>
                <ScoreSelector value={form.scores[m].score} onChange={(v) => setScore(m, 'score', v)} />
              </div>
              <Input value={form.scores[m].comment} onChange={(e) => setScore(m, 'comment', e.target.value)} placeholder="Evidence / comment (e.g. 2 defects in 1,000 pcs inspection)" />
            </div>
          ))}
        </div>
        <Field label="Summary"><Textarea rows={3} value={form.summary} onChange={(e) => set('summary', e.target.value)} /></Field>
      </div>
    </Modal>
  )
}

const EvaluationTab = ({ supplier, perms, readOnly, onChanged }) => {
  const [items, setItems] = useState([])
  const [orders, setOrders] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)
  const canReview = perms.approve && !readOnly
  const rating = supplier.rating || {}

  const [reloadKey, setReloadKey] = useState(0)
  // Re-runs the fetch effect below (e.g. after a change)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    Promise.all([listRecords(supplier._id, 'evaluations'), listRecords(supplier._id, 'orders')])
      .then(([evals, ords]) => {
        if (!alive) return
        setItems(evals.data || [])
        setOrders(ords.data || [])
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [supplier._id, reloadKey])

  const saved = () => { setFormOpen(false); setEditing(null); load(); onChanged?.() }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteRecord(supplier._id, 'evaluations', deleting._id)
      toast('Evaluation deleted')
      setDeleting(null)
      load()
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Performance summary">
          <div className="flex flex-col items-start gap-2">
            <Rating value={rating.average} size="lg" />
            <p className="text-sm text-gray-500">
              {rating.count ? `Based on ${rating.count} evaluation${rating.count > 1 ? 's' : ''}` : 'No evaluations yet'}
              {rating.lastEvaluatedAt && <> · last on {fmtDate(rating.lastEvaluatedAt)}</>}
            </p>
          </div>
          <p className="mt-4 rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
            Use a 1–5 score only when there is enough evidence. Keep the overall score as a summary, not a replacement for the underlying quality, delivery and compliance records.
          </p>
        </Card>
        <Card title="Average by measure" className="lg:col-span-2">
          <div className="space-y-4">
            {MEASURES.map((m) => {
              const v = rating.breakdown?.[m]
              return v === null || v === undefined ? (
                <div key={m} className="flex justify-between text-sm">
                  <span className="font-medium text-gray-700">{EVALUATION_MEASURES[m].label}</span>
                  <span className="text-gray-400">Not scored yet</span>
                </div>
              ) : (
                <ProgressRow key={m} label={EVALUATION_MEASURES[m].label} value={v} total={5} color={scoreColor(v)} right={`${v.toFixed(1)} / 5`} />
              )
            })}
          </div>
        </Card>
      </div>

      <Card title="Evaluations" subtitle="Dated scorecards with supporting evidence" noBody
        actions={canReview && <Button size="sm" icon="plus" onClick={() => { setEditing(null); setFormOpen(true) }}>New evaluation</Button>}>
        {!perms.approve && !readOnly && (
          <div className="px-6 pt-4"><Alert level="info">Only authorized reviewers can record evaluations.</Alert></div>
        )}
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
        ) : items.length === 0 ? (
          <EmptyState icon="star" title="No evaluations yet" message="Evaluate the supplier after samples, inspections or completed orders, based on recorded evidence." />
        ) : (
          <div className="space-y-4 p-6">
            {items.map((e) => (
              <div key={e._id} className="rounded-xl border border-gray-200 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="font-semibold text-gray-900">{fmtDate(e.evaluationDate)}</span>
                      {e.period && <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{e.period}</span>}
                      {e.relatedOrder?.poNumber && <span className="text-xs text-gray-500">Order {e.relatedOrder.poNumber}</span>}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">Evaluated by {userName(e.evaluatedBy)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <Rating value={e.overallScore} />
                    {canReview && (
                      <div className="flex gap-3 text-sm">
                        <button onClick={() => { setEditing(e); setFormOpen(true) }} className="font-medium text-blue-600 hover:text-blue-900">Edit</button>
                        <button onClick={() => setDeleting(e)} className="font-medium text-red-600 hover:text-red-800">Delete</button>
                      </div>
                    )}
                  </div>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                  {MEASURES.map((m) => {
                    const sc = e.scores?.[m]
                    const v = sc?.score
                    return (
                      <div key={m} className="rounded-lg bg-gray-50 p-3">
                        <p className="text-xs font-semibold uppercase tracking-wide text-gray-400">{EVALUATION_MEASURES[m].label}</p>
                        {typeof v === 'number' ? (
                          <p className="mt-1 flex items-center gap-1.5 text-lg font-bold text-gray-900"><span className={cx('h-2 w-2 rounded-full', scoreColor(v))} />{v} <span className="text-xs font-normal text-gray-400">/ 5</span></p>
                        ) : (
                          <p className="mt-1 text-xs italic text-gray-400">Not scored – insufficient evidence</p>
                        )}
                        {sc?.comment && <p className="mt-1 text-xs text-gray-600">{sc.comment}</p>}
                      </div>
                    )
                  })}
                </div>
                {e.summary && <p className="mt-3 whitespace-pre-line text-sm text-gray-700">{e.summary}</p>}
              </div>
            ))}
          </div>
        )}
      </Card>

      {formOpen && <EvaluationFormModal supplierId={supplier._id} editing={editing} orders={orders} onClose={() => { setFormOpen(false); setEditing(null) }} onSaved={saved} />}
      <ConfirmModal open={!!deleting} title="Delete evaluation?" message="The supplier's rating summary will be recalculated without it."
        confirmLabel="Delete" busy={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  )
}

export default EvaluationTab
