import React, { useCallback, useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { listAllQuotations, listQuotationGroups, compareQuotations, apiError } from '../../services/supplierApi'
import { QUOTATION_STATUS, fmtDate, fmtMoney, fmtNumber, daysUntil, timeAgo } from '../../utils/supplierConstants'
import {
  PageHeader, Card, Button, Badge, MapBadge, SupplierStatusBadge, Rating, Alert, Select, SearchInput, Input, Field,
  EmptyState, Spinner, ErrorBanner, Pagination, PageLoader, Icon, useDebounce, cx
} from '../../components/suppliers/ui'

const TH = 'px-4 py-3 text-left text-xs font-medium text-gray-500 uppercase tracking-wider'
const TD = 'px-4 py-3 text-sm text-gray-900'
const MAX_COMPARE = 8
const STATUS_OPTIONS = Object.entries(QUOTATION_STATUS).map(([value, v]) => ({ value, label: v.label }))

const Validity = ({ date }) => {
  if (!date) return <span className="text-gray-400">No expiry</span>
  const d = daysUntil(date)
  return <span className={d < 0 ? 'font-semibold text-red-600' : d <= 7 ? 'font-semibold text-amber-600' : ''}>{fmtDate(date)}{d < 0 ? ' (expired)' : d <= 7 ? ` (${d}d)` : ''}</span>
}

const usdRateOf = (q) => (q.currency === 'USD' ? 1 : q.usdRate || null)

// Unit price applicable at a given quantity: highest price break whose minQty ≤ qty
const priceAt = (q, qty) => {
  const breaks = [...(q.priceBreaks || [])].filter((b) => b.minQty <= qty).sort((a, b) => b.minQty - a.minQty)
  return breaks.length ? breaks[0].unitPrice : q.unitPrice
}

/* ------------------------------------------------------------------ */
/* Compare mode                                                        */
/* ------------------------------------------------------------------ */
const CompareView = ({ ids, onBack }) => {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [qty, setQty] = useState('')

  // Remounted (via key) whenever the selection changes, so no reset is needed here
  useEffect(() => {
    let alive = true
    compareQuotations(ids)
      .then((r) => {
        if (!alive) return
        setData(r.data)
        const moqs = r.data.quotations.map((q) => q.moq).filter((m) => m > 0)
        if (moqs.length) setQty(String(Math.max(...moqs)))
      })
      .catch((err) => alive && setError(apiError(err)))
    return () => { alive = false }
  }, [ids])

  const quotes = useMemo(() => data?.quotations || [], [data])
  const quantity = Number(qty) || 0

  const estimates = useMemo(() => quotes.map((q) => {
    const rate = usdRateOf(q)
    if (!quantity || !rate) return null
    const unit = priceAt(q, quantity)
    return {
      unit,
      unitUSD: unit * rate,
      total: unit * rate * quantity + (q.toolingCost || 0) * rate,
      belowMoq: q.moq > quantity
    }
  }), [quotes, quantity])

  const best = useMemo(() => {
    const minOf = (vals) => {
      const v = vals.filter((x) => typeof x === 'number')
      return v.length > 1 ? Math.min(...v) : null
    }
    return {
      usd: minOf(quotes.map((q) => q.unitPriceUSD)),
      moq: minOf(quotes.map((q) => q.moq)),
      lead: minOf(quotes.map((q) => q.leadTimeDays)),
      total: minOf(estimates.map((e) => (e && !e.belowMoq ? e.total : undefined)))
    }
  }, [quotes, estimates])

  if (error) return <ErrorBanner message={error} />
  if (!data) return <PageLoader />

  const hl = (isBest) => (isBest ? 'bg-emerald-50 font-semibold text-emerald-700' : '')

  const rows = [
    { label: 'Product', render: (q) => <><div className="font-medium">{q.productName}</div>{q.rfqReference && <div className="text-xs text-gray-500">{q.rfqReference}</div>}</> },
    { label: 'Unit price (quoted)', render: (q) => `${fmtMoney(q.unitPrice, q.currency)} / ${q.unit || 'pcs'}` },
    { label: 'Unit price (USD, normalised)', cls: (q) => hl(best.usd !== null && q.unitPriceUSD === best.usd), render: (q) => (q.unitPriceUSD != null ? fmtMoney(q.unitPriceUSD, 'USD', 4) : <span className="text-red-600">No exchange rate</span>) },
    { label: 'Exchange rate used', render: (q) => (q.currency === 'USD' ? '—' : `1 ${q.currency} = ${q.usdRate ?? '?'} USD`) },
    { label: 'MOQ', cls: (q) => hl(best.moq !== null && q.moq === best.moq), render: (q) => (q.moq != null ? `${fmtNumber(q.moq)} ${q.unit || 'pcs'}` : '—') },
    { label: 'Lead time', cls: (q) => hl(best.lead !== null && q.leadTimeDays === best.lead), render: (q) => (q.leadTimeDays != null ? `${q.leadTimeDays} days` : '—') },
    { label: 'Payment terms', render: (q) => q.paymentTerms || '—' },
    { label: 'Incoterm', render: (q) => q.incoterm || <span className="text-amber-600">Not specified</span> },
    { label: 'Port of loading', render: (q) => q.portOfLoading || '—' },
    { label: 'Price breaks', render: (q) => (q.priceBreaks?.length ? <ul className="space-y-0.5">{q.priceBreaks.map((b, i) => <li key={i}>≥ {fmtNumber(b.minQty)}: {fmtMoney(b.unitPrice, q.currency)}</li>)}</ul> : '—') },
    { label: 'Tooling / customisation', render: (q) => (q.toolingCost != null ? fmtMoney(q.toolingCost, q.currency) : '—') },
    { label: 'Sample', render: (q) => (q.sampleAvailable ? <>Available{q.sampleCost != null && <> · {fmtMoney(q.sampleCost, q.currency)}</>}{q.sampleLeadTimeDays != null && <> · {q.sampleLeadTimeDays}d</>}</> : 'Not available') },
    { label: 'Packaging', render: (q) => q.packaging || '—' },
    { label: 'Quotation date', render: (q) => fmtDate(q.quotationDate) },
    { label: 'Valid until', render: (q) => <Validity date={q.validUntil} /> },
    { label: 'Shipping assumptions', render: (q) => <span className="whitespace-pre-line">{q.shippingAssumptions || '—'}</span> },
    { label: 'Exclusions', render: (q) => <span className="whitespace-pre-line">{q.exclusions || '—'}</span> },
    { label: 'Status', render: (q) => <MapBadge map={QUOTATION_STATUS} value={q.status} /> },
    { label: 'Revision', render: (q) => <Badge>v{q.revisionNumber || 1}</Badge> }
  ]

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="secondary" icon="back" onClick={onBack}>Back to quotations</Button>
        <p className="text-sm text-gray-500">Comparing {quotes.length} offers</p>
      </div>
      {data.warnings?.map((w) => <Alert key={w} level="warning">{w}</Alert>)}
      <Alert level="info">
        Don't choose on the lowest unit price alone. Weigh MOQ, lead time, payment terms, trade terms, sample results and the supplier's verification status and track record.
      </Alert>

      <Card title="Estimated cost for a quantity" subtitle="Uses the applicable price break × exchange rate × quantity, plus tooling. Freight, duties and inspection are not included.">
        <div className="flex flex-wrap items-end gap-4">
          <Field label="Quantity" className="w-48"><Input type="number" min="1" value={qty} onChange={(e) => setQty(e.target.value)} /></Field>
          {!quantity && <p className="pb-2 text-sm text-gray-400">Enter a quantity to estimate total cost per offer.</p>}
        </div>
      </Card>

      <Card noBody>
        <div className="overflow-x-auto">
          <table className="w-full min-w-[720px] table-fixed">
            <thead className="border-b border-gray-200 bg-gray-50">
              <tr>
                <th className={cx(TH, 'sticky left-0 z-10 w-52 bg-gray-50')}>Comparison field</th>
                {quotes.map((q) => (
                  <th key={q._id} className="w-64 px-4 py-3 text-left align-top">
                    {q.supplier ? (
                      <>
                        <Link to={`/suppliers/${q.supplier._id}?tab=quotations`} className="text-sm font-bold text-gray-900 hover:text-[#F41703]">{q.supplier.companyName}</Link>
                        <div className="mt-0.5 text-xs font-normal text-gray-500">{q.supplier.supplierCode}{(q.supplier.city || q.supplier.province) && ` · ${[q.supplier.city, q.supplier.province].filter(Boolean).join(', ')}`}</div>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2 font-normal normal-case">
                          <SupplierStatusBadge status={q.supplier.status} archived={q.supplier.isArchived} />
                          <Rating value={q.supplier.rating?.average} />
                        </div>
                      </>
                    ) : <span className="text-sm text-gray-400">Supplier removed</span>}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {quantity > 0 && (
                <tr className="bg-red-50/30">
                  <td className="sticky left-0 z-10 bg-red-50 px-4 py-3 text-sm font-semibold text-gray-700">Estimated total for {fmtNumber(quantity)} pcs</td>
                  {quotes.map((q, i) => {
                    const e = estimates[i]
                    return (
                      <td key={q._id} className={cx(TD, 'align-top', e && !e.belowMoq && best.total !== null && e.total === best.total && 'bg-emerald-50')}>
                        {e ? (
                          <>
                            <div className={cx('text-base font-bold', !e.belowMoq && best.total !== null && e.total === best.total ? 'text-emerald-700' : 'text-gray-900')}>{fmtMoney(e.total, 'USD')}</div>
                            <div className="text-xs text-gray-500">{fmtMoney(e.unit, q.currency)} / unit{q.toolingCost ? ' + tooling' : ''}</div>
                            {e.belowMoq && <Badge className="mt-1 bg-amber-100 text-amber-700">Below MOQ ({fmtNumber(q.moq)})</Badge>}
                          </>
                        ) : <span className="text-xs text-red-600">Missing exchange rate</span>}
                      </td>
                    )
                  })}
                </tr>
              )}
              {rows.map((r) => (
                <tr key={r.label} className="hover:bg-gray-50">
                  <td className="sticky left-0 z-10 bg-white px-4 py-3 text-sm font-medium text-gray-600">{r.label}</td>
                  {quotes.map((q) => <td key={q._id} className={cx(TD, 'align-top break-words', r.cls?.(q))}>{r.render(q)}</td>)}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
      <p className="text-xs text-gray-500"><span className="mr-1 inline-block h-3 w-3 rounded bg-emerald-100 align-middle" /> Best value in the row (lowest price, MOQ, lead time or estimated total).</p>
    </div>
  )
}

/* ------------------------------------------------------------------ */
/* List mode                                                           */
/* ------------------------------------------------------------------ */
const ListView = ({ group, setGroup, onCompare }) => {
  const [groups, setGroups] = useState([])
  const [groupsLoading, setGroupsLoading] = useState(true)
  const [items, setItems] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0, limit: 25 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [search, setSearchRaw] = useState('')
  const [status, setStatusRaw] = useState('')
  const [validity, setValidityRaw] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState([])
  const debounced = useDebounce(search)
  // Filter changes always return to the first page
  const setSearch = (v) => { setSearchRaw(v); setPage(1) }
  const setStatus = (v) => { setStatusRaw(v); setPage(1) }
  const setValidity = (v) => { setValidityRaw(v); setPage(1) }

  useEffect(() => {
    listQuotationGroups()
      .then((r) => setGroups(r.data || []))
      .catch(() => setGroups([]))
      .finally(() => setGroupsLoading(false))
  }, [])

  const [reloadKey, setReloadKey] = useState(0)
  // Re-runs the fetch effect below (e.g. after a change)
  const load = useCallback(() => setReloadKey((k) => k + 1), [])

  useEffect(() => {
    let alive = true
    listAllQuotations({ search: debounced, status, validity, group, page, limit: 25 })
      .then((r) => {
        if (!alive) return
        setItems(r.data || [])
        setPagination(r.pagination || { page: 1, pages: 1, total: 0, limit: 25 })
        setError('')
      })
      .catch((err) => alive && setError(apiError(err)))
      .finally(() => alive && setLoading(false))
    return () => { alive = false }
  }, [debounced, status, validity, group, page, reloadKey])

  const toggle = (id) => setSelected((sel) => (sel.includes(id) ? sel.filter((x) => x !== id) : sel.length >= MAX_COMPARE ? sel : [...sel, id]))

  const selectGroup = (g) => {
    setGroup(g === group ? '' : g)
    setSelected([])
    setPage(1)
  }

  return (
    <div className="grid gap-6 lg:grid-cols-4">
      <Card title="Comparison groups" subtitle="Offers grouped by RFQ reference or product" className="lg:col-span-1" noBody>
        {groupsLoading ? (
          <div className="flex justify-center py-8"><Spinner className="h-6 w-6" /></div>
        ) : groups.length === 0 ? (
          <p className="px-6 py-6 text-sm text-gray-400">No quotations recorded yet.</p>
        ) : (
          <ul className="max-h-[32rem] divide-y divide-gray-100 overflow-y-auto">
            {groups.map((g) => {
              const active = group === g.key
              return (
                <li key={`${g.isRfq}-${g.key}`}>
                  <button onClick={() => selectGroup(g.key)} className={cx('w-full px-4 py-3 text-left transition-colors', active ? 'bg-red-50' : 'hover:bg-gray-50')}>
                    <div className="flex items-start justify-between gap-2">
                      <span className={cx('text-sm font-semibold', active ? 'text-[#F41703]' : 'text-gray-900')}>{g.key}</span>
                      {g.isRfq && <span className="rounded bg-gray-100 px-1.5 py-0.5 text-[10px] font-bold uppercase text-gray-500">RFQ</span>}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-gray-500">
                      <span>{g.quotations} quote{g.quotations === 1 ? '' : 's'} · {g.supplierCount} supplier{g.supplierCount === 1 ? '' : 's'}</span>
                      {g.latest && <span>· {timeAgo(g.latest)}</span>}
                    </div>
                    {g.supplierCount >= 2 && <Badge className="mt-1.5 bg-emerald-100 text-emerald-700">Ready to compare</Badge>}
                  </button>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <div className="space-y-4 lg:col-span-3">
        <Card noBody>
          <div className="flex flex-col gap-3 border-b border-gray-100 p-4 md:flex-row md:items-center">
            <SearchInput value={search} onChange={setSearch} placeholder="Search product, RFQ, quote no. or supplier…" className="flex-1" />
            <Select value={status} onChange={(e) => setStatus(e.target.value)} placeholder="All statuses" options={STATUS_OPTIONS} className="md:w-44" />
            <Select value={validity} onChange={(e) => setValidity(e.target.value)} className="md:w-40"
              options={[{ value: '', label: 'Any validity' }, { value: 'valid', label: 'Still valid' }, { value: 'expired', label: 'Expired' }]} />
          </div>
          {(group || selected.length > 0) && (
            <div className="flex flex-wrap items-center justify-between gap-3 border-b border-gray-100 bg-gray-50 px-4 py-2.5">
              <div className="flex items-center gap-2 text-sm text-gray-600">
                {group && (
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-semibold text-gray-700 shadow-sm">
                    Group: {group}
                    <button onClick={() => selectGroup(group)} className="text-gray-400 hover:text-red-600" aria-label="Clear group"><Icon name="close" className="h-3 w-3" /></button>
                  </span>
                )}
                {selected.length > 0 && <span>{selected.length} selected{selected.length >= MAX_COMPARE && ' (maximum)'}</span>}
              </div>
              <div className="flex gap-2">
                {selected.length > 0 && <Button size="sm" variant="ghost" onClick={() => setSelected([])}>Clear selection</Button>}
                {group && selected.length === 0 && items.length >= 2 && (
                  <Button size="sm" variant="secondary" icon="compare" onClick={() => onCompare(items.slice(0, MAX_COMPARE).map((q) => q._id))}>Compare all in group</Button>
                )}
                <Button size="sm" icon="compare" disabled={selected.length < 2} onClick={() => onCompare(selected)}>Compare ({selected.length})</Button>
              </div>
            </div>
          )}
          {error && <div className="p-4"><ErrorBanner message={error} onRetry={load} /></div>}
          {loading ? (
            <div className="flex justify-center py-12"><Spinner className="h-8 w-8" /></div>
          ) : items.length === 0 ? (
            <EmptyState icon="quote" title="No quotations found" message="Quotations are added from each supplier's profile, under the Quotations tab." />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full">
                <thead className="border-b border-gray-200 bg-gray-50">
                  <tr>
                    <th className="w-10 px-4 py-3" />
                    <th className={TH}>Product</th><th className={TH}>Supplier</th><th className={TH}>Unit price</th><th className={TH}>MOQ</th>
                    <th className={TH}>Lead time</th><th className={TH}>Terms</th><th className={TH}>Valid until</th><th className={TH}>Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {items.map((q) => (
                    <tr key={q._id} className={cx('hover:bg-gray-50', selected.includes(q._id) && 'bg-red-50/40')}>
                      <td className="px-4 py-3">
                        <input type="checkbox" checked={selected.includes(q._id)} disabled={!selected.includes(q._id) && selected.length >= MAX_COMPARE}
                          onChange={() => toggle(q._id)} className="h-4 w-4 rounded border-gray-300 text-[#F41703] focus:ring-[#F41703]" aria-label="Select for comparison" />
                      </td>
                      <td className={TD}>
                        <div className="font-semibold">{q.productName}</div>
                        <div className="text-xs text-gray-500">
                          {q.rfqReference && <span className="mr-2 rounded bg-gray-100 px-1.5 py-0.5">{q.rfqReference}</span>}
                          {fmtDate(q.quotationDate)} · v{q.revisionNumber || 1}
                        </div>
                      </td>
                      <td className={TD}>
                        {q.supplier ? (
                          <>
                            <Link to={`/suppliers/${q.supplier._id}?tab=quotations`} className="font-medium text-gray-900 hover:text-[#F41703]">{q.supplier.companyName}</Link>
                            <div className="mt-0.5 flex items-center gap-2 text-xs text-gray-500">{q.supplier.supplierCode}<SupplierStatusBadge status={q.supplier.status} archived={q.supplier.isArchived} /></div>
                          </>
                        ) : <span className="text-gray-400">—</span>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap')}>
                        <div className="font-semibold">{fmtMoney(q.unitPrice, q.currency)}</div>
                        {q.currency !== 'USD' && q.unitPriceUSD != null && <div className="text-xs text-gray-500">≈ {fmtMoney(q.unitPriceUSD, 'USD')}</div>}
                      </td>
                      <td className={cx(TD, 'whitespace-nowrap')}>{q.moq != null ? fmtNumber(q.moq) : '—'}</td>
                      <td className={cx(TD, 'whitespace-nowrap')}>{q.leadTimeDays != null ? `${q.leadTimeDays}d` : '—'}</td>
                      <td className={TD}>{[q.incoterm, q.paymentTerms].filter(Boolean).join(' · ') || '—'}</td>
                      <td className={cx(TD, 'whitespace-nowrap')}><Validity date={q.validUntil} /></td>
                      <td className={TD}><MapBadge map={QUOTATION_STATUS} value={q.status} /></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={pagination.limit} onChange={setPage} />
        </Card>
      </div>
    </div>
  )
}

const SupplierQuotations = () => {
  const [params, setParams] = useSearchParams()
  const compareParam = params.get('compare') || ''
  const group = params.get('group') || ''
  const compareIds = useMemo(() => compareParam.split(',').filter(Boolean), [compareParam])

  const update = (changes) => {
    const next = new URLSearchParams(params)
    Object.entries(changes).forEach(([k, v]) => (v ? next.set(k, v) : next.delete(k)))
    setParams(next)
  }

  const comparing = compareIds.length >= 2

  return (
    <div className="space-y-6">
      <PageHeader
        title="Quotations & Comparison"
        subtitle={comparing ? 'Side-by-side view of supplier offers, normalised to USD' : 'All supplier offers. Select two or more to compare them side by side.'}
        breadcrumb={[{ label: 'Suppliers', to: '/suppliers' }, { label: 'Quotations' }]}
      />
      {comparing ? (
        <CompareView key={compareParam} ids={compareIds} onBack={() => update({ compare: '' })} />
      ) : (
        <ListView group={group} setGroup={(g) => update({ group: g })} onCompare={(ids) => update({ compare: ids.join(',') })} />
      )}
    </div>
  )
}

export default SupplierQuotations
