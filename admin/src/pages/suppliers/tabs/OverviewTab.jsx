import React from 'react'
import { Card, InfoGrid, Badge, Icon, ProgressRow, EmptyState } from '../../../components/suppliers/ui'
import { packagingSummary } from '../../../utils/packaging'
import {
  supplierTypeLabel,
  formatContactTime,
  contactTimeNow,
  ADDRESS_TYPES,
  addressTypeLabel,
  facilityTypeLabel,
  LEAD_SOURCES,
  EVALUATION_MEASURES,
  fmtDate,
  fmtDateTime,
  userName,
  daysUntil
} from '../../../utils/supplierConstants'

const withUnit = (v, unit) => (v === null || v === undefined || v === '' ? null : `${v} ${unit}`)

const Flag = ({ on, label }) => (
  <span className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-xs font-semibold ${on ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-400 line-through'}`}>
    {on && <Icon name="check" className="h-3 w-3" />}
    {label}
  </span>
)

const ContactCard = ({ c }) => (
  <div className="rounded-lg border border-gray-200 p-4">
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0">
        <p className="truncate font-semibold text-gray-900">{c.name}{c.nameChinese && <span className="ml-1.5 font-normal text-gray-500">{c.nameChinese}</span>}</p>
        {c.designation && <p className="text-xs text-gray-500">{c.designation}</p>}
      </div>
      {c.isPrimary && <Badge className="bg-red-50 text-[#F41703]">Primary</Badge>}
    </div>
    <div className="mt-3 space-y-1 text-sm text-gray-700">
      {c.phone && <p className="flex items-center gap-2"><Icon name="phone" className="h-3.5 w-3.5 text-gray-400" />{c.phone}</p>}
      {c.whatsapp && <p className="flex items-center gap-2"><span className="w-3.5 text-center text-[10px] font-bold text-emerald-600">WA</span>{c.whatsapp}</p>}
      {c.email && (
        <p className="flex items-center gap-2">
          <Icon name="mail" className="h-3.5 w-3.5 text-gray-400" />
          <a href={`mailto:${c.email}`} className="truncate text-blue-600 hover:underline">{c.email}</a>
        </p>
      )}
      {c.wechatId && <p className="flex items-center gap-2"><Icon name="chat" className="h-3.5 w-3.5 text-gray-400" />WeChat: {c.wechatId}</p>}
      {c.visitingCard?.url && (
        <a href={c.visitingCard.url} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-2 rounded-md border border-gray-200 p-1.5 hover:border-[#F41703]">
          <span className="flex h-10 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded bg-gray-50">
            {c.visitingCard.format === 'pdf' ? <span className="text-[10px] font-bold text-[#F41703]">PDF</span> : <img src={c.visitingCard.url} alt="Visiting card" className="h-full w-full object-cover" />}
          </span>
          <span className="text-xs font-semibold text-gray-700">View visiting card</span>
        </a>
      )}
      {c.authorizationLetter?.url && (
        <a href={c.authorizationLetter.url} target="_blank" rel="noopener noreferrer" className="mt-2 flex items-center gap-2 rounded-md border border-gray-200 p-1.5 hover:border-[#F41703]">
          <span className="flex h-10 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded bg-gray-50">
            {c.authorizationLetter.format === 'pdf' ? <span className="text-[10px] font-bold text-[#F41703]">PDF</span> : <img src={c.authorizationLetter.url} alt="Authorization letter" className="h-full w-full object-cover" />}
          </span>
          <span className="text-xs font-semibold text-gray-700">View authorization letter</span>
        </a>
      )}
      {formatContactTime(c.preferredContactTime) && (() => {
        const now = contactTimeNow(c.preferredContactTime)
        return (
          <p className="flex items-start gap-2 pt-1 text-xs text-gray-600">
            <Icon name="clock" className="mt-0.5 h-3.5 w-3.5 flex-shrink-0 text-gray-400" />
            <span>
              Best time: {formatContactTime(c.preferredContactTime)}
              {now && <span className={now.inWindow ? "block font-semibold text-emerald-600" : "block text-gray-400"}>Now {now.local} there{now.inWindow ? " · good time to call" : ""}</span>}
            </span>
          </p>
        )
      })()}
      {c.notes && <p className="pt-1 text-xs text-gray-500">{c.notes}</p>}
    </div>
  </div>
)

const OverviewTab = ({ supplier: s }) => {
  const b = s.business || {}
  const cap = s.capabilities || {}
  const com = s.commercial || {}
  const website = s.website ? (
    <a href={/^https?:\/\//i.test(s.website) ? s.website : `https://${s.website}`} target="_blank" rel="noopener noreferrer" className="text-blue-600 hover:underline">
      {s.website}
    </a>
  ) : null

  const followDays = daysUntil(s.nextFollowUpDate)
  const followUp = s.nextFollowUpDate ? (
    <span className={followDays < 0 ? 'font-semibold text-red-600' : followDays <= 2 ? 'font-semibold text-amber-600' : ''}>
      {fmtDate(s.nextFollowUpDate)}
      {followDays < 0 ? ` (overdue by ${-followDays} day${followDays === -1 ? '' : 's'})` : followDays === 0 ? ' (today)' : ''}
    </span>
  ) : null

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <Card title="Company">
          <InfoGrid
            items={[
              { label: 'Company name', value: s.companyName },
              { label: 'Chinese name', value: s.companyNameChinese },
              { label: 'Supplier type', value: supplierTypeLabel(s) },
              { label: 'Website', value: website },
              { label: 'Unified Social Credit Code', value: b.unifiedSocialCreditCode },
              { label: 'Registration no.', value: b.registrationNumber },
              { label: 'Facility type', value: facilityTypeLabel(b) },
              { label: 'Export experience', value: withUnit(b.exportExperienceYears, 'years') },
              { label: 'Export markets', value: b.exportMarkets },
              { label: 'Certifications', value: b.certifications, full: true },
              { label: 'Company registered address', value: [s.address, s.city, s.province, s.country].filter(Boolean).join(', '), full: true }
            ]}
          />
        </Card>

        <Card title="Contacts" subtitle={`${s.contacts?.length || 0} contact${s.contacts?.length === 1 ? '' : 's'}`}>
          {s.contacts?.length ? (
            <div className="grid gap-4 sm:grid-cols-2">
              {s.contacts.map((c) => <ContactCard key={c._id || c.name} c={c} />)}
            </div>
          ) : (
            <EmptyState compact icon="users" title="No contacts recorded" message="Add contacts by editing the supplier." />
          )}
        </Card>

        {s.addresses?.length > 0 && (
          <Card title="Addresses">
            <div className="grid gap-4 sm:grid-cols-2">
              {s.addresses.map((a) => (
                <div key={a._id || a.address} className="rounded-lg border border-gray-200 p-4 text-sm">
                  <div className="mb-1 flex items-center gap-2">
                    <span className="font-semibold text-gray-900">{a.label || addressTypeLabel(a)}</span>
                    {a.label && <span className="text-xs text-gray-500">{addressTypeLabel(a)}</span>}
                    {a.isPrimary && <Badge className="bg-red-50 text-[#F41703]">Primary</Badge>}
                  </div>
                  <p className="text-gray-700">{[a.address, a.city, a.province, a.postalCode, a.country].filter(Boolean).join(', ') || '—'}</p>
                </div>
              ))}
            </div>
          </Card>
        )}

        <Card title="Product capabilities">
          <InfoGrid
            items={[
              { label: 'Categories', value: cap.categories },
              { label: 'Main products', value: cap.mainProducts },
              { label: 'Monthly capacity', value: cap.monthlyCapacity },
              { label: 'Shipping package', value: packagingSummary(cap.packaging) },
              { label: 'MOQ notes', value: cap.moqNotes },
              {
                label: 'Customization',
                value: (
                  <span className="flex flex-wrap gap-1.5">
                    <Flag on={cap.oem} label="OEM" />
                    <Flag on={cap.odm} label="ODM" />
                    <Flag on={cap.privateLabel} label="Private label" />
                  </span>
                )
              },
              { label: 'Target markets', value: cap.targetMarkets },
              { label: 'Specifications', value: cap.specifications, full: true },
              { label: 'Customization notes', value: cap.customizationNotes, full: true }
            ]}
          />
        </Card>

        <Card title="Commercial terms">
          <InfoGrid
            items={[
              { label: 'Currency', value: com.currency },
              { label: 'Payment terms', value: com.paymentTerms },
              { label: 'Lead time', value: withUnit(com.leadTimeDays, 'days') },
              { label: 'Quotation validity', value: withUnit(com.quotationValidityDays, 'days') },
              { label: 'Incoterms', value: com.incoterms },
              { label: 'Ports of loading', value: com.portsOfLoading },
              { label: 'Indicative prices', value: com.priceNotes, full: true },
              { label: 'Shipping notes', value: com.shippingNotes, full: true }
            ]}
          />
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Internal controls">
          <InfoGrid
            cols={1}
            items={[
              { label: 'Assigned to', value: s.assignedTo ? userName(s.assignedTo) : 'Unassigned' },
              { label: 'Lead source', value: [LEAD_SOURCES[s.leadSource] || s.leadSource, s.leadSourceDetails].filter(Boolean).join(' — ') },
              { label: 'Next follow-up', value: followUp },
              { label: 'Tags', value: s.tags },
              { label: 'Created', value: `${fmtDateTime(s.createdAt)}${s.createdBy ? ` by ${userName(s.createdBy)}` : ''}` },
              { label: 'Last updated', value: `${fmtDateTime(s.updatedAt)}${s.updatedBy ? ` by ${userName(s.updatedBy)}` : ''}` },
              s.statusChangedAt && { label: 'Status changed', value: `${fmtDateTime(s.statusChangedAt)}${s.statusChangedBy ? ` by ${userName(s.statusChangedBy)}` : ''}` }
            ]}
          />
          {s.internalNotes && (
            <div className="mt-5 rounded-lg border border-amber-200 bg-amber-50 p-3">
              <p className="mb-1 text-xs font-bold uppercase tracking-wide text-amber-700">Internal notes</p>
              <p className="whitespace-pre-wrap text-sm text-amber-900">{s.internalNotes}</p>
            </div>
          )}
        </Card>

        <Card title="Performance" subtitle={s.rating?.count ? `Based on ${s.rating.count} evaluation${s.rating.count === 1 ? '' : 's'}` : 'No evaluations yet'}>
          {s.rating?.count ? (
            <div className="space-y-3">
              {Object.entries(EVALUATION_MEASURES).map(([key, m]) => {
                const v = s.rating?.breakdown?.[key]
                return (
                  <ProgressRow
                    key={key}
                    label={m.label}
                    value={v ?? 0}
                    total={5}
                    color={v == null ? 'bg-gray-200' : v >= 4 ? 'bg-emerald-500' : v >= 3 ? 'bg-amber-500' : 'bg-red-500'}
                    right={v == null ? 'No evidence' : `${Number(v).toFixed(1)} / 5`}
                  />
                )
              })}
              <p className="pt-1 text-xs text-gray-400">The overall score summarises evaluations; see the Evaluation tab for the underlying evidence.</p>
            </div>
          ) : (
            <p className="text-sm text-gray-500">Performance scores appear here once a reviewer records an evaluation.</p>
          )}
        </Card>
      </div>
    </div>
  )
}

export default OverviewTab
