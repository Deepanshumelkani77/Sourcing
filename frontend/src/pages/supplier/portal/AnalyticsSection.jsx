import React, { useCallback, useEffect, useState } from 'react'
import { apiError, getSupplierAnalytics } from '../../../services/supplierPortalApi'
import { fmtDate } from '../../../utils/supplierOptions'
import { Button, Card, ErrorBanner, LockedFeature, Spinner, cx } from './ui'
import { tx, list, isZh } from '../../../utils/portalText'

const Stat = ({ label, value, sub, tone = 'text-gray-900' }) => (
  <div className="rounded-xl bg-gray-50 p-4">
    <p className="text-xs font-medium text-gray-500">{label}</p>
    <p className={cx('mt-1 text-2xl font-bold', tone)}>{value}</p>
    {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
  </div>
)

const Bar = ({ value, max, tone = 'bg-[#F41703]' }) => (
  <div className="h-2 overflow-hidden rounded-full bg-gray-100">
    <div className={cx('h-full rounded-full', tone)} style={{ width: `${max ? Math.round((value / max) * 100) : 0}%` }} />
  </div>
)

const pct = (n, d) => (d ? `${Math.round((n / d) * 100)}%` : '—')
const scoreTone = (s) => (s >= 80 ? 'bg-emerald-500' : s >= 50 ? 'bg-amber-500' : 'bg-red-500')
const COMPETITION_TONE = { Low: 'text-emerald-700 bg-emerald-50', Medium: 'text-amber-700 bg-amber-50', High: 'text-red-700 bg-red-50' }
const monthLabel = (m) => new Date(`${m}-01T00:00:00`).toLocaleDateString(isZh() ? 'zh-CN' : 'en-GB', { month: 'short' })

const AnalyticsSection = ({ goTo }) => {
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await getSupplierAnalytics()
      setData(res.data)
    } catch (err) {
      setError(apiError(err, 'Could not load your analytics'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const upgrade = () => goTo('subscription')

  if (loading) return <div className="flex h-64 items-center justify-center"><Spinner /></div>
  if (!data) return <ErrorBanner message={error || tx('Could not load your analytics')} onRetry={load} />

  if (data.locked) {
    return (
      <Card>
        <LockedFeature
          title={tx('Profile and product analytics')}
          message={tx('See how complete and competitive your catalogue is, and track sourcing activity from our team.')}
          plan={data.requiredPlanName?.replace(' Plan', '') || 'Basic'}
          onUpgrade={upgrade}
        />
      </Card>
    )
  }

  const { profile, catalogue, documents, sourcing, productQuality, categoryMix, categoryInsights, performance } = data
  const maxTrend = sourcing ? Math.max(...sourcing.trend.map((t) => t.quotations), 1) : 1

  return (
    <div className="space-y-6">
      <Card
        title={tx('Profile and catalogue')}
        subtitle={tx('Updated {{date}}', { date: fmtDate(data.generatedAt) })}
        actions={<Button variant="secondary" size="sm" icon="refresh" onClick={() => { setLoading(true); load() }}>{tx('Refresh')}</Button>}
      >
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat label={tx('Profile completion')} value={`${profile.completion}%`} tone={profile.completion >= 80 ? 'text-emerald-600' : 'text-gray-900'} sub={tx('Last updated {{date}}', { date: fmtDate(profile.lastUpdatedAt) })} />
          <Stat label={tx('Products listed')} value={`${catalogue.listed} / ${catalogue.limit}`} sub={catalogue.total > catalogue.listed ? tx('+{{n}} added by our team', { n: catalogue.total - catalogue.listed }) : tx('{{n}} categories', { n: catalogue.categories })} />
          <Stat label={tx('Catalogue quality')} value={`${catalogue.averageQuality}%`} sub={tx('Average detail per product')} tone={catalogue.averageQuality >= 80 ? 'text-emerald-600' : 'text-gray-900'} />
          <Stat label={tx('Documents approved')} value={`${documents.approved} / ${documents.total}`} sub={documents.pending ? tx('{{n}} awaiting review', { n: documents.pending }) : documents.expiringSoon ? tx('{{n}} expiring within 30 days', { n: documents.expiringSoon }) : tx('All reviewed')} />
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-2">
          <div>
            <p className="mb-3 text-sm font-semibold text-gray-900">{tx('Product details coverage')}</p>
            <div className="space-y-3 text-sm">
              {[
                ['With images', catalogue.withImages],
                ['With specifications', catalogue.withSpecifications],
                ['With indicative price', catalogue.withPrice],
                ['Customizable', catalogue.customizable]
              ].map(([label, n]) => (
                <div key={label}>
                  <div className="mb-1 flex justify-between text-gray-600"><span>{tx(label)}</span><span className="font-medium text-gray-900">{n} · {pct(n, catalogue.total)}</span></div>
                  <Bar value={n} max={catalogue.total} />
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-3 text-sm font-semibold text-gray-900">{tx('Profile sections')}</p>
            <ul className="space-y-2 text-sm">
              {profile.sections.map((s) => (
                <li key={s.key} className="flex items-center justify-between gap-3">
                  <span className="text-gray-600">{tx(s.label)}</span>
                  <span className={cx('rounded-full px-2 py-0.5 text-xs font-semibold', s.complete ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600')}>
                    {s.done}/{s.total}
                  </span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </Card>

      {data.advanced ? (
        <Card>
          <LockedFeature
            title={tx('Advanced analytics and category insights')}
            message={tx('Per-product quality scores, category mix, sourcing activity and how visible you are in each category.')}
            plan="Professional"
            onUpgrade={upgrade}
          />
        </Card>
      ) : (
        <>
          <div className="grid gap-6 lg:grid-cols-2">
            <Card title={tx('Sourcing activity')} subtitle={tx('Quotations and samples handled with our team, last 6 months')}>
              <div className="grid grid-cols-2 gap-4">
                <Stat label={tx('Quotations')} value={sourcing.quotations} sub={tx('{{a}} shortlisted · {{b}} accepted', { a: sourcing.quotationsShortlisted, b: sourcing.quotationsAccepted })} />
                <Stat label={tx('Samples')} value={sourcing.samplesRequested} sub={tx('{{n}} approved', { n: sourcing.samplesApproved })} />
              </div>
              <div className="mt-6 flex h-32 items-end gap-3" aria-label={tx('Quotations per month')}>
                {sourcing.trend.map((t) => (
                  <div key={t.month} className="flex flex-1 flex-col items-center gap-1">
                    <span className="text-xs font-semibold text-gray-700">{t.quotations || ''}</span>
                    <div className="w-full rounded-t-md bg-[#F41703]/80" style={{ height: `${Math.max((t.quotations / maxTrend) * 88, t.quotations ? 6 : 2)}px` }} />
                    <span className="text-[11px] text-gray-400">{monthLabel(t.month)}</span>
                  </div>
                ))}
              </div>
            </Card>

            <Card title={tx('Category mix')} subtitle={tx('Products per category')}>
              {categoryMix.length === 0 ? (
                <p className="text-sm text-gray-500">{tx('Add categories to your products to see the mix.')}</p>
              ) : (
                <div className="space-y-3 text-sm">
                  {categoryMix.slice(0, 8).map((c) => (
                    <div key={c.category}>
                      <div className="mb-1 flex justify-between text-gray-600"><span className="truncate pr-2">{tx(c.category)}</span><span className="font-medium text-gray-900">{c.count}</span></div>
                      <Bar value={c.count} max={categoryMix[0].count} tone="bg-indigo-500" />
                    </div>
                  ))}
                </div>
              )}
            </Card>
          </div>

          {categoryInsights && (
            <Card title={tx('Category visibility insights')} subtitle={tx('Other active suppliers in your categories, and how many are ranked above you by plan')} bodyClassName="p-0">
              {categoryInsights.length === 0 ? (
                <p className="px-6 py-8 text-sm text-gray-500">{tx('Add product categories in Capabilities to see insights.')}</p>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead className="bg-gray-50 text-left text-xs font-semibold uppercase tracking-wide text-gray-500">
                      <tr>
                        <th className="px-6 py-3">{tx('Category')}</th>
                        <th className="px-4 py-3">{tx('Your products')}</th>
                        <th className="px-4 py-3">{tx('Other suppliers')}</th>
                        <th className="px-4 py-3">{tx('Verified')}</th>
                        <th className="px-4 py-3">{tx('Ranked above you')}</th>
                        <th className="px-6 py-3">{tx('Competition')}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gray-100">
                      {categoryInsights.map((c) => (
                        <tr key={c.category}>
                          <td className="px-6 py-3 font-medium text-gray-900">{tx(c.category)}</td>
                          <td className="px-4 py-3 text-gray-700">{c.yourProducts}</td>
                          <td className="px-4 py-3 text-gray-700">{c.competitors}</td>
                          <td className="px-4 py-3 text-gray-700">{c.verifiedCompetitors}</td>
                          <td className="px-4 py-3 text-gray-700">{c.rankedAhead}</td>
                          <td className="px-6 py-3"><span className={cx('rounded-full px-2.5 py-0.5 text-xs font-semibold', COMPETITION_TONE[c.competition])}>{tx(c.competition)}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </Card>
          )}

          <Card title={tx('Product quality')} subtitle={tx('Complete product details get matched with more buyer requests')} bodyClassName="p-0">
            {productQuality.length === 0 ? (
              <p className="px-6 py-8 text-sm text-gray-500">{tx('No products yet.')}</p>
            ) : (
              <ul className="divide-y divide-gray-100">
                {productQuality.slice(0, 15).map((p) => (
                  <li key={p._id} className="grid gap-2 px-6 py-3 sm:grid-cols-[1fr_200px] sm:items-center">
                    <div className="min-w-0">
                      <p className="truncate font-medium text-gray-900">{p.productName}{p.isFeatured && <span className="ml-2 text-xs text-amber-600">{tx('★ Featured')}</span>}</p>
                      <p className="truncate text-xs text-gray-500">{p.missing.length ? tx('Missing: {{items}}', { items: list(p.missing) }) : tx('All key details provided')}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <div className="flex-1"><Bar value={p.score} max={100} tone={scoreTone(p.score)} /></div>
                      <span className="w-10 text-right text-sm font-semibold text-gray-900">{p.score}%</span>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </>
      )}

      {performance ? (
        <Card title={tx('Performance')} subtitle={tx('Your track record on orders and samples with IndoChinaBridge')}>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Stat label={tx('Orders')} value={performance.orders} sub={tx('{{n}} in progress', { n: performance.activeOrders })} />
            <Stat label={tx('On-time delivery')} value={performance.onTimeRate === null ? '—' : `${performance.onTimeRate}%`} sub={tx('{{n}} delivered', { n: performance.delivered })} />
            <Stat label={tx('Quotation win rate')} value={performance.quotationWinRate === null ? '—' : `${performance.quotationWinRate}%`} sub={tx('Accepted, last 6 months')} />
            <Stat label={tx('Sample approval')} value={performance.sampleApprovalRate === null ? '—' : `${performance.sampleApprovalRate}%`} sub={tx('Last 6 months')} />
          </div>
        </Card>
      ) : (
        !data.advanced && (
          <Card>
            <LockedFeature compact title={tx('Performance analytics')} message={tx('On-time delivery, quotation win rate and sample approval.')} plan="Enterprise" onUpgrade={upgrade} />
          </Card>
        )
      )}
    </div>
  )
}

export default AnalyticsSection
