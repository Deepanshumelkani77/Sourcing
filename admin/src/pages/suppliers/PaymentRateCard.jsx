import React, { useCallback, useEffect, useState } from 'react'
import { apiError, getPaymentSettings, updatePaymentSettings } from '../../services/supplierApi'
import { fmtDate, fmtINR } from '../../utils/supplierConstants'
import { Badge, Button, Card, ErrorBanner, Field, Input, Modal, toast } from '../../components/suppliers/ui'

const EXAMPLES = [499, 999, 1749]

// Exchange rate used to charge CNY plan and warehouse invoices in INR through Razorpay.
// Razorpay offers UPI, net banking and wallets only for INR payments.
const PaymentRateCard = ({ canManage }) => {
  const [data, setData] = useState(null)
  const [error, setError] = useState('')
  const [editing, setEditing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [rate, setRate] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      setData((await getPaymentSettings()).data)
    } catch (err) {
      setError(apiError(err, 'Could not load the payment settings'))
    }
  }, [])

  useEffect(() => { load() }, [load])

  const open = () => {
    setRate(data.cnyToInr ? String(data.cnyToInr) : data.envRate ? String(data.envRate) : '')
    setEditing(true)
  }

  const save = async () => {
    setBusy(true)
    try {
      const res = await updatePaymentSettings({ cnyToInr: rate.trim() === '' ? 0 : Number(rate) })
      setData(res.data)
      setEditing(false)
      toast(res.message)
    } catch (err) {
      toast(apiError(err, 'Could not save the rate'), 'error')
    } finally {
      setBusy(false)
    }
  }

  if (error) return <ErrorBanner message={error} onRetry={load} />
  if (!data) return null

  const on = data.rate > 0
  const typed = Number(rate)
  const preview = rate.trim() !== '' && Number.isFinite(typed) && typed > 0 ? typed : 0

  return (
    <Card
      title="Online payment currency"
      subtitle="Prices stay in CNY. Razorpay charges the INR equivalent so suppliers can pay by UPI, net banking, wallets or card."
      actions={
        <div className="flex items-center gap-3">
          <Badge className={on ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-800'}>{on ? 'Charging in INR' : 'Charging in CNY · cards only'}</Badge>
          {canManage && <Button size="sm" variant="secondary" icon="edit" onClick={open}>Edit rate</Button>}
        </div>
      }
    >
      <dl className="grid grid-cols-2 gap-5 text-sm lg:grid-cols-4">
        <div>
          <dt className="text-xs font-medium text-gray-500">Exchange rate</dt>
          <dd className="mt-1 text-lg font-bold text-gray-900">{on ? `1 CNY = ₹${data.rate}` : 'Not set'}</dd>
        </div>
        {EXAMPLES.map((cny) => (
          <div key={cny}>
            <dt className="text-xs font-medium text-gray-500">{fmtINR(cny, 'CNY')} invoice is charged</dt>
            <dd className="mt-1 text-lg font-bold text-gray-900">{on ? fmtINR(Math.round(cny * data.rate * 100) / 100, 'INR') : fmtINR(cny, 'CNY')}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 text-xs text-gray-500">
        {data.updatedAt ? `Last changed ${fmtDate(data.updatedAt)}${data.updatedByName ? ` by ${data.updatedByName}` : ''}` : data.envRate ? 'Using the CNY_TO_INR value from the server settings.' : 'Set a rate to offer UPI and net banking.'}
      </p>

      <Modal
        open={editing}
        size="sm"
        title="Online payment currency"
        subtitle="The rate used when a supplier pays a CNY invoice online"
        onClose={() => !busy && setEditing(false)}
        footer={
          <>
            <Button variant="secondary" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
            <Button loading={busy} onClick={save}>Save rate</Button>
          </>
        }
      >
        <div className="space-y-4">
          <Field label="1 CNY equals (INR)" hint="For example 11.8. Leave empty to charge in CNY, which allows international cards only.">
            <Input type="number" min="0" step="0.0001" inputMode="decimal" placeholder="e.g. 11.8" value={rate} onChange={(e) => setRate(e.target.value)} />
          </Field>
          {preview > 0 && (
            <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-700">
              {EXAMPLES.map((cny) => `${fmtINR(cny, 'CNY')} → ${fmtINR(Math.round(cny * preview * 100) / 100, 'INR')}`).join(' · ')}
            </p>
          )}
          <p className="rounded-lg bg-indigo-50 px-3 py-2 text-xs text-indigo-800">
            New payments use the new rate. Invoices and the supplier portal still show CNY prices, with the INR charge shown before payment. Payments already made are not changed.
          </p>
        </div>
      </Modal>
    </Card>
  )
}

export default PaymentRateCard
