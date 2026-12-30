import React, { useEffect, useState } from 'react'
import {
  apiError,
  cancelWarehouseShipment,
  checkoutSupplierInvoice,
  createWarehouseShipment,
  getSupplierPaymentStatus,
  getSupplierWarehouse,
  listSupplierProducts,
  subscribeSupplierWarehouse,
  updateWarehouseTracking,
  verifySupplierPayment
} from '../../../services/supplierPortalApi'
import { formatMoney, chargeText } from '../../../utils/supplierPlans'
import { openRazorpayCheckout } from '../../../utils/razorpay'
import { Badge, Button, Card, EmptyState, ErrorBanner, Field, ICONS, Icon, Input, Modal, Select, Spinner, Textarea, cx, toast } from './ui'
import { tx } from '../../../utils/portalText'

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '—')

const STATUS = {
  submitted: { label: 'Recorded', badge: 'bg-gray-100 text-gray-700 ring-gray-200', hint: 'Add the courier and tracking number once you send it.' },
  in_transit: { label: 'On the way', badge: 'bg-blue-50 text-blue-700 ring-blue-200', hint: 'We will confirm when it arrives at the warehouse.' },
  received: { label: 'Received', badge: 'bg-indigo-50 text-indigo-700 ring-indigo-200', hint: 'Arrived at the warehouse. Our team is checking it.' },
  stored: { label: 'Stored', badge: 'bg-emerald-50 text-emerald-700 ring-emerald-200', hint: 'Checked and stored. Ready to show or send to buyers.' },
  issue: { label: 'Needs attention', badge: 'bg-amber-50 text-amber-700 ring-amber-200', hint: 'There was a problem on arrival. See the message from our team.' },
  returned: { label: 'Returned', badge: 'bg-gray-100 text-gray-600 ring-gray-200', hint: 'Sent back to you.' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-500 ring-gray-200', hint: '' }
}
const STEPS = ['submitted', 'in_transit', 'received', 'stored']

// Select value for a product typed by hand (not from the catalogue)
const TYPED = '__typed'
const blankItem = () => ({ supplierProduct: '', productName: '', quantity: '' })
const blankShipment = () => ({ items: [blankItem()], cartons: '', grossWeightKg: '', courier: '', trackingNumber: '', dispatchDate: '', expectedArrival: '', notes: '' })

/* ---------- pay a warehouse invoice (same Razorpay flow as plans) ---------- */
const usePayment = (reload) => {
  const [paying, setPaying] = useState(false)
  const pay = async (invoice) => {
    setPaying(true)
    try {
      const res = await checkoutSupplierInvoice(invoice._id)
      if (res.data?.alreadyPaid) {
        toast('This invoice is already paid')
        return reload()
      }
      const result = await openRazorpayCheckout(res.data)
      if (result.status === 'success') {
        let state = 'pending'
        let message = ''
        try {
          const v = (await verifySupplierPayment(invoice._id, result.response)).data
          state = v.state
          message = v.message
        } catch (err) {
          message = apiError(err)
        }
        // A bank can take a moment to confirm: check a few times
        for (let i = 0; i < 5 && state === 'pending'; i += 1) {
          await new Promise((r) => setTimeout(r, 2000))
          const s = await getSupplierPaymentStatus(invoice._id).then((r) => r.data).catch(() => null)
          if (s) { state = s.state; message = s.message || message }
        }
        if (state === 'paid' || state === 'already_paid') toast(message || tx('Payment successful. Your warehouse service is now active.'))
        else if (state === 'pending') toast(tx('Your bank is still confirming the payment. The service starts automatically once it is confirmed.'))
        else toast(message || tx('The payment did not go through. No money was taken.'), 'error')
      } else {
        const s = await getSupplierPaymentStatus(invoice._id).then((r) => r.data).catch(() => null)
        if (s?.state === 'paid') toast(s.message || tx('Payment successful. Your warehouse service is now active.'))
        else toast(result.lastError ? `${tx('Payment not completed:')} ${result.lastError}` : tx('Payment cancelled. You can pay any time from this page.'), result.lastError ? 'error' : 'success')
      }
      await reload()
    } catch (err) {
      toast(apiError(err, err?.message || 'Online payment is not available right now'), 'error')
    } finally {
      setPaying(false)
    }
  }
  return { paying, pay }
}

/* ---------- offer: not subscribed yet ---------- */
const Offer = ({ info, onSubscribe, busy }) => {
  const [months, setMonths] = useState(3)
  const total = info.monthlyPrice * months
  const included = [
    ...(info.inclusions || []),
    info.maxStoredSamples > 0 ? tx('Store up to {{n}} samples at a time', { n: info.maxStoredSamples }) : tx('Sample storage at our warehouse in India'),
    info.shipmentsPerMonth > 0 ? tx('Up to {{n}} inbound shipments a month', { n: info.shipmentsPerMonth }) : tx('Send samples whenever you need'),
    tx('Track every shipment and its status here')
  ]
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="grid lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="p-6 sm:p-8">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-3 py-1 text-xs font-semibold text-[#F41703] ring-1 ring-red-100">
            <Icon d={ICONS.warehouse} className="h-3.5 w-3.5" /> {tx('Add-on · any plan')}
          </span>
          <h2 className="mt-4 text-2xl font-bold text-gray-900">{tx('Keep your samples in India, close to your buyers')}</h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-gray-600">
            {tx('Send your product samples to our warehouse in India. We receive and check them, store them safely, show them to visiting buyers and send them to Indian buyers who ask for a sample, so buyers decide faster.')}
          </p>
          <ol className="mt-6 grid gap-3 sm:grid-cols-3">
            {[
              { icon: 'card', title: 'Subscribe', text: 'Choose how many months and pay online.' },
              { icon: 'truck', title: 'Ship your samples', text: 'Record the shipment here and send it to the warehouse address.' },
              { icon: 'warehouse', title: 'We store & show them', text: 'We confirm arrival and keep you updated.' }
            ].map((s, i) => (
              <li key={s.title} className="rounded-xl border border-gray-100 bg-gray-50/70 p-4">
                <div className="flex items-center gap-2">
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white text-xs font-bold text-[#F41703] shadow-sm ring-1 ring-gray-200">{i + 1}</span>
                  <Icon d={ICONS[s.icon]} className="h-4 w-4 text-gray-500" />
                </div>
                <p className="mt-2 text-sm font-semibold text-gray-900">{tx(s.title)}</p>
                <p className="mt-0.5 text-xs text-gray-500">{tx(s.text)}</p>
              </li>
            ))}
          </ol>
          <p className="mt-6 text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('What\'s included')}</p>
          <ul className="mt-2 grid gap-2 sm:grid-cols-2">
            {included.map((x) => (
              <li key={x} className="flex items-start gap-2 text-sm text-gray-700">
                <Icon d={ICONS.check} className="mt-0.5 h-4 w-4 flex-shrink-0 text-emerald-500" strokeWidth={2.5} /> {x}
              </li>
            ))}
          </ul>
        </div>
        <div className="border-t border-gray-100 bg-gray-50/80 p-6 sm:p-8 lg:border-l lg:border-t-0">
          <p className="text-sm font-semibold text-gray-900">{tx('Warehouse service')}</p>
          <p className="mt-2"><span className="text-3xl font-bold text-gray-900">{formatMoney(info.monthlyPrice, info.currency)}</span> <span className="text-sm text-gray-500">/ {tx('month')}</span></p>
          <p className="mt-5 text-xs font-semibold uppercase tracking-wider text-gray-500">{tx('Billing period')}</p>
          <div className="mt-2 grid grid-cols-2 gap-2">
            {info.monthChoices.map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setMonths(m)}
                aria-pressed={months === m}
                className={cx('rounded-xl border px-3 py-2.5 text-left transition', months === m ? 'border-[#F41703] bg-white ring-2 ring-[#F41703]/20' : 'border-gray-200 bg-white hover:border-gray-300')}
              >
                <span className="block text-sm font-semibold text-gray-900">{m === 1 ? tx('1 month') : tx('{{n}} months', { n: m })}</span>
                <span className="block text-xs text-gray-500">{formatMoney(info.monthlyPrice * m, info.currency)}</span>
              </button>
            ))}
          </div>
          <div className="mt-5 flex items-center justify-between border-t border-gray-200 pt-4 text-sm">
            <span className="text-gray-600">{tx('Total')}</span>
            <span className="text-lg font-bold text-gray-900">{formatMoney(total, info.currency)}</span>
          </div>
          {chargeText(total, info.currency, info.paymentCharge) && (
            <p className="mt-1 text-right text-xs text-gray-500">
              {tx('Charged {{inr}} in Indian rupees · UPI, net banking, cards and wallets', { inr: chargeText(total, info.currency, info.paymentCharge) })}
            </p>
          )}
          <Button className="mt-4 w-full" icon="warehouse" loading={busy} onClick={() => onSubscribe(months)}>{tx('Subscribe & pay')}</Button>
          <p className="mt-3 text-center text-xs text-gray-400">{tx('Works with any plan. The warehouse address is shared once your payment is confirmed.')}</p>
        </div>
      </div>
    </div>
  )
}

/* ---------- new shipment form ---------- */
const ShipmentForm = ({ open, onClose, onSaved, products }) => {
  const [f, setF] = useState(blankShipment())
  const [saving, setSaving] = useState(false)
  useEffect(() => { if (open) setF(blankShipment()) }, [open])
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const setItem = (i, patch) => setF((s) => ({ ...s, items: s.items.map((it, j) => (j === i ? { ...it, ...patch } : it)) }))
  const total = f.items.reduce((n, i) => n + (Number(i.quantity) || 0), 0)

  const save = async () => {
    const items = f.items.filter((i) => i.supplierProduct || i.productName.trim() || i.quantity)
    if (!items.length) return toast('Add at least one product', 'error')
    const bad = items.find((i) => !(i.supplierProduct || i.productName.trim()) || !(Number(i.quantity) >= 1))
    if (bad) return toast('Each product needs a name and a quantity of at least 1', 'error')
    if (f.dispatchDate && f.expectedArrival && f.expectedArrival < f.dispatchDate) return toast('The expected arrival can\'t be before the dispatch date', 'error')
    setSaving(true)
    try {
      const res = await createWarehouseShipment({
        ...f,
        items: items.map((i) => ({ supplierProduct: i.supplierProduct && i.supplierProduct !== TYPED ? i.supplierProduct : undefined, productName: i.productName.trim(), quantity: Number(i.quantity) }))
      })
      toast(res.message || 'Shipment recorded')
      onSaved()
    } catch (err) {
      toast(apiError(err, 'Could not record the shipment'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      size="lg"
      title={tx('Send samples to the warehouse')}
      subtitle={tx('Tell us what you are sending so our team can check it on arrival.')}
      footer={(
        <div className="flex w-full items-center justify-between gap-3">
          <p className="text-xs text-gray-500">{tx('{{n}} samples in total', { n: total })}</p>
          <div className="flex gap-2">
            <Button variant="ghost" onClick={onClose} disabled={saving}>{tx('Cancel')}</Button>
            <Button icon="check" loading={saving} onClick={save}>{tx('Record shipment')}</Button>
          </div>
        </div>
      )}
    >
      <div className="space-y-6">
        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">{tx('Products')}</p>
          <div className="space-y-2">
            {f.items.map((it, i) => (
              <div key={i} className="grid grid-cols-[minmax(0,1fr)_96px_36px] items-end gap-2 rounded-xl border border-gray-200 bg-gray-50/60 p-3">
                <Field label={i === 0 ? tx('Product') : undefined}>
                  {products.length > 0 && it.supplierProduct !== TYPED ? (
                    <Select
                      value={it.supplierProduct}
                      onChange={(e) => setItem(i, { supplierProduct: e.target.value, productName: e.target.value === TYPED ? '' : products.find((p) => p._id === e.target.value)?.productName || '' })}
                      placeholder={tx('Choose from your catalogue')}
                      aria-label={tx('Product {{n}}', { n: i + 1 })}
                    >
                      {products.map((p) => <option key={p._id} value={p._id}>{p.productName}</option>)}
                      <option value={TYPED}>{tx('Other product (type the name)…')}</option>
                    </Select>
                  ) : (
                    <Input value={it.productName} onChange={(e) => setItem(i, { productName: e.target.value, supplierProduct: products.length ? TYPED : '' })} placeholder={tx('Product name')} maxLength={200} aria-label={tx('Product {{n}}', { n: i + 1 })} />
                  )}
                </Field>
                <Field label={i === 0 ? tx('Quantity') : undefined}>
                  <Input type="number" inputMode="numeric" min={1} value={it.quantity} onChange={(e) => setItem(i, { quantity: e.target.value })} placeholder="0" aria-label={tx('Quantity for product {{n}}', { n: i + 1 })} />
                </Field>
                <button type="button" onClick={() => setF((s) => ({ ...s, items: s.items.length > 1 ? s.items.filter((_, j) => j !== i) : [blankItem()] }))}
                  className="mb-1 flex h-9 w-9 items-center justify-center rounded-lg text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={tx('Remove product {{n}}', { n: i + 1 })}>
                  <Icon d={ICONS.trash} className="h-4 w-4" />
                </button>
              </div>
            ))}
          </div>
          {f.items.length < 50 && (
            <button type="button" onClick={() => setF((s) => ({ ...s, items: [...s.items, blankItem()] }))} className="mt-2 inline-flex items-center gap-1.5 text-sm font-semibold text-[#F41703] hover:underline">
              <Icon d={ICONS.plus} className="h-4 w-4" /> {tx('Add another product')}
            </button>
          )}
        </div>

        <div>
          <p className="mb-2 text-sm font-semibold text-gray-900">{tx('Package')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('Number of cartons')}><Input type="number" inputMode="numeric" min={1} value={f.cartons} onChange={(e) => set('cartons', e.target.value)} /></Field>
            <Field label={tx('Total weight (kg)')}><Input type="number" inputMode="decimal" min={0} step="0.1" value={f.grossWeightKg} onChange={(e) => set('grossWeightKg', e.target.value)} /></Field>
          </div>
        </div>

        <div>
          <p className="mb-1 text-sm font-semibold text-gray-900">{tx('Shipping')}</p>
          <p className="mb-2 text-xs text-gray-500">{tx('Not sent yet? Leave these empty and add them later.')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={tx('Courier')}><Input value={f.courier} onChange={(e) => set('courier', e.target.value)} placeholder={tx('e.g. DHL, FedEx, SF Express')} maxLength={100} /></Field>
            <Field label={tx('Tracking number')}><Input value={f.trackingNumber} onChange={(e) => set('trackingNumber', e.target.value)} maxLength={100} /></Field>
            <Field label={tx('Dispatch date')}><Input type="date" value={f.dispatchDate} onChange={(e) => set('dispatchDate', e.target.value)} /></Field>
            <Field label={tx('Expected arrival')}><Input type="date" value={f.expectedArrival} min={f.dispatchDate || undefined} onChange={(e) => set('expectedArrival', e.target.value)} /></Field>
          </div>
        </div>

        <Field label={tx('Notes for our team')}>
          <Textarea rows={3} value={f.notes} onChange={(e) => set('notes', e.target.value)} maxLength={1000} placeholder={tx('Anything we should know: handling, which buyers to show them to, return instructions…')} />
        </Field>
      </div>
    </Modal>
  )
}

/* ---------- add tracking to a recorded shipment ---------- */
const TrackingForm = ({ shipment, onClose, onSaved }) => {
  const [f, setF] = useState({ courier: '', trackingNumber: '', dispatchDate: '', expectedArrival: '' })
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (shipment) setF({ courier: shipment.courier || '', trackingNumber: shipment.trackingNumber || '', dispatchDate: shipment.dispatchDate ? shipment.dispatchDate.slice(0, 10) : '', expectedArrival: shipment.expectedArrival ? shipment.expectedArrival.slice(0, 10) : '' })
  }, [shipment])
  const save = async () => {
    setSaving(true)
    try {
      await updateWarehouseTracking(shipment._id, f)
      toast('Shipping details updated')
      onSaved()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }
  return (
    <Modal open={!!shipment} onClose={onClose} title={tx('Shipping details')} subtitle={shipment?.shipmentNumber}
      footer={<div className="flex justify-end gap-2"><Button variant="ghost" onClick={onClose} disabled={saving}>{tx('Cancel')}</Button><Button icon="check" loading={saving} onClick={save}>{tx('Save')}</Button></div>}>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label={tx('Courier')}><Input value={f.courier} onChange={(e) => setF({ ...f, courier: e.target.value })} maxLength={100} /></Field>
        <Field label={tx('Tracking number')}><Input value={f.trackingNumber} onChange={(e) => setF({ ...f, trackingNumber: e.target.value })} maxLength={100} /></Field>
        <Field label={tx('Dispatch date')}><Input type="date" value={f.dispatchDate} onChange={(e) => setF({ ...f, dispatchDate: e.target.value })} /></Field>
        <Field label={tx('Expected arrival')}><Input type="date" value={f.expectedArrival} onChange={(e) => setF({ ...f, expectedArrival: e.target.value })} /></Field>
      </div>
    </Modal>
  )
}

/* ---------- one shipment ---------- */
const ShipmentCard = ({ s, onTracking, onCancel }) => {
  const st = STATUS[s.status] || STATUS.submitted
  const qty = s.items.reduce((n, i) => n + i.quantity, 0)
  const step = STEPS.indexOf(s.status)
  return (
    <li className="p-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <p className="font-mono text-sm font-semibold text-gray-900">{s.shipmentNumber}</p>
            <Badge className={st.badge}>{tx(st.label)}</Badge>
          </div>
          <p className="mt-1 text-xs text-gray-500">
            {[tx('{{n}} samples', { n: qty }), s.cartons && tx('{{n}} cartons', { n: s.cartons }), s.grossWeightKg && `${s.grossWeightKg} kg`, tx('Recorded {{date}}', { date: fmtDate(s.createdAt) })].filter(Boolean).join(' · ')}
          </p>
        </div>
        <div className="flex flex-shrink-0 gap-2">
          {['submitted', 'in_transit'].includes(s.status) && <Button size="sm" variant="secondary" icon="truck" onClick={onTracking}>{s.trackingNumber ? tx('Edit tracking') : tx('Add tracking')}</Button>}
          {s.status === 'submitted' && <Button size="sm" variant="ghost" onClick={onCancel}>{tx('Cancel')}</Button>}
        </div>
      </div>

      {step >= 0 && (
        <ol className="mt-4 grid grid-cols-4 gap-1">
          {STEPS.map((k, i) => (
            <li key={k}>
              <div className={cx('h-1.5 rounded-full', i <= step ? 'bg-emerald-500' : 'bg-gray-200')} />
              <p className={cx('mt-1.5 text-[11px] font-medium', i <= step ? 'text-gray-800' : 'text-gray-400')}>{tx(STATUS[k].label)}</p>
            </li>
          ))}
        </ol>
      )}

      <ul className="mt-4 flex flex-wrap gap-1.5">
        {s.items.map((i) => (
          <li key={i._id} className="rounded-lg bg-gray-50 px-2.5 py-1 text-xs text-gray-700 ring-1 ring-gray-200">
            {i.productName} <span className="font-semibold">× {i.quantity}</span>
            {i.receivedQuantity !== null && i.receivedQuantity !== i.quantity && <span className="ml-1 font-semibold text-amber-600">({tx('{{n}} received', { n: i.receivedQuantity })})</span>}
          </li>
        ))}
      </ul>

      {(s.courier || s.trackingNumber) && (
        <p className="mt-3 text-xs text-gray-500"><Icon d={ICONS.truck} className="mr-1 inline h-3.5 w-3.5" />{[s.courier, s.trackingNumber].filter(Boolean).join(' · ')}{s.expectedArrival ? ` · ${tx('expected {{date}}', { date: fmtDate(s.expectedArrival) })}` : ''}</p>
      )}
      {s.supplierMessage && (
        <div className={cx('mt-3 rounded-lg px-3 py-2 text-sm', s.status === 'issue' ? 'bg-amber-50 text-amber-800' : 'bg-blue-50 text-blue-800')}>
          <span className="font-semibold">{tx('From our team:')}</span> {s.supplierMessage}
        </div>
      )}
      {!s.supplierMessage && st.hint && <p className="mt-3 text-xs text-gray-400">{tx(st.hint)}</p>}
    </li>
  )
}

/* ---------- the page ---------- */
const WarehouseSection = ({ onProfileChange, profile }) => {
  const [info, setInfo] = useState(null)
  const [error, setError] = useState('')
  const [products, setProducts] = useState([])
  const [busy, setBusy] = useState(false)
  const [adding, setAdding] = useState(false)
  const [tracking, setTracking] = useState(null)
  const [filter, setFilter] = useState('all')

  const load = async () => {
    try {
      const res = await getSupplierWarehouse()
      setInfo(res.data)
      setError('')
      // Keep the menu and header in step with the add-on state
      if (profile?.warehouse && (profile.warehouse.active !== res.data.active)) {
        onProfileChange({ warehouse: { ...profile.warehouse, active: res.data.active, status: res.data.status, currentPeriodEnd: res.data.currentPeriodEnd } })
      }
    } catch (err) {
      setError(apiError(err, 'Could not load the warehouse service'))
    }
  }
  useEffect(() => {
    load()
    listSupplierProducts().then((r) => setProducts(r.data || [])).catch(() => {})
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  const { paying, pay } = usePayment(load)

  const subscribe = async (months) => {
    setBusy(true)
    try {
      const res = await subscribeSupplierWarehouse(months)
      setInfo((i) => ({ ...i, ...res.data.warehouse }))
      await pay(res.data.invoice)
    } catch (err) {
      toast(apiError(err, 'Could not start the warehouse service'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const cancel = async (s) => {
    if (!window.confirm(tx('Cancel shipment {{n}}?', { n: s.shipmentNumber }))) return
    try {
      await cancelWarehouseShipment(s._id)
      toast('Shipment cancelled')
      load()
    } catch (err) {
      toast(apiError(err), 'error')
    }
  }

  if (error && !info) return <ErrorBanner message={error} onRetry={load} />
  if (!info) return <div className="flex h-64 items-center justify-center"><Spinner /></div>

  if (!info.available && !info.active) {
    return <EmptyState icon="box" title={tx('Warehouse service coming soon')} message={tx('Soon you will be able to keep your samples at our warehouse in India. We will let you know when it opens.')} />
  }

  const pendingBanner = info.pendingInvoice && (
    <div className="flex flex-col gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <p className="text-sm font-semibold text-amber-900">{tx('Invoice {{n}} is waiting for payment', { n: info.pendingInvoice.invoiceNumber })}</p>
        <p className="text-xs text-amber-800">{tx('{{amount}} for {{months}} of warehouse service', { amount: formatMoney(info.pendingInvoice.amount, info.pendingInvoice.currency), months: info.pendingInvoice.months === 1 ? tx('1 month') : tx('{{n}} months', { n: info.pendingInvoice.months }) })}</p>
      </div>
      <Button icon="card" loading={paying} onClick={() => pay(info.pendingInvoice)}>{tx('Pay now')}</Button>
    </div>
  )

  if (!info.active) {
    return (
      <div className="space-y-5">
        {pendingBanner}
        {info.status === 'expired' && (
          <div className="rounded-2xl border border-gray-200 bg-white px-5 py-4 text-sm text-gray-700">{tx('Your warehouse service ended on {{date}}. Renew it to keep sending samples.', { date: fmtDate(info.currentPeriodEnd) })}</div>
        )}
        <Offer info={info} onSubscribe={subscribe} busy={busy || paying} />
      </div>
    )
  }

  const shipments = info.shipments || []
  const shown = filter === 'all' ? shipments : filter === 'open' ? shipments.filter((s) => ['submitted', 'in_transit', 'received', 'issue'].includes(s.status)) : shipments.filter((s) => s.status === 'stored')
  const a = info.address || {}
  const addressText = [a.name, a.line1, [a.city, a.state, a.postalCode].filter(Boolean).join(', '), a.country].filter(Boolean).join('\n')
  const copy = () => navigator.clipboard?.writeText([addressText, a.contactPerson && `${tx('Contact')}: ${a.contactPerson}`, a.phone].filter(Boolean).join('\n')).then(() => toast(tx('Address copied')), () => {})
  const renewSoon = info.daysLeft !== null && info.daysLeft <= 14

  return (
    <div className="space-y-6">
      {pendingBanner}

      {/* Status strip */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('Warehouse service')}</p>
          <p className="mt-2 flex items-center gap-2 text-lg font-bold text-gray-900"><span className="h-2 w-2 rounded-full bg-emerald-500" /> {tx('Active')}</p>
          <p className={cx('mt-1 text-xs', renewSoon ? 'font-semibold text-amber-600' : 'text-gray-500')}>{tx('Until {{date}}', { date: fmtDate(info.currentPeriodEnd) })}{renewSoon ? ` · ${tx('{{n}} days left', { n: info.daysLeft })}` : ''}</p>
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('Samples stored')}</p>
          <p className="mt-2 text-lg font-bold text-gray-900">{info.usage.storedSamples}{info.maxStoredSamples > 0 && <span className="text-sm font-medium text-gray-400"> / {info.maxStoredSamples}</span>}</p>
          {info.maxStoredSamples > 0 && <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100"><div className="h-full rounded-full bg-[#F41703]" style={{ width: `${Math.min(100, (info.usage.storedSamples / info.maxStoredSamples) * 100)}%` }} /></div>}
        </div>
        <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('Shipments this month')}</p>
          <p className="mt-2 text-lg font-bold text-gray-900">{info.usage.shipmentsThisMonth}{info.shipmentsPerMonth > 0 && <span className="text-sm font-medium text-gray-400"> / {info.shipmentsPerMonth}</span>}</p>
          <p className="mt-1 text-xs text-gray-500">{info.shipmentsPerMonth > 0 ? tx('Included in your service') : tx('No monthly limit')}</p>
        </div>
      </div>

      <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_320px]">
        <Card
          title={tx('Sample shipments')}
          subtitle={tx('Everything you have sent to the warehouse and where it is now.')}
          actions={<Button size="sm" icon="plus" onClick={() => setAdding(true)}>{tx('New shipment')}</Button>}
          bodyClassName="p-0"
        >
          {shipments.length > 0 && (
            <div className="flex gap-1 border-b border-gray-100 px-5 py-2">
              {[['all', 'All'], ['open', 'In progress'], ['stored', 'Stored']].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setFilter(k)} className={cx('rounded-lg px-3 py-1.5 text-xs font-semibold transition', filter === k ? 'bg-red-50 text-[#F41703]' : 'text-gray-500 hover:bg-gray-50')}>{tx(l)}</button>
              ))}
            </div>
          )}
          {shipments.length === 0 ? (
            <div className="p-6">
              <EmptyState icon="box" title={tx('No shipments yet')} message={tx('Record your first shipment, then send the samples to the warehouse address.')} action={<Button size="sm" icon="plus" onClick={() => setAdding(true)}>{tx('Record a shipment')}</Button>} />
            </div>
          ) : shown.length === 0 ? (
            <p className="p-6 text-center text-sm text-gray-500">{tx('No shipments here.')}</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {shown.map((s) => <ShipmentCard key={s._id} s={s} onTracking={() => setTracking(s)} onCancel={() => cancel(s)} />)}
            </ul>
          )}
        </Card>

        <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <div className="flex items-center justify-between">
              <p className="text-sm font-semibold text-gray-900">{tx('Ship your samples to')}</p>
              <button type="button" onClick={copy} className="text-xs font-semibold text-[#F41703] hover:underline">{tx('Copy')}</button>
            </div>
            <p className="mt-3 whitespace-pre-line text-sm leading-relaxed text-gray-700">{addressText}</p>
            {(a.contactPerson || a.phone) && <p className="mt-3 text-xs text-gray-500">{[a.contactPerson, a.phone].filter(Boolean).join(' · ')}</p>}
            {a.instructions && <p className="mt-3 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">{a.instructions}</p>}
            <p className="mt-3 text-xs text-gray-400">{tx('Write your supplier code and the shipment number on every carton.')}</p>
          </div>
          <div className="rounded-2xl border border-gray-200 bg-white p-5 shadow-sm">
            <p className="text-sm font-semibold text-gray-900">{tx('Renew')}</p>
            <p className="mt-1 text-xs text-gray-500">{tx('Extra months are added after {{date}}.', { date: fmtDate(info.currentPeriodEnd) })}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              {info.monthChoices.map((m) => (
                <Button key={m} size="sm" variant="secondary" loading={busy} disabled={paying} onClick={() => subscribe(m)}>
                  {m === 1 ? tx('1 month') : tx('{{n}} months', { n: m })}
                </Button>
              ))}
            </div>
            <p className="mt-2 text-xs text-gray-400">{formatMoney(info.monthlyPrice, info.currency)} / {tx('month')}</p>
          </div>
        </aside>
      </div>

      <ShipmentForm open={adding} onClose={() => setAdding(false)} onSaved={() => { setAdding(false); load() }} products={products} />
      <TrackingForm shipment={tracking} onClose={() => setTracking(null)} onSaved={() => { setTracking(null); load() }} />
    </div>
  )
}

export default WarehouseSection
