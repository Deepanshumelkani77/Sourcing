import React from 'react'
import { Link } from 'react-router-dom'
import api from '../config/axios'
import RequestInbox, { Section, Field, personName, fmtDateTime } from '../components/inbox/RequestInbox'

const author = (r) => (r.userId && typeof r.userId === 'object' ? r.userId : {})
const nameOf = (r) => r.userName || personName(author(r)) || 'Customer'

const Stars = ({ n = 0, size = 'h-4 w-4' }) => (
  <span className="inline-flex items-center gap-0.5" aria-label={`${n} out of 5 stars`}>
    {[1, 2, 3, 4, 5].map((i) => (
      <svg key={i} viewBox="0 0 20 20" className={`${size} ${i <= n ? 'text-amber-400' : 'text-gray-200'}`} fill="currentColor" aria-hidden="true">
        <path d="M9.05 2.93c.3-.92 1.6-.92 1.9 0l1.07 3.29a1 1 0 00.95.69h3.46c.97 0 1.37 1.24.59 1.81l-2.8 2.03a1 1 0 00-.36 1.12l1.07 3.29c.3.92-.76 1.69-1.54 1.12l-2.8-2.03a1 1 0 00-1.18 0l-2.8 2.03c-.78.57-1.84-.2-1.54-1.12l1.07-3.29a1 1 0 00-.36-1.12L2.98 8.72c-.78-.57-.38-1.81.59-1.81h3.46a1 1 0 00.95-.69l1.07-3.29z" />
      </svg>
    ))}
  </span>
)

const config = {
  module: 'reviews',
  title: 'Reviews',
  subtitle: 'Ratings customers leave after delivery. Published reviews show on the website.',
  crumb: 'CRM / Reviews',
  icon: 'star',
  csvName: 'reviews',
  endpoint: '/api/reviews',
  listKey: 'reviews',
  leadKey: null,
  noOwner: true,
  notesKey: 'adminResponse',
  notesLabel: 'Public reply',
  notesPlaceholder: 'Thank the customer or answer their concern…',
  notesHint: 'Shown under the review on the website once it is published.',
  notesMax: 1000,
  newStatus: 'pending',
  openStatuses: ['pending'],
  statuses: {
    pending: { label: 'Awaiting review', tone: 'amber', hint: 'Not visible on the website yet' },
    approved: { label: 'Published', tone: 'green', hint: 'Visible on the website' },
    rejected: { label: 'Hidden', tone: 'gray', hint: 'Not shown on the website' }
  },
  next: { pending: { to: 'approved', label: 'Publish review' } },
  topicLabel: 'Review',
  searchPlaceholder: 'Search customer, order, title or text…',
  emptyTitle: 'No reviews yet',
  emptyText: 'Customers can review an order after it is delivered.',
  deleteTitle: 'Delete this review?',
  deleteHint: "This can't be undone. Hide it instead to keep it out of the website but on record.",
  name: nameOf,
  sub: (r) => `Order ${r.orderNumber}`,
  email: (r) => author(r).email,
  phone: () => '',
  subject: (r) => `Thank you for your review of order ${r.orderNumber}`,
  topic: (r) => r.title,
  topicSub: (r) => r.comment,
  thumb: (r) => <span className="flex-shrink-0"><Stars n={r.rating} size="h-3.5 w-3.5" /></span>,
  extraColumn: { label: 'Replied', render: (r) => (r.adminResponse ? <span className="text-xs font-semibold text-emerald-600">Replied</span> : <span className="text-xs text-gray-400">No reply</span>) },
  extraFilter: {
    label: 'Rating',
    options: [5, 4, 3, 2, 1].map((n) => ({ v: String(n), l: `${n} star${n > 1 ? 's' : ''}` })).concat([{ v: 'low', l: 'Low (1–2 stars)' }, { v: 'noreply', l: 'Not replied yet' }]),
    test: (r, v) => (v === 'low' ? r.rating <= 2 : v === 'noreply' ? !r.adminResponse : String(r.rating) === v)
  },
  extraSorts: [
    { v: 'high', l: 'Highest rating', fn: (a, b) => b.rating - a.rating },
    { v: 'low', l: 'Lowest rating', fn: (a, b) => a.rating - b.rating }
  ],
  searchText: (r) => [nameOf(r), author(r).email, r.orderNumber, r.title, r.comment, r.adminResponse].join(' '),
  stats: (items, n) => {
    const avg = items.length ? items.reduce((s, r) => s + (r.rating || 0), 0) / items.length : 0
    const pub = items.filter((r) => r.status === 'approved')
    const low = items.filter((r) => r.rating <= 2)
    const replied = items.filter((r) => r.adminResponse).length
    return [
      { label: 'Average rating', value: items.length ? `${avg.toFixed(1)} ★` : '—', hint: `from ${items.length} review${items.length === 1 ? '' : 's'}`, icon: 'star', tone: 'bg-amber-50 text-amber-500' },
      { label: 'Awaiting review', value: n.pending || 0, hint: 'Not on the website yet', icon: 'alert', tone: 'bg-blue-50 text-blue-600', tab: 'pending' },
      { label: 'Published', value: pub.length, hint: items.length ? `${Math.round((replied / items.length) * 100)}% have a reply` : 'Shown on the website', icon: 'checkCircle', tone: 'bg-emerald-50 text-emerald-600', tab: 'approved' },
      { label: 'Low ratings', value: low.length, hint: low.length ? '1–2 stars — follow up' : 'No unhappy customers', icon: 'flag', tone: low.length ? 'bg-red-50 text-red-600' : 'bg-gray-50 text-gray-500' }
    ]
  },
  toForm: (r) => ({ status: r.status || 'pending', adminResponse: r.adminResponse || '' }),
  save: async (id, f) => (await api.patch(`/api/reviews/${id}/status`, { status: f.status, adminResponse: f.adminResponse })).data.review,
  deleteEndpoint: (id) => `/api/reviews/${id}`,
  renderDetails: (r) => (
    <Section title="Review" icon="star">
      <div className="flex items-center gap-3">
        <Stars n={r.rating} size="h-6 w-6" />
        <span className="text-lg font-bold text-gray-900">{r.rating}.0</span>
        {r.rating <= 2 && <span className="rounded-md bg-red-50 px-1.5 py-0.5 text-[11px] font-semibold text-red-700">Unhappy customer</span>}
      </div>
      <p className="mt-3 text-base font-semibold text-gray-900">{r.title}</p>
      <p className="mt-1 whitespace-pre-line text-sm leading-relaxed text-gray-700">{r.comment}</p>
      {r.adminResponse && (
        <div className="mt-3 rounded-xl border-l-4 border-[#F41703] bg-orange-50/60 px-3 py-2">
          <p className="text-[11px] font-bold uppercase tracking-wide text-[#F41703]">Your reply</p>
          <p className="mt-0.5 whitespace-pre-line text-sm text-gray-700">{r.adminResponse}</p>
        </div>
      )}
      <dl className="mt-3 grid grid-cols-1 gap-x-4 border-t border-gray-100 pt-2 sm:grid-cols-2">
        <Field label="Order"><Link to={`/orders?search=${encodeURIComponent(r.orderNumber)}`} className="font-mono font-semibold text-[#F41703] hover:underline">{r.orderNumber}</Link></Field>
        <Field label="Posted">{fmtDateTime(r.createdAt)}</Field>
        <Field label="Marked helpful">{r.helpful ? `${r.helpful} time${r.helpful === 1 ? '' : 's'}` : ''}</Field>
        <Field label="Customer email">{author(r).email}</Field>
      </dl>
    </Section>
  ),
  csv: {
    header: ['Date', 'Customer', 'Email', 'Order', 'Rating', 'Title', 'Review', 'Status', 'Reply'],
    row: (r) => [fmtDateTime(r.createdAt), nameOf(r), author(r).email, r.orderNumber, r.rating, r.title, r.comment, config.statuses[r.status]?.label, r.adminResponse]
  }
}

const AdminReviews = () => <RequestInbox config={config} />

export default AdminReviews
