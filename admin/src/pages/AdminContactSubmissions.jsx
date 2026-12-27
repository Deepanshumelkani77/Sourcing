import React from 'react'
import api from '../config/axios'
import RequestInbox, { Section, personName, fmtDateTime } from '../components/inbox/RequestInbox'

const SUBJECT_TONE = {
  'Sourcing Quote': 'bg-orange-50 text-orange-700',
  'Machinery Sourcing': 'bg-sky-50 text-sky-700',
  'Product Sourcing': 'bg-violet-50 text-violet-700',
  'Quality Inspection': 'bg-emerald-50 text-emerald-700',
  'Logistics Inquiry': 'bg-indigo-50 text-indigo-700',
  Partnership: 'bg-pink-50 text-pink-700',
  'General Inquiry': 'bg-gray-100 text-gray-700'
}

const config = {
  module: 'contact_submissions',
  title: 'Contact Submissions',
  subtitle: 'Messages sent from the website contact form.',
  crumb: 'Leads / Contact Submissions',
  icon: 'note',
  csvName: 'contact-submissions',
  endpoint: '/api/contact',
  listKey: 'contacts',
  leadKey: 'lead',
  notesKey: 'adminNotes',
  newStatus: 'pending',
  openStatuses: ['pending', 'contacted'],
  statuses: {
    pending: { label: 'New', tone: 'blue', hint: 'Not replied to yet' },
    contacted: { label: 'Contacted', tone: 'amber', hint: 'We replied — waiting on the customer' },
    resolved: { label: 'Resolved', tone: 'green', hint: 'Answered and closed' },
    spam: { label: 'Spam', tone: 'gray', hint: 'Junk or irrelevant message' }
  },
  next: {
    pending: { to: 'contacted', label: 'Mark as contacted' },
    contacted: { to: 'resolved', label: 'Mark as resolved' }
  },
  topicLabel: 'Message',
  searchPlaceholder: 'Search name, email, subject or message…',
  emptyTitle: 'No messages yet',
  emptyText: 'Messages from the website contact form will appear here.',
  name: (r) => personName(r),
  sub: (r) => r.email,
  email: (r) => r.email,
  phone: (r) => r.phone,
  subject: (r) => r.subject,
  topic: (r) => r.subject || 'General Inquiry',
  topicSub: (r) => r.message,
  thumb: (r) => (
    <span className={`hidden flex-shrink-0 rounded-md px-1.5 py-0.5 text-[10px] font-bold uppercase xl:inline ${SUBJECT_TONE[r.subject] || SUBJECT_TONE['General Inquiry']}`}>
      {(r.subject || 'General').split(' ')[0]}
    </span>
  ),
  searchText: (r) => [personName(r), r.email, r.phone, r.subject, r.message, r.adminNotes].join(' '),
  stats: (items, n) => {
    const week = items.filter((r) => Date.now() - new Date(r.createdAt) < 7 * 86400000).length
    const done = (n.resolved || 0)
    const real = items.length - (n.spam || 0)
    return [
      { label: 'New messages', value: n.pending || 0, hint: 'Waiting for a reply', icon: 'alert', tone: 'bg-blue-50 text-blue-600', tab: 'pending' },
      { label: 'Contacted', value: n.contacted || 0, hint: 'Waiting on the customer', icon: 'clock', tone: 'bg-amber-50 text-amber-600', tab: 'contacted' },
      { label: 'Resolved', value: done, hint: real ? `${Math.round((done / real) * 100)}% of genuine messages` : 'No messages yet', icon: 'checkCircle', tone: 'bg-emerald-50 text-emerald-600', tab: 'resolved' },
      { label: 'This week', value: week, hint: `${items.filter((r) => r.lead).length} turned into leads`, icon: 'calendar', tone: 'bg-red-50 text-[#F41703]' }
    ]
  },
  toForm: (r) => ({ status: r.status || 'pending', adminNotes: r.adminNotes || '' }),
  save: async (id, f) => (await api.patch(`/api/contact/${id}`, { status: f.status, adminNotes: f.adminNotes, assignedTo: f.assignedTo })).data.contact,
  convertEndpoint: (id) => `/api/contact/${id}/convert-to-lead`,
  deleteEndpoint: (id) => `/api/contact/${id}`,
  renderDetails: (r) => (
    <Section title="Message" icon="note">
      <span className={`inline-block rounded-md px-2 py-0.5 text-xs font-semibold ${SUBJECT_TONE[r.subject] || SUBJECT_TONE['General Inquiry']}`}>{r.subject || 'General Inquiry'}</span>
      <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-800">{r.message}</p>
      <p className="mt-3 text-xs text-gray-400">Sent {fmtDateTime(r.createdAt)}</p>
    </Section>
  ),
  csv: {
    header: ['Date', 'Name', 'Email', 'Phone', 'Subject', 'Message', 'Status', 'Handled by', 'Lead', 'Notes'],
    row: (r) => [fmtDateTime(r.createdAt), personName(r), r.email, r.phone, r.subject, r.message, config.statuses[r.status]?.label, personName(r.assignedTo), r.lead?.leadNumber, r.adminNotes]
  }
}


const AdminContactSubmissions = () => <RequestInbox config={config} />

export default AdminContactSubmissions
