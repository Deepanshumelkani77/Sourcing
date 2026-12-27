import React from 'react'
import api from '../config/axios'
import RequestInbox, { Section, Field, personName, fmtDateTime } from '../components/inbox/RequestInbox'
import { Icon, CONTROL, LABEL } from '../components/ops/OpsUI'
import { WEBSITE_URL } from '../utils/supplierConstants'

const SYMBOL = { INR: '₹', USD: '$', CNY: '¥' }
const money = (n, cur = 'INR') =>
  n == null || n === '' ? '' : `${SYMBOL[cur] || ''}${Number(n).toLocaleString(cur === 'INR' ? 'en-IN' : 'en-US', { maximumFractionDigits: 2 })}`

const productImage = (r) => r.productId?.images?.[0]

const config = {
  module: 'product_requests',
  title: 'Product Requests',
  subtitle: 'Price quote requests customers send from product pages.',
  crumb: 'Leads / Product Requests',
  icon: 'bag',
  csvName: 'product-requests',
  endpoint: '/api/quotations',
  listKey: 'quotations',
  leadKey: 'lead',
  notesKey: 'adminNotes',
  newStatus: 'pending',
  openStatuses: ['pending', 'in_progress', 'quoted'],
  statuses: {
    pending: { label: 'New', tone: 'blue', hint: 'Nobody has started on this yet' },
    in_progress: { label: 'In progress', tone: 'amber', hint: 'Checking price with suppliers' },
    quoted: { label: 'Quoted', tone: 'violet', hint: 'Price sent — waiting for the customer' },
    completed: { label: 'Completed', tone: 'green', hint: 'Customer accepted / order placed' },
    rejected: { label: 'Rejected', tone: 'red', hint: 'Declined by us or the customer' }
  },
  next: {
    pending: { to: 'in_progress', label: 'Start working on it' },
    quoted: { to: 'completed', label: 'Mark as completed' }
  },
  topicLabel: 'Product',
  searchPlaceholder: 'Search customer, company, product…',
  emptyTitle: 'No product requests yet',
  emptyText: 'When a customer asks for a quote on a product page, it will appear here.',
  name: (r) => personName(r),
  sub: (r) => r.companyName || r.email,
  email: (r) => r.email,
  phone: (r) => r.phone,
  subject: (r) => `Quote for ${r.productName}`,
  topic: (r) => r.productName || r.productId?.productName || 'Product',
  topicSub: (r) => (r.quantity ? `Qty ${Number(r.quantity).toLocaleString('en-IN')}` : '') + (r.message ? `${r.quantity ? ' · ' : ''}${r.message}` : ''),
  thumb: (r) => productImage(r)
    ? <img src={productImage(r)} alt="" className="h-9 w-9 flex-shrink-0 rounded-lg object-cover ring-1 ring-gray-200" />
    : <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-gray-100 text-gray-400"><Icon name="box" /></span>,
  extraColumn: { label: 'Quote', render: (r) => r.quotedPrice != null ? <span className="font-semibold tabular-nums text-gray-900">{money(r.quotedPrice, r.quotedCurrency)}</span> : <span className="text-xs text-gray-400">Not quoted</span> },
  searchText: (r) => [personName(r), r.email, r.phone, r.companyName, r.productName, r.message, r.adminNotes].join(' '),
  stats: (items, n) => {
    const quoted = items.filter((r) => r.quotedPrice != null)
    const decided = (n.completed || 0) + (n.rejected || 0)
    return [
      { label: 'New requests', value: n.pending || 0, hint: 'Waiting to be picked up', icon: 'alert', tone: 'bg-blue-50 text-blue-600', tab: 'pending' },
      { label: 'In progress', value: n.in_progress || 0, hint: 'Getting supplier prices', icon: 'clock', tone: 'bg-amber-50 text-amber-600', tab: 'in_progress' },
      { label: 'Quoted', value: n.quoted || 0, hint: `${quoted.length} quotes sent in total`, icon: 'money', tone: 'bg-violet-50 text-violet-600', tab: 'quoted' },
      { label: 'Won', value: n.completed || 0, hint: decided ? `${Math.round(((n.completed || 0) / decided) * 100)}% win rate` : 'No decisions yet', icon: 'checkCircle', tone: 'bg-emerald-50 text-emerald-600', tab: 'completed' }
    ]
  },
  toForm: (r) => ({
    status: r.status || 'pending',
    adminNotes: r.adminNotes || '',
    quotedPrice: r.quotedPrice == null ? '' : String(r.quotedPrice),
    quotedCurrency: r.quotedCurrency || 'INR'
  }),
  validate: (f) => {
    if (f.quotedPrice !== '' && (Number.isNaN(Number(f.quotedPrice)) || Number(f.quotedPrice) < 0)) return 'Quoted price must be a positive number.'
    if (f.status === 'quoted' && f.quotedPrice === '') return 'Enter the quoted price before marking it as Quoted.'
    return ''
  },
  save: async (id, f) => (await api.patch(`/api/quotations/${id}/status`, {
    status: f.status,
    adminNotes: f.adminNotes,
    quotedPrice: f.quotedPrice === '' ? null : Number(f.quotedPrice),
    quotedCurrency: f.quotedCurrency,
    assignedTo: f.assignedTo
  })).data.quotation,
  convertEndpoint: (id) => `/api/quotations/${id}/convert-to-lead`,
  deleteEndpoint: (id) => `/api/quotations/${id}`,
  renderForm: ({ form, set, canEdit }) => (
    <div className="sm:col-span-2">
      <label className={LABEL}>Quoted price {form.status === 'quoted' && <span className="text-red-500">*</span>}</label>
      <div className="flex gap-2">
        <select value={form.quotedCurrency} onChange={set('quotedCurrency')} disabled={!canEdit} className={`${CONTROL} !w-28`} aria-label="Currency">
          <option value="INR">₹ INR</option>
          <option value="USD">$ USD</option>
          <option value="CNY">¥ CNY</option>
        </select>
        <input value={form.quotedPrice} onChange={(e) => set('quotedPrice')(e.target.value.replace(/[^\d.]/g, ''))} disabled={!canEdit}
          inputMode="decimal" placeholder="Price per unit" className={CONTROL} aria-label="Quoted price" />
      </div>
    </div>
  ),
  renderDetails: (r) => (
    <Section title="Requested product" icon="bag">
      <div className="flex items-center gap-3">
        {productImage(r)
          ? <img src={productImage(r)} alt="" className="h-16 w-16 rounded-xl object-cover ring-1 ring-gray-200" />
          : <span className="flex h-16 w-16 items-center justify-center rounded-xl bg-gray-100 text-gray-400"><Icon name="box" className="h-6 w-6" /></span>}
        <div className="min-w-0">
          <p className="font-semibold text-gray-900">{r.productName}</p>
          {(r.productSlug || r.productId?.slug) && (
            <a href={`${WEBSITE_URL}/product/${r.productSlug || r.productId.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-gray-500 hover:text-[#F41703]">
              View on website <Icon name="arrowRight" className="h-3 w-3" />
            </a>
          )}
        </div>
      </div>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 border-t border-gray-100 pt-2 sm:grid-cols-2">
        <Field label="Quantity">{r.quantity ? Number(r.quantity).toLocaleString('en-IN') : ''}</Field>
        <Field label="Company">{r.companyName}</Field>
        <Field label="Current quote">{r.quotedPrice != null ? money(r.quotedPrice, r.quotedCurrency) : ''}</Field>
        <Field label="Received">{fmtDateTime(r.createdAt)}</Field>
        <Field label="Customer message" wide>{r.message && <span className="whitespace-pre-line">{r.message}</span>}</Field>
      </dl>
    </Section>
  ),
  csv: {
    header: ['Date', 'Name', 'Company', 'Email', 'Phone', 'Product', 'Quantity', 'Message', 'Status', 'Quoted price', 'Currency', 'Handled by', 'Lead', 'Notes'],
    row: (r) => [fmtDateTime(r.createdAt), personName(r), r.companyName, r.email, r.phone, r.productName, r.quantity, r.message, config.statuses[r.status]?.label, r.quotedPrice, r.quotedPrice != null ? r.quotedCurrency || 'INR' : '', personName(r.assignedTo), r.lead?.leadNumber, r.adminNotes]
  }
}

const AdminQuotations = () => <RequestInbox config={config} />

export default AdminQuotations
