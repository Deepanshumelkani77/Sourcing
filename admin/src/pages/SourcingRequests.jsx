import React from 'react'
import api from '../config/axios'
import RequestInbox, { Section, Field, personName, fmtDateTime } from '../components/inbox/RequestInbox'

const fmtDay = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '')

const ServiceChips = ({ list = [], max = 99 }) => (
  <div className="flex flex-wrap gap-1">
    {list.slice(0, max).map((s) => (
      <span key={s} className="rounded-md bg-orange-50 px-1.5 py-0.5 text-[11px] font-semibold text-orange-700 ring-1 ring-inset ring-orange-600/10">{s}</span>
    ))}
    {list.length > max && <span className="rounded-md bg-gray-100 px-1.5 py-0.5 text-[11px] font-semibold text-gray-600">+{list.length - max}</span>}
  </div>
)

const config = {
  module: 'service_requests',
  title: 'Service Requests',
  subtitle: 'Sourcing service enquiries submitted from the Services page.',
  crumb: 'Leads / Service Requests',
  icon: 'briefcase',
  csvName: 'service-requests',
  endpoint: '/api/sourcing-requests',
  listKey: 'data',
  leadKey: 'leadId',
  notesKey: 'notes',
  newStatus: 'New',
  openStatuses: ['New', 'Contacted', 'Qualified', 'In Progress'],
  statuses: {
    New: { label: 'New', tone: 'blue', hint: 'Nobody has contacted the customer yet' },
    Contacted: { label: 'Contacted', tone: 'amber', hint: 'First call / email done' },
    Qualified: { label: 'Qualified', tone: 'indigo', hint: 'Genuine requirement, worth pursuing' },
    'In Progress': { label: 'In progress', tone: 'violet', hint: 'Sourcing work under way' },
    Completed: { label: 'Completed', tone: 'green', hint: 'Delivered / won' },
    Lost: { label: 'Lost', tone: 'red', hint: 'Customer went elsewhere or dropped it' }
  },
  next: {
    New: { to: 'Contacted', label: 'Mark as contacted' },
    Contacted: { to: 'Qualified', label: 'Mark as qualified' },
    Qualified: { to: 'In Progress', label: 'Start work' },
    'In Progress': { to: 'Completed', label: 'Mark as completed' }
  },
  topicLabel: 'Requirement',
  searchPlaceholder: 'Search name, company, product, service, country…',
  emptyTitle: 'No service requests yet',
  emptyText: 'Enquiries from the Services page of the website will appear here.',
  name: (r) => r.name || '',
  sub: (r) => r.companyName || r.email,
  email: (r) => r.email,
  phone: (r) => r.phone,
  subject: (r) => `Your sourcing request — ${r.productCategory}`,
  topic: (r) => r.productCategory || 'Sourcing request',
  topicSub: (r) => [(r.selectedServices || []).join(', '), r.quantity && `Qty ${r.quantity}`].filter(Boolean).join(' · '),
  extraColumn: { label: 'Destination', render: (r) => r.destinationCountry || <span className="text-gray-300">—</span> },
  searchText: (r) => [r.name, r.email, r.phone, r.companyName, r.productCategory, r.productSpecifications, r.destinationCountry, ...(r.selectedServices || []), r.notes].join(' '),
  stats: (items, n) => {
    const decided = (n.Completed || 0) + (n.Lost || 0)
    return [
      { label: 'New', value: n.New || 0, hint: 'Not contacted yet', icon: 'alert', tone: 'bg-blue-50 text-blue-600', tab: 'New' },
      { label: 'In pipeline', value: (n.Contacted || 0) + (n.Qualified || 0) + (n['In Progress'] || 0), hint: `${n.Qualified || 0} qualified · ${n['In Progress'] || 0} in progress`, icon: 'clock', tone: 'bg-amber-50 text-amber-600', tab: 'open' },
      { label: 'Completed', value: n.Completed || 0, hint: decided ? `${Math.round(((n.Completed || 0) / decided) * 100)}% win rate` : 'No decisions yet', icon: 'checkCircle', tone: 'bg-emerald-50 text-emerald-600', tab: 'Completed' },
      { label: 'Linked to leads', value: items.filter((r) => r.leadId).length, hint: `of ${items.length} requests`, icon: 'link', tone: 'bg-red-50 text-[#F41703]' }
    ]
  },
  toForm: (r) => ({ status: r.status || 'New', notes: r.notes || '' }),
  save: async (id, f) => (await api.put(`/api/sourcing-requests/${id}`, { status: f.status, notes: f.notes, assignedTo: f.assignedTo })).data.data,
  convertEndpoint: (id) => `/api/sourcing-requests/${id}/convert-to-lead`,
  deleteEndpoint: (id) => `/api/sourcing-requests/${id}`,
  renderDetails: (r) => (
    <Section title="Sourcing requirement" icon="briefcase">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-gray-400">Services needed</p>
      <div className="mt-1"><ServiceChips list={r.selectedServices} /></div>
      <dl className="mt-3 grid grid-cols-1 gap-x-4 border-t border-gray-100 pt-2 sm:grid-cols-2">
        <Field label="Product / category">{r.productCategory}</Field>
        <Field label="Quantity">{r.quantity}</Field>
        <Field label="Target price">{r.targetPrice}</Field>
        <Field label="Destination">{r.destinationCountry}</Field>
        <Field label="Needed by">{fmtDay(r.requiredDeliveryDate)}</Field>
        <Field label="Company">{r.companyName}</Field>
        <Field label="Specifications" wide>{r.productSpecifications && <span className="whitespace-pre-line">{r.productSpecifications}</span>}</Field>
        <Field label="Source">{r.source}</Field>
        <Field label="Received">{fmtDateTime(r.createdAt)}</Field>
      </dl>
    </Section>
  ),
  csv: {
    header: ['Date', 'Name', 'Company', 'Email', 'Phone', 'Services', 'Product', 'Quantity', 'Target price', 'Destination', 'Needed by', 'Status', 'Handled by', 'Lead', 'Notes'],
    row: (r) => [fmtDateTime(r.createdAt), r.name, r.companyName, r.email, r.phone, (r.selectedServices || []).join('; '), r.productCategory, r.quantity, r.targetPrice, r.destinationCountry, fmtDay(r.requiredDeliveryDate), r.status, personName(r.assignedTo), r.leadId?.leadNumber, r.notes]
  }
}

const SourcingRequests = () => <RequestInbox config={config} />

export default SourcingRequests
