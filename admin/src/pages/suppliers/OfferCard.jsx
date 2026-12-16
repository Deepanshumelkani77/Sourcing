import React, { useCallback, useEffect, useState } from 'react'
import { apiError, getSubscriptionOffer, updateSubscriptionOffer } from '../../services/supplierApi'
import { fmtDate, fmtINR, toInputDate } from '../../utils/supplierConstants'
import { Badge, Button, Card, Checkbox, ErrorBanner, Field, Input, Modal, toast } from '../../components/suppliers/ui'

// First-purchase offer: on/off, last day and results
const OfferCard = ({ canManage }) => {
  const [offer, setOffer] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [v, setV] = useState({ enabled: true, endsOn: '' })

  const load = useCallback(async () => {
    setError('')
    try {
      setOffer((await getSubscriptionOffer()).data)
    } catch (err) {
      setError(apiError(err, 'Could not load the offer'))
    }
  }, [])

  useEffect(() => { load() }, [load])

  const open = () => {
    const ended = offer.endsAt && new Date(offer.endsAt) <= new Date()
    setV({ enabled: offer.active, endsOn: offer.endsAt && !ended ? toInputDate(offer.endsAt) : '' })
    setEditing(true)
  }

  const save = async () => {
    setBusy(true)
    try {
      const res = await updateSubscriptionOffer(v)
      setOffer(res.data)
      setEditing(false)
      toast(res.message)
    } catch (err) {
      toast(apiError(err, 'Could not save the offer'), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorBanner message={error} onRetry={load} />
  if (!offer) return null

  const ended = offer.enabled && !offer.active
  return (
    <Card
      title="First-purchase offer"
      subtitle="A supplier's first paid plan continues for one extra month at no charge"
      actions={
        <div className="flex items-center gap-3">
          <Badge className={offer.active ? 'bg-emerald-100 text-emerald-700' : 'bg-gray-100 text-gray-600'}>{offer.active ? 'On' : ended ? 'Ended' : 'Off'}</Badge>
          {canManage && <Button size="sm" variant="secondary" icon="edit" onClick={open}>Edit offer</Button>}
        </div>
      }
    >
      <dl className="grid grid-cols-2 gap-5 text-sm lg:grid-cols-4">
        <div>
          <dt className="text-xs font-medium text-gray-500">Last day</dt>
          <dd className="mt-1 text-lg font-bold text-gray-900">{offer.endsAt ? fmtDate(offer.endsAt) : 'No end date'}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gray-500">Suppliers who used it</dt>
          <dd className="mt-1 text-lg font-bold text-gray-900">{offer.stats.used}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gray-500">Collected from those purchases</dt>
          <dd className="mt-1 text-lg font-bold text-gray-900">{fmtINR(offer.stats.revenue, offer.stats.currency)}</dd>
        </div>
        <div>
          <dt className="text-xs font-medium text-gray-500">Unpaid invoices with the offer</dt>
          <dd className="mt-1 text-lg font-bold text-gray-900">{offer.stats.pending}</dd>
        </div>
      </dl>
      {offer.updatedAt && <p className="mt-4 text-xs text-gray-500">Last changed {fmtDate(offer.updatedAt)}{offer.updatedByName ? ` by ${offer.updatedByName}` : ''}</p>}

      <Modal
        open={editing}
        size="sm"
        title="First-purchase offer"
        subtitle="Pay for one month, get the next month of the same plan free"
        onClose={() => !busy && setEditing(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            <Button loading={busy} onClick={save}>Save offer</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Checkbox
            label="Offer is on"
            hint="Shown on the supplier page and in the supplier portal, and applied when a first payment is confirmed."
            checked={v.enabled}
            onChange={(checked) => setV({ ...v, enabled: checked })}
          />
          <Field label="Last day" hint="The offer ends at midnight India time. Leave empty for no end date.">
            <Input type="date" min={toInputDate(new Date())} value={v.endsOn} disabled={!v.enabled} onChange={(e) => setV({ ...v, endsOn: e.target.value })} />
          </Field>
          <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
            Invoices already raised with the offer keep their free month after it is switched off or ends.
          </p>
        </div>
      </Modal>
    </Card>
  )
}

export default OfferCard
