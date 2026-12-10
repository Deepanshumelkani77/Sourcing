import React, { useCallback, useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import { apiError, listProductReviews } from '../../services/supplierApi'
import { PRODUCT_VERIFICATION, WEBSITE_URL, fmtDate, fmtNumber, timeAgo, userName } from '../../utils/supplierConstants'
import ProductReviewModal from '../../components/suppliers/ProductReviewModal'
import {
  Badge,
  EmptyState,
  ErrorBanner,
  FilterChips,
  Icon,
  PageHeader,
  Pagination,
  SearchInput,
  Spinner,
  useDebounce,
  useSupplierPerms
} from '../../components/suppliers/ui'

const LIMIT = 25
const STATUS_OPTIONS = [
  { value: 'pending', label: 'Awaiting verification' },
  { value: 'verified', label: 'Verified' },
  { value: 'rejected', label: 'Rejected' }
]

// Products suppliers added on the website, waiting to be verified and published
const SupplierProductReviews = () => {
  const { user } = useAuth()
  const perms = useSupplierPerms(user, can)
  const [params, setParams] = useSearchParams()
  const status = params.get('status') || 'pending'
  const page = Number(params.get('page')) || 1

  const [search, setSearch] = useState('')
  const q = useDebounce(search)
  const [rows, setRows] = useState([])
  const [pagination, setPagination] = useState({ page: 1, pages: 1, total: 0 })
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [reviewing, setReviewing] = useState(null)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await listProductReviews({ status, search: q, page, limit: LIMIT })
      setRows(res.data)
      setPagination(res.pagination)
    } catch (err) {
      setError(apiError(err, 'Failed to load products'))
    } finally {
      setLoading(false)
    }
  }, [status, q, page])

  useEffect(() => { load() }, [load])

  const setStatus = (v) => setParams(v && v !== 'pending' ? { status: v } : {}, { replace: true })
  const setPage = (p) => {
    const next = new URLSearchParams(params)
    next.set('page', p)
    setParams(next, { replace: true })
  }

  return (
    <div className="space-y-6">
      <PageHeader
        title="Product verification"
        subtitle="Products suppliers add on the website. Verify them to publish on the website catalogue, or reject with a reason."
        breadcrumb={[{ label: 'Suppliers', to: '/suppliers' }, { label: 'Product verification' }]}
      />

      <div className="flex flex-col gap-3 rounded-xl border border-gray-200 bg-white p-4 shadow-sm md:flex-row md:items-center md:justify-between">
        <FilterChips options={STATUS_OPTIONS} value={status} onChange={(v) => setStatus(v || 'pending')} />
        <SearchInput value={search} onChange={setSearch} placeholder="Search product name" className="md:w-72" />
      </div>

      <ErrorBanner message={error} onRetry={load} />

      <div className="relative overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        {loading && (
          <div className="absolute inset-0 z-10 flex items-center justify-center bg-white/60"><Spinner className="h-8 w-8" /></div>
        )}
        {!loading && rows.length === 0 ? (
          <EmptyState
            icon="box"
            title={status === 'pending' ? 'Nothing awaiting verification' : `No ${STATUS_OPTIONS.find((o) => o.value === status)?.label.toLowerCase()} products`}
            message={status === 'pending' ? 'When suppliers add products in their portal, they appear here for review.' : undefined}
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead className="border-b border-gray-200 bg-gray-50">
                <tr>
                  {['Product', 'Supplier', 'MOQ', status === 'pending' ? 'Submitted' : 'Reviewed', 'Status', ''].map((h) => (
                    <th key={h} className="whitespace-nowrap px-6 py-3 text-left text-xs font-medium uppercase tracking-wider text-gray-500">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {rows.map((p) => {
                  const st = PRODUCT_VERIFICATION[p.verification?.status] || PRODUCT_VERIFICATION.pending
                  const listing = p.product && typeof p.product === 'object' ? p.product : null
                  return (
                    <tr key={p._id} className="align-top hover:bg-gray-50">
                      <td className="px-6 py-4">
                        <div className="flex gap-3">
                          <div className="flex h-12 w-12 flex-shrink-0 items-center justify-center overflow-hidden rounded-lg border border-gray-200 bg-gray-50">
                            {p.images?.[0] ? <img src={p.images[0].url} alt="" className="h-full w-full object-cover" /> : <Icon name="box" className="h-5 w-5 text-gray-300" />}
                          </div>
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-gray-900">{p.productName}</p>
                            <p className="text-xs text-gray-500">{p.category || 'No category'}{p.images?.length ? ` · ${p.images.length} image${p.images.length > 1 ? 's' : ''}` : ''}</p>
                            {listing && (
                              listing.status === 'active'
                                ? <a href={`${WEBSITE_URL}/product/${listing.slug}`} target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-blue-600 hover:underline">On website: {listing.productName} ↗</a>
                                : <p className="text-xs text-gray-500">Catalogue: {listing.productName} ({listing.status})</p>
                            )}
                          </div>
                        </div>
                      </td>
                      <td className="px-6 py-4 text-sm">
                        {p.supplier ? (
                          <Link to={`/suppliers/${p.supplier._id}?tab=products`} className="font-medium text-gray-900 hover:text-[#F41703]">{p.supplier.companyName}</Link>
                        ) : '—'}
                        <p className="font-mono text-xs text-gray-500">{p.supplier?.supplierCode}</p>
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-700">{p.moq != null ? `${fmtNumber(p.moq)} ${p.moqUnit || ''}` : '—'}</td>
                      <td className="whitespace-nowrap px-6 py-4 text-sm text-gray-600">
                        {status === 'pending' ? (
                          <span title={fmtDate(p.verification?.submittedAt)}>{timeAgo(p.verification?.submittedAt || p.createdAt)}</span>
                        ) : (
                          <>
                            <p>{fmtDate(p.verification?.reviewedAt)}</p>
                            {p.verification?.reviewedBy && <p className="text-xs text-gray-400">{userName(p.verification.reviewedBy)}</p>}
                          </>
                        )}
                      </td>
                      <td className="px-6 py-4">
                        <Badge className={st.badge}>{st.label}</Badge>
                        {p.verification?.status === 'rejected' && p.verification.notes && <p className="mt-1 max-w-xs text-xs text-gray-500 line-clamp-2">{p.verification.notes}</p>}
                      </td>
                      <td className="whitespace-nowrap px-6 py-4 text-right">
                        {perms.approve && p.supplier && (
                          <button
                            onClick={() => setReviewing(p)}
                            className={status === 'pending' ? 'rounded-md bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700' : 'text-sm font-semibold text-emerald-700 hover:text-emerald-900'}
                          >
                            {status === 'pending' ? 'Review' : 'Re-review'}
                          </button>
                        )}
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {pagination.pages > 1 && <Pagination page={pagination.page} pages={pagination.pages} total={pagination.total} limit={LIMIT} onChange={setPage} />}

      <ProductReviewModal
        open={!!reviewing}
        item={reviewing}
        supplier={reviewing?.supplier}
        onClose={() => setReviewing(null)}
        onDone={() => { setReviewing(null); load() }}
      />
    </div>
  )
}

export default SupplierProductReviews
