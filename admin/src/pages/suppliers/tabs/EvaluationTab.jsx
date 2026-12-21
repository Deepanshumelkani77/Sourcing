import React, { useCallback, useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { listRecords, createRecord, updateRecord, deleteRecord, apiError } from '../../../services/supplierApi'
import {
  EVALUATION_MEASURES, EVALUATION_RECOMMENDATIONS, SCORE_LABELS, ratingGrade, fmtDate, toInputDate, userName
} from '../../../utils/supplierConstants'
import {
  Button, Card, Modal, ConfirmModal, Field, Input, Select, Textarea, EmptyState, Spinner, ErrorBanner, Rating, ProgressRow, Alert, Icon, toast, cx
} from '../../../components/suppliers/ui'

const MEASURES = Object.keys(EVALUATION_MEASURES)

const scoreColor = (v) => (v >= 4 ? 'bg-emerald-500' : v >= 3 ? 'bg-amber-500' : 'bg-red-500')

const emptyScores = () => MEASURES.reduce((m, k) => ({ ...m, [k]: { score: null, comment: '' } }), {})

const emptyForm = () => ({ evaluationDate: toInputDate(new Date()), period: '', relatedOrder: '', scores: emptyScores(), recommendation: '', summary: '' })

const toForm = (e) => ({
  evaluationDate: toInputDate(e.evaluationDate),
  period: e.period || '',
  relatedOrder: e.relatedOrder?._id || e.relatedOrder || '',
  scores: MEASURES.reduce((m, k) => ({ ...m, [k]: { score: e.scores?.[k]?.score ?? null, comment: e.scores?.[k]?.comment || '' } }), {}),
  recommendation: e.recommendation || '',
  summary: e.summary || ''
})

const overallOf = (scores) => {
  const vals = MEASURES.map((k) => scores[k]?.score).filter((v) => typeof v === 'number')
  return vals.length ? Math.round((vals.reduce((a, b) => a + b, 0) / vals.length) * 10) / 10 : null
}

export const GradeChip = ({ value, className }) => {
  const g = ratingGrade(value)
  if (!g) return null
  return <span className={cx('inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold ring-1 ring-inset', g.tone, className)}>{g.label}</span>
}

export const RecommendationBadge = ({ value, className }) => {
  const r = EVALUATION_RECOMMENDATIONS[value]
  if (!r) return null
  return (
    <span className={cx('inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold', r.badge, className)}>
      <span className={cx('h-1.5 w-1.5 rounded-full', r.dot)} />{r.short}
    </span>
  )
}

// Clickable 1–5 stars with hover preview, plus "N/A" when there is not enough evidence
const StarInput = ({ value, onChange, label }) => {
  const [hover, setHover] = useState(null)
  const shown = hover ?? value
  return (
    <div className="flex flex-wrap items-center gap-3">
      <div className="flex items-center" role="radiogroup" aria-label={label} onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" role="radio" aria-checked={value === n} aria-label={`${n} – ${SCORE_LABELS[n].label}`}
            title={`${n} – ${SCORE_LABELS[n].label}`}
            onMouseEnter={() => setHover(n)} onFocus={() => setHover(n)} onBlur={() => setHover(null)}
            onClick={() => onChange(value === n ? null : n)}
            className="rounded p-0.5 transition-transform hover:scale-110 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400">
            <Icon name="star" strokeWidth={0} className={cx('h-7 w-7 fill-current transition-colors', shown && n <= shown ? 'text-amber-400' : 'text-gray-200')} />
          </button>
        ))}
      </div>
      <span className={cx('min-w-[9.5rem] text-sm', shown ? 'font-semibold text-gray-800' : 'text-gray-400')}>
        {shown ? `${shown} · ${SCORE_LABELS[shown].label}` : 'Not scored'}
      </span>
      <button type="button" onClick={() => onChange(null)}
        className={cx('rounded-full border px-2.5 py-0.5 text-xs font-semibold transition-colors',
          value === null ? 'border-gray-700 bg-gray-700 text-white' : 'border-gray-300 text-gray-500 hover:bg-gray-50')}>
        N/A – no evidence
      </button>
    </div>
  )
}

// Mounted only while open, so state initialises from the record being edited
const RatingFormModal = ({ supplier, editing, orders, onClose, onSaved }) => {
  const [form, setForm] = useState(() => (editing ? toForm(editing) : emptyForm()))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }))
  const setScore = (m, k, v) => setForm((f) => ({ ...f, scores: { ...f.scores, [m]: { ...f.scores[m], [k]: v } } }))
  const overall = overallOf(form.scores)
  const scoredCount = MEASURES.filter((m) => typeof form.scores[m].score === 'number').length

  const submit = async () => {
    if (overall === null) return setError('Give at least one measure a star rating. Use "N/A" only where there is not enough evidence.')
    if (!form.evaluationDate) return setError('Choose the rating date.')
    setSaving(true)
    setError('')
    try {
      if (editing) await updateRecord(supplier._id, 'evaluations', editing._id, form)
      else await createRecord(supplier._id, 'evaluations', form)
      toast(editing ? 'Rating updated' : 'Rating saved')
      onSaved()
    } catch (err) {
      setError(apiError(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal open size="lg" title={editing ? 'Edit rating' : `Rate ${supplier.companyName}`}
      subtitle="Score each measure from 1 star (poor) to 5 stars (excellent), based on recorded evidence" onClose={onClose}
      footer={
        <div className="flex w-full flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm text-gray-600">
            <span className="font-medium">Overall</span>
            {overall === null ? <span className="text-gray-400">—</span> : <><Rating value={overall} /><GradeChip value={overall} /></>}
            <span className="text-xs text-gray-400">{scoredCount}/{MEASURES.length} measures scored</span>
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" onClick={onClose}>Cancel</Button>
            <Button icon="star" loading={saving} onClick={submit}>{editing ? 'Save changes' : 'Save rating'}</Button>
          </div>
        </div>
      }>
      <div className="space-y-6">
        <ErrorBanner message={error} />
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Rating date" required><Input type="date" value={form.evaluationDate} onChange={(e) => set('evaluationDate', e.target.value)} /></Field>
          <Field label="Related order">
            <Select placeholder="None" value={form.relatedOrder} onChange={(e) => set('relatedOrder', e.target.value)} options={orders.map((o) => ({ value: o._id, label: `${o.orderNumber}${o.supplierDetails?.poNumber ? ` · PO ${o.supplierDetails.poNumber}` : ''}` }))} />
          </Field>
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">Scores</p>
          <div className="divide-y divide-gray-100 rounded-xl border border-gray-200">
            {MEASURES.map((m) => (
              <div key={m} className="space-y-2.5 p-4">
                <div>
                  <p className="font-semibold text-gray-900">{EVALUATION_MEASURES[m].label}</p>
                  <p className="text-xs text-gray-500">{EVALUATION_MEASURES[m].hint}</p>
                </div>
                <StarInput label={EVALUATION_MEASURES[m].label} value={form.scores[m].score} onChange={(v) => setScore(m, 'score', v)} />
                <Input value={form.scores[m].comment} onChange={(e) => setScore(m, 'comment', e.target.value)} placeholder="Evidence / comment (optional), e.g. 2 defects in 1,000 pcs inspection" />
              </div>
            ))}
          </div>
        </div>

        <div>
          <div className="mb-2 flex items-center justify-between">
            <p className="text-sm font-semibold text-gray-900">Recommendation <span className="font-normal text-gray-400">(optional)</span></p>
            {form.recommendation && <button type="button" onClick={() => set('recommendation', '')} className="text-xs font-medium text-gray-500 hover:text-gray-800">Clear</button>}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {Object.entries(EVALUATION_RECOMMENDATIONS).map(([key, r]) => (
              <button key={key} type="button" onClick={() => set('recommendation', form.recommendation === key ? '' : key)}
                aria-pressed={form.recommendation === key}
                className={cx('flex items-start gap-3 rounded-xl border p-3 text-left transition-colors',
                  form.recommendation === key ? r.active : 'border-gray-200 hover:border-gray-300 hover:bg-gray-50')}>
                <span className={cx('mt-1 h-2.5 w-2.5 flex-shrink-0 rounded-full', r.dot)} />
                <span>
                  <span className="block text-sm font-semibold text-gray-900">{r.label}</span>
                  <span className="block text-xs text-gray-500">{r.hint}</span>
                </span>
              </button>
            ))}
          </div>
        </div>

        <Field label="Summary"><Textarea rows={3} value={form.summary} onChange={(e) => set('summary', e.target.value)} placeholder="Overall comments, strengths and areas to improve" /></Field>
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
  const [params, setParams] = useSearchParams()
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

  // "Rate supplier" in the profile header links here with ?rate=1
  useEffect(() => {
    if (params.get('rate') !== '1') return
    if (canReview) { setEditing(null); setFormOpen(true) }
    const next = new URLSearchParams(params)
    next.delete('rate')
    setParams(next, { replace: true })
  }, [params, setParams, canReview])

  const openNew = () => { setEditing(null); setFormOpen(true) }
  const saved = () => { setFormOpen(false); setEditing(null); load(); onChanged?.() }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteRecord(supplier._id, 'evaluations', deleting._id)
      toast('Rating deleted')
      setDeleting(null)
      load()
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  // Newest first (the API sorts by date), so items[0] is the latest rating
  const scored = items.filter((e) => typeof e.overallScore === 'number')
  const trend = scored.length >= 2 ? Math.round((scored[0].overallScore - scored[1].overallScore) * 10) / 10 : null
  const distribution = [5, 4, 3, 2, 1].map((n) => ({ n, count: scored.filter((e) => Math.round(e.overallScore) === n).length }))
  const hasRating = rating.average !== null && rating.average !== undefined

  return (
    <div className="space-y-6">
      <div className="grid gap-6 lg:grid-cols-3">
        <Card title="Overall rating">
          {hasRating ? (
            <div className="space-y-3">
              <div className="flex items-end gap-2">
                <span className="text-5xl font-extrabold leading-none text-gray-900">{Number(rating.average).toFixed(1)}</span>
                <span className="pb-1 text-sm font-medium text-gray-400">/ 5</span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Rating value={rating.average} size="lg" />
                <GradeChip value={rating.average} />
              </div>
              <p className="text-sm text-gray-500">
                Based on {rating.count} rating{rating.count === 1 ? '' : 's'}
                {rating.lastEvaluatedAt && <> · last on {fmtDate(rating.lastEvaluatedAt)}</>}
              </p>
              {trend !== null && trend !== 0 && (
                <p className={cx('text-xs font-semibold', trend > 0 ? 'text-emerald-600' : 'text-red-600')}>
                  {trend > 0 ? '▲' : '▼'} {Math.abs(trend).toFixed(1)} in the latest rating vs the one before
                </p>
              )}
              {rating.recommendation && (
                <div className="flex items-center gap-2 border-t border-gray-100 pt-3 text-xs text-gray-500">
                  Latest recommendation <RecommendationBadge value={rating.recommendation} />
                </div>
              )}
            </div>
          ) : (
            <div className="flex flex-col items-start gap-3">
              <div className="flex">
                {[0, 1, 2, 3, 4].map((i) => <Icon key={i} name="star" strokeWidth={0} className="h-7 w-7 fill-current text-gray-200" />)}
              </div>
              <p className="text-sm text-gray-500">This supplier has not been rated yet.</p>
              {canReview && <Button size="sm" icon="star" onClick={openNew}>Rate supplier</Button>}
            </div>
          )}
        </Card>

        <Card title="Score by measure">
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

        <Card title="Rating distribution" subtitle="Overall score of each rating">
          <div className="space-y-2.5">
            {distribution.map(({ n, count }) => {
              const pct = scored.length ? Math.round((count / scored.length) * 100) : 0
              return (
                <div key={n} className="flex items-center gap-3 text-sm">
                  <span className="flex w-10 items-center gap-0.5 font-semibold text-gray-700">
                    {n}<Icon name="star" strokeWidth={0} className="h-3.5 w-3.5 fill-current text-amber-400" />
                  </span>
                  <div className="h-2 flex-1 rounded-full bg-gray-100">
                    <div className="h-2 rounded-full bg-amber-400 transition-all" style={{ width: `${pct}%` }} />
                  </div>
                  <span className="w-6 text-right text-xs text-gray-500">{count}</span>
                </div>
              )
            })}
          </div>
          <p className="mt-4 rounded-lg bg-gray-50 p-3 text-xs leading-relaxed text-gray-600">
            Rate only with enough evidence (samples, inspections, completed orders). The rating sums up the quality, delivery and document records; it does not replace them.
          </p>
        </Card>
      </div>

      <Card title="Rating history" subtitle="Every rating with its scores, evidence and reviewer" noBody
        actions={canReview && <Button size="sm" icon="star" onClick={openNew}>Rate supplier</Button>}>
        {!perms.approve && !readOnly && (
          <div className="px-6 pt-4"><Alert level="info">Only authorized reviewers (suppliers “approve” permission) can rate suppliers.</Alert></div>
        )}
        {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="flex justify-center py-10"><Spinner className="h-8 w-8" /></div>
        ) : items.length === 0 ? (
          <EmptyState icon="star" title="No ratings yet" message="Rate the supplier after samples, inspections or completed orders, based on recorded evidence."
            action={canReview ? <Button icon="star" onClick={openNew}>Rate supplier</Button> : null} />
        ) : (
          <div className="space-y-4 p-6">
            {items.map((e) => (
              <div key={e._id} className="rounded-xl border border-gray-200 p-5">
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-gray-900">{fmtDate(e.evaluationDate)}</span>
                      {e.period && <span className="rounded bg-gray-100 px-2 py-0.5 text-xs font-medium text-gray-600">{e.period}</span>}
                      {e.relatedOrder?.orderNumber && <span className="text-xs text-gray-500">Order {e.relatedOrder.orderNumber}{e.relatedOrder.supplierDetails?.poNumber ? ` · PO ${e.relatedOrder.supplierDetails.poNumber}` : ''}</span>}
                      <RecommendationBadge value={e.recommendation} />
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">Rated by {userName(e.evaluatedBy)}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <div className="flex items-center gap-2"><Rating value={e.overallScore} /><GradeChip value={e.overallScore} /></div>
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
                          <>
                            <p className="mt-1 flex items-center gap-1.5 text-lg font-bold text-gray-900"><span className={cx('h-2 w-2 rounded-full', scoreColor(v))} />{v} <span className="text-xs font-normal text-gray-400">/ 5</span></p>
                            <p className="text-xs text-gray-500">{SCORE_LABELS[v]?.label}</p>
                          </>
                        ) : (
                          <p className="mt-1 text-xs italic text-gray-400">Not scored – no evidence</p>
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

      {formOpen && <RatingFormModal supplier={supplier} editing={editing} orders={orders} onClose={() => { setFormOpen(false); setEditing(null) }} onSaved={saved} />}
      <ConfirmModal open={!!deleting} title="Delete rating?" message="The supplier's overall rating will be recalculated without it."
        confirmLabel="Delete" busy={busy} onConfirm={remove} onClose={() => setDeleting(null)} />
    </div>
  )
}

export default EvaluationTab
