import React, { useState } from 'react'
import { apiError, setSupplierPortalAccess } from '../../services/supplierApi'
import { fmtDate, fmtDateTime, timeAgo, userName } from '../../utils/supplierConstants'
import { Badge, Button, ConfirmModal, Icon, cx, toast } from './ui'

// Website supplier-portal details for a supplier record: who manages the
// account, how complete their self-entered profile is, and an access switch.
const PortalAccountPanel = ({ supplier, completion, perms, onChanged }) => {
  const [dialog, setDialog] = useState(null) // 'disable' | 'enable'
  const [busy, setBusy] = useState(false)

  const account = supplier.portal?.account
  const selfRegistered = supplier.registrationChannel === 'supplier_portal'
  if (!account && !selfRegistered) return null

  const percent = completion?.percent ?? supplier.portal?.profileCompletion ?? 0
  const missingRequired = (completion?.sections || []).filter((s) => s.required && !s.complete)
  const canManage = perms.approve && !supplier.isArchived && account && typeof account === 'object'

  const toggle = async (reason) => {
    setBusy(true)
    try {
      const res = await setSupplierPortalAccess(supplier._id, dialog === 'enable', reason)
      toast(res.message)
      setDialog(null)
      onChanged()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="rounded-xl border border-indigo-100 bg-gradient-to-r from-indigo-50/70 to-white p-5 shadow-sm">
      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        <div className="flex min-w-0 flex-1 items-start gap-3">
          <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600">
            <Icon name="globe" className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="font-semibold text-gray-900">Supplier portal</h3>
              <Badge className="bg-indigo-100 text-indigo-700">{selfRegistered ? 'Self-registered on website' : 'Portal account linked'}</Badge>
              {account && typeof account === 'object' && (
                account.isActive
                  ? <Badge className="bg-emerald-100 text-emerald-700">Access enabled</Badge>
                  : <Badge className="bg-red-100 text-red-700">Access disabled</Badge>
              )}
            </div>
            {account && typeof account === 'object' ? (
              <div className="mt-2 grid gap-x-8 gap-y-1 text-sm text-gray-600 sm:grid-cols-2">
                <p>
                  <span className="font-medium text-gray-900">{`${account.firstName || ''} ${account.lastName || ''}`.trim()}</span>
                  {account.designation ? ` · ${account.designation}` : ''}
                </p>
                <p className="truncate">
                  <a href={`mailto:${account.email}`} className="text-blue-600 hover:underline">{account.email}</a>
                  {account.phone ? ` · ${account.phone}` : ''}
                </p>
                <p className="text-xs text-gray-500">Registered {fmtDate(supplier.portal?.registeredAt || account.createdAt)}</p>
                <p className="text-xs text-gray-500" title={fmtDateTime(account.lastLoginAt)}>
                  Last sign-in {account.lastLoginAt ? timeAgo(account.lastLoginAt) : 'never'}
                  {account.loginCount ? ` · ${account.loginCount} sign-in${account.loginCount === 1 ? '' : 's'}` : ''}
                </p>
              </div>
            ) : (
              <p className="mt-2 text-sm text-gray-500">The portal account for this supplier no longer exists.</p>
            )}
            {account && !account.isActive && account.deactivatedReason && (
              <p className="mt-2 rounded-lg bg-red-50 px-3 py-1.5 text-xs text-red-700">
                Disabled {fmtDate(account.deactivatedAt)}{account.deactivatedBy ? ` by ${userName(account.deactivatedBy)}` : ''}: {account.deactivatedReason}
              </p>
            )}
          </div>
        </div>

        <div className="w-full flex-shrink-0 space-y-3 lg:w-72">
          <div>
            <div className="flex justify-between text-xs font-medium text-gray-500">
              <span>Profile completed by supplier</span>
              <span className="font-semibold text-gray-800">{percent}%</span>
            </div>
            <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-gray-100">
              <div className={cx('h-full rounded-full', percent >= 80 ? 'bg-emerald-500' : percent >= 50 ? 'bg-amber-500' : 'bg-red-500')} style={{ width: `${percent}%` }} />
            </div>
            <p className="mt-1.5 text-xs text-gray-500">
              {supplier.portal?.submittedForReviewAt
                ? `Submitted for review ${fmtDate(supplier.portal.submittedForReviewAt)}`
                : missingRequired.length
                  ? `Not submitted · missing ${missingRequired.map((s) => s.label.toLowerCase()).join(', ')}`
                  : 'Ready to submit, not yet submitted'}
            </p>
          </div>
          {canManage && (
            account.isActive ? (
              <Button variant="secondary" size="sm" icon="close" onClick={() => setDialog('disable')}>Disable portal access</Button>
            ) : (
              <Button variant="success" size="sm" icon="restore" onClick={() => setDialog('enable')}>Enable portal access</Button>
            )
          )}
        </div>
      </div>

      <ConfirmModal
        open={dialog === 'disable'}
        title="Disable portal access"
        tone="danger"
        confirmLabel="Disable access"
        busy={busy}
        message={<p>{account?.email} will be signed out and unable to sign in to the website supplier portal. The supplier record and its history are not changed.</p>}
        reasonLabel="Reason"
        reasonRequired
        onConfirm={toggle}
        onClose={() => setDialog(null)}
      />
      <ConfirmModal
        open={dialog === 'enable'}
        title="Enable portal access"
        tone="success"
        confirmLabel="Enable access"
        busy={busy}
        message={<p>{account?.email} will be able to sign in to the supplier portal again.</p>}
        onConfirm={() => toggle('')}
        onClose={() => setDialog(null)}
      />
    </div>
  )
}

export default PortalAccountPanel
