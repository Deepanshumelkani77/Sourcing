import React, { useEffect, useMemo, useState } from 'react'
import { updateVerificationChecks, apiError } from '../../../services/supplierApi'
import { CHECK_STATUS, SUPPLIER_STATUS, fmtDate, fmtDateTime, userName } from '../../../utils/supplierConstants'
import { Card, Button, Icon, Badge, Input, Select, InfoGrid, ProgressRow, toast, cx } from '../../../components/suppliers/ui'

const DEFAULT_KEYS = ['company_identity', 'details_match', 'business_type', 'certificates', 'inspection', 'references_samples']
const STATUS_OPTIONS = Object.entries(CHECK_STATUS).map(([value, m]) => ({ value, label: m.label }))

const toDraft = (checks = []) => checks.map((c) => ({ key: c.key, label: c.label, status: c.status || 'pending', notes: c.notes || '' }))

const VerificationTab = ({ supplier, counts, perms, readOnly, onChanged }) => {
  const v = supplier.verification || {}
  const original = useMemo(() => v.checks || [], [v.checks])
  const [draft, setDraft] = useState(() => toDraft(original))
  const [newLabel, setNewLabel] = useState('')
  const [saving, setSaving] = useState(false)

  useEffect(() => { setDraft(toDraft(original)) }, [original])

  const canEdit = perms.approve && !readOnly
  const dirty = JSON.stringify(draft) !== JSON.stringify(toDraft(original))
  const byKey = Object.fromEntries(original.map((c) => [c.key, c]))

  const update = (key, field, value) => setDraft((d) => d.map((c) => (c.key === key ? { ...c, [field]: value } : c)))
  const remove = (key) => setDraft((d) => d.filter((c) => c.key !== key))
  const addCheck = () => {
    const label = newLabel.trim()
    if (!label) return
    setDraft((d) => [...d, { key: `custom_${Date.now()}`, label, status: 'pending', notes: '' }])
    setNewLabel('')
  }

  const save = async () => {
    setSaving(true)
    try {
      const res = await updateVerificationChecks(supplier._id, draft)
      toast(res.message || 'Verification checks saved', res.message?.includes('Under Review') ? 'info' : 'success')
      onChanged?.()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  // Readiness is based on what is saved, since that is what the server checks
  const saved = toDraft(original)
  const resolved = saved.filter((c) => c.status !== 'pending').length
  const passed = saved.filter((c) => c.status === 'passed').length
  const failed = saved.filter((c) => c.status === 'failed')
  const pending = saved.filter((c) => c.status === 'pending')
  const ready = saved.length > 0 && passed > 0 && !failed.length && !pending.length

  return (
    <div className="grid gap-6 xl:grid-cols-3">
      <div className="space-y-6 xl:col-span-2">
        <div className="flex items-start gap-3 rounded-xl border border-blue-100 bg-blue-50/60 px-4 py-3 text-sm text-blue-800">
          <Icon name="info" className="mt-0.5 h-4 w-4 flex-shrink-0" />
          <p>
            Verification is separate from performance rating. A supplier is verified only when an authorized reviewer has recorded
            what was checked. Each check stores who checked it and when.
          </p>
        </div>

        <Card
          title="Verification checklist"
          subtitle="Adapt to the product category and risk. Mark items that do not apply as N/A."
          actions={canEdit && dirty && (
            <>
              <Button size="sm" variant="secondary" onClick={() => setDraft(toDraft(original))} disabled={saving}>Discard</Button>
              <Button size="sm" icon="check" loading={saving} onClick={save}>Save checks</Button>
            </>
          )}
          noBody
        >
          {!canEdit && (
            <p className="border-b border-gray-100 bg-gray-50 px-6 py-2 text-xs text-gray-500">
              {readOnly ? 'This supplier is archived, so the checklist is read-only.' : 'Only authorized reviewers (Approve permission) can record verification checks.'}
            </p>
          )}
          <ul className="divide-y divide-gray-100">
            {draft.map((c, i) => {
              const savedCheck = byKey[c.key]
              const isCustom = !DEFAULT_KEYS.includes(c.key)
              return (
                <li key={c.key} className="px-6 py-4">
                  <div className="flex flex-col gap-3 lg:flex-row lg:items-start">
                    <div className="flex min-w-0 flex-1 gap-3">
                      <span className={cx(
                        'mt-0.5 flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold',
                        c.status === 'passed' ? 'bg-emerald-100 text-emerald-700' : c.status === 'failed' ? 'bg-red-100 text-red-700' : c.status === 'not_applicable' ? 'bg-slate-100 text-slate-500' : 'bg-gray-100 text-gray-500'
                      )}>
                        {c.status === 'passed' ? <Icon name="check" className="h-3.5 w-3.5" /> : c.status === 'failed' ? <Icon name="close" className="h-3.5 w-3.5" /> : i + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-gray-900">
                          {c.label}
                          {isCustom && <Badge className="ml-2 bg-purple-50 text-purple-700">Custom</Badge>}
                        </p>
                        {savedCheck?.checkedAt && (
                          <p className="mt-0.5 text-xs text-gray-500">
                            Recorded by {userName(savedCheck.checkedBy)} on {fmtDateTime(savedCheck.checkedAt)}
                          </p>
                        )}
                        {!canEdit && c.notes && <p className="mt-1 text-sm text-gray-600">{c.notes}</p>}
                      </div>
                    </div>
                    {canEdit ? (
                      <div className="flex flex-col gap-2 sm:flex-row lg:w-[420px]">
                        <Select className="sm:w-36" value={c.status} onChange={(e) => update(c.key, 'status', e.target.value)} options={STATUS_OPTIONS} />
                        <Input className="flex-1" value={c.notes} onChange={(e) => update(c.key, 'notes', e.target.value)} placeholder="Evidence / notes" />
                        {isCustom && (
                          <button onClick={() => remove(c.key)} className="self-center rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" title="Remove custom check">
                            <Icon name="trash" />
                          </button>
                        )}
                      </div>
                    ) : (
                      <Badge className={CHECK_STATUS[c.status]?.badge}>{CHECK_STATUS[c.status]?.label}</Badge>
                    )}
                  </div>
                </li>
              )
            })}
          </ul>
          {canEdit && (
            <div className="flex flex-col gap-2 border-t border-gray-100 px-6 py-4 sm:flex-row">
              <Input
                value={newLabel}
                onChange={(e) => setNewLabel(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), addCheck())}
                placeholder="Add a custom check, e.g. Bank account name matches company"
              />
              <Button variant="secondary" icon="plus" onClick={addCheck} disabled={!newLabel.trim()}>Add check</Button>
            </div>
          )}
        </Card>
      </div>

      <div className="space-y-6">
        <Card title="Readiness">
          <ProgressRow label="Checks resolved" value={resolved} total={saved.length} color={ready ? 'bg-emerald-500' : 'bg-amber-500'} right={`${resolved}/${saved.length}`} />
          <div className="mt-4">
            {supplier.status === 'verified' ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <p className="flex items-center gap-1.5 font-semibold"><Icon name="shield" />Verified</p>
                <p className="mt-1 text-xs">Changing a check to Pending or Failed moves the supplier back to Under Review.</p>
              </div>
            ) : ready ? (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <p className="flex items-center gap-1.5 font-semibold"><Icon name="check" />Ready to verify</p>
                <p className="mt-1 text-xs">All checks are passed or N/A. A reviewer can now use “Change status → Verify supplier”.</p>
              </div>
            ) : (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-800">
                <p className="font-semibold">Not ready to verify</p>
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-xs">
                  {failed.length > 0 && <li>{failed.length} check{failed.length > 1 ? 's' : ''} failed</li>}
                  {pending.length > 0 && <li>{pending.length} check{pending.length > 1 ? 's' : ''} still pending</li>}
                  {passed === 0 && <li>At least one check must be passed</li>}
                </ul>
              </div>
            )}
            {dirty && <p className="mt-2 text-xs text-amber-600">You have unsaved changes.</p>}
          </div>
          <p className="mt-4 flex items-start gap-1.5 text-xs text-gray-500">
            <Icon name="doc" className="mt-0.5 h-3.5 w-3.5 flex-shrink-0" />
            Supporting documents ({counts?.documents || 0} uploaded) should be reviewed and approved in the Documents tab before verifying.
          </p>
        </Card>

        <Card title="Review record">
          <InfoGrid
            cols={1}
            items={[
              { label: 'Current status', value: SUPPLIER_STATUS[supplier.status]?.label },
              { label: 'Last reviewed', value: v.lastReviewedAt ? `${fmtDateTime(v.lastReviewedAt)} by ${userName(v.lastReviewedBy)}` : null },
              { label: 'Verified', value: v.verifiedAt ? `${fmtDate(v.verifiedAt)} by ${userName(v.verifiedBy)}` : null },
              v.rejectedAt && { label: 'Rejected', value: `${fmtDate(v.rejectedAt)} by ${userName(v.rejectedBy)}` },
              v.rejectionReason && { label: 'Rejection reason', value: v.rejectionReason }
            ]}
          />
        </Card>
      </div>
    </div>
  )
}

export default VerificationTab
