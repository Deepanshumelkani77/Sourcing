import React, { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../../context/AuthProvider'
import { can } from '../../utils/permissions'
import { apiError, getWarehouseSettings, listWarehouseShipments, updateWarehouseSettings, updateWarehouseShipment } from '../../services/supplierApi'
import { fmtMoney } from '../../utils/supplierConstants'
import {
  Alert, Badge, Button, Card, EmptyState, Field, Icon, Input, Modal, PageHeader, PageLoader, Pagination, SearchInput, Select, StatCard, Tabs, TagInput, Textarea, cx, toast, useSupplierPerms
} from '../../components/suppliers/ui'

const STATUS = {
  submitted: { label: 'Recorded', badge: 'bg-gray-100 text-gray-700' },
  in_transit: { label: 'In transit', badge: 'bg-blue-50 text-blue-700' },
  received: { label: 'Received', badge: 'bg-indigo-50 text-indigo-700' },
  stored: { label: 'Stored', badge: 'bg-emerald-50 text-emerald-700' },
  issue: { label: 'Needs attention', badge: 'bg-amber-50 text-amber-700' },
  returned: { label: 'Returned', badge: 'bg-gray-100 text-gray-600' },
  cancelled: { label: 'Cancelled', badge: 'bg-gray-100 text-gray-500' }
}
const STATUS_OPTIONS = Object.entries(STATUS).map(([value, s]) => ({ value, label: s.label }))
const fmtDate = (d) => (d ? new Date(d).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : '—')

/* ---------- update one shipment ---------- */
const ShipmentDialog = ({ shipment, onClose, onSaved, canEdit }) => {
  const [f, setF] = useState(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    if (!shipment) return
    setF({
      status: shipment.status,
      storageLocation: shipment.storageLocation || '',
      supplierMessage: shipment.supplierMessage || '',
      adminNotes: shipment.adminNotes || '',
      note: '',
      received: Object.fromEntries(shipment.items.map((i) => [i._id, i.receivedQuantity ?? '']))
    })
  }, [shipment])
  if (!shipment || !f) return null
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const arriving = ['received', 'stored', 'issue'].includes(f.status)

  const save = async () => {
    setSaving(true)
    try {
      await updateWarehouseShipment(shipment._id, {
        status: f.status,
        storageLocation: f.storageLocation,
        supplierMessage: f.supplierMessage,
        adminNotes: f.adminNotes,
        note: f.note,
        receivedQuantities: Object.entries(f.received).map(([itemId, v]) => ({ itemId, receivedQuantity: v === '' ? undefined : Number(v) }))
      })
      toast('Shipment updated')
      onSaved()
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }

  const sup = shipment.supplier || {}
  return (
    <Modal
      open
      size="lg"
      onClose={onClose}
      title={`Shipment ${shipment.shipmentNumber}`}
      subtitle={<span>{sup._id ? <Link to={`/suppliers/${sup._id}`} className="font-semibold text-[#F41703] hover:underline">{sup.supplierCode} · {sup.companyName}</Link> : 'Supplier'} · recorded {fmtDate(shipment.createdAt)}</span>}
      footer={canEdit ? <div className="flex justify-end gap-2"><Button variant="secondary" onClick={onClose} disabled={saving}>Cancel</Button><Button icon="check" loading={saving} onClick={save}>Save</Button></div> : null}
    >
      <div className="space-y-6">
        <div className="grid gap-3 rounded-xl bg-gray-50 p-4 text-sm sm:grid-cols-3">
          <div><p className="text-xs text-gray-500">Package</p><p className="font-medium text-gray-900">{[shipment.cartons && `${shipment.cartons} carton${shipment.cartons > 1 ? 's' : ''}`, shipment.grossWeightKg && `${shipment.grossWeightKg} kg`].filter(Boolean).join(' · ') || '—'}</p></div>
          <div><p className="text-xs text-gray-500">Courier</p><p className="font-medium text-gray-900">{[shipment.courier, shipment.trackingNumber].filter(Boolean).join(' · ') || '—'}</p></div>
          <div><p className="text-xs text-gray-500">Dispatched / expected</p><p className="font-medium text-gray-900">{fmtDate(shipment.dispatchDate)} → {fmtDate(shipment.expectedArrival)}</p></div>
          {shipment.notes && <div className="sm:col-span-3"><p className="text-xs text-gray-500">Supplier notes</p><p className="text-gray-800">{shipment.notes}</p></div>}
        </div>

        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">Products</p>
          <div className="overflow-hidden rounded-xl border border-gray-200">
            <table className="w-full text-sm">
              <thead className="bg-gray-50 text-left text-xs uppercase tracking-wider text-gray-500"><tr><th className="px-4 py-2">Product</th><th className="px-4 py-2 text-right">Sent</th><th className="px-4 py-2 text-right">Received</th></tr></thead>
              <tbody className="divide-y divide-gray-100">
                {shipment.items.map((i) => (
                  <tr key={i._id}>
                    <td className="px-4 py-2 text-gray-800">{i.productName}</td>
                    <td className="px-4 py-2 text-right font-semibold">{i.quantity}</td>
                    <td className="w-32 px-4 py-2 text-right">
                      <Input type="number" min={0} value={f.received[i._id]} disabled={!canEdit} placeholder={arriving ? String(i.quantity) : '—'}
                        onChange={(e) => setF((s) => ({ ...s, received: { ...s.received, [i._id]: e.target.value } }))} className="text-right" aria-label={`Received quantity for ${i.productName}`} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Status"><Select value={f.status} onChange={(e) => set('status', e.target.value)} options={STATUS_OPTIONS} disabled={!canEdit} /></Field>
          <Field label="Storage location" hint="Rack / shelf, internal"><Input value={f.storageLocation} onChange={(e) => set('storageLocation', e.target.value)} maxLength={100} disabled={!canEdit} placeholder="e.g. Rack A2" /></Field>
          <Field label="Message to the supplier" hint="Shown on the supplier's portal" className="sm:col-span-2">
            <Textarea rows={2} value={f.supplierMessage} onChange={(e) => set('supplierMessage', e.target.value)} maxLength={1000} disabled={!canEdit} placeholder="e.g. All 6 samples received in good condition and stored." />
          </Field>
          <Field label="Internal notes" hint="Only the team sees this" className="sm:col-span-2">
            <Textarea rows={2} value={f.adminNotes} onChange={(e) => set('adminNotes', e.target.value)} maxLength={2000} disabled={!canEdit} />
          </Field>
          {canEdit && <Field label="Note for the history (optional)" className="sm:col-span-2"><Input value={f.note} onChange={(e) => set('note', e.target.value)} maxLength={500} placeholder="e.g. Carton 2 slightly damaged, contents fine" /></Field>}
        </div>

        {shipment.history?.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500">History</p>
            <ol className="space-y-2 border-l-2 border-gray-100 pl-4">
              {[...shipment.history].reverse().map((h, i) => (
                <li key={i} className="text-sm">
                  <span className="font-semibold text-gray-800">{STATUS[h.status]?.label || h.status}</span>
                  <span className="text-gray-500"> · {fmtDate(h.at)}{h.byName ? ` · ${h.byName}` : ''}</span>
                  {h.note && <p className="text-gray-600">{h.note}</p>}
                </li>
              ))}
            </ol>
          </div>
        )}
      </div>
    </Modal>
  )
}

/* ---------- settings ---------- */
const SettingsTab = ({ data, onSaved, canApprove }) => {
  const [f, setF] = useState(null)
  const [saving, setSaving] = useState(false)
  useEffect(() => {
    setF({
      enabled: !!data.enabled,
      monthlyPrice: data.monthlyPrice || '',
      maxStoredSamples: data.maxStoredSamples || '',
      shipmentsPerMonth: data.shipmentsPerMonth || '',
      inclusions: data.inclusions || [],
      address: { ...data.address }
    })
  }, [data])
  if (!f) return null
  const set = (k, v) => setF((s) => ({ ...s, [k]: v }))
  const setAddr = (k, v) => setF((s) => ({ ...s, address: { ...s.address, [k]: v } }))
  const save = async () => {
    setSaving(true)
    try {
      const res = await updateWarehouseSettings(f)
      toast(res.message || 'Settings saved')
      onSaved(res.data)
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setSaving(false)
    }
  }
  const a = f.address
  return (
    <div className="space-y-6">
      <Card title="Service & price" subtitle="Suppliers on any plan can buy the warehouse add-on. It is hidden from suppliers while switched off.">
        <label className={cx('flex cursor-pointer items-start gap-3 rounded-xl border p-4', f.enabled ? 'border-emerald-200 bg-emerald-50/50' : 'border-gray-200')}>
          <input type="checkbox" className="mt-0.5 h-4 w-4 accent-[#F41703]" checked={f.enabled} disabled={!canApprove} onChange={(e) => set('enabled', e.target.checked)} />
          <span>
            <span className="block text-sm font-semibold text-gray-900">Offer the warehouse service to suppliers</span>
            <span className="block text-xs text-gray-500">Shows "Warehouse & samples" in the supplier portal. Needs a price and the warehouse address.</span>
          </span>
        </label>
        <div className="mt-5 grid gap-4 sm:grid-cols-3">
          <Field label="Monthly price (CNY)" required><Input type="number" min={0} step="1" value={f.monthlyPrice} disabled={!canApprove} onChange={(e) => set('monthlyPrice', e.target.value)} placeholder="e.g. 299" /></Field>
          <Field label="Samples stored at a time" hint="0 or empty = no limit"><Input type="number" min={0} value={f.maxStoredSamples} disabled={!canApprove} onChange={(e) => set('maxStoredSamples', e.target.value)} /></Field>
          <Field label="Inbound shipments a month" hint="0 or empty = no limit"><Input type="number" min={0} value={f.shipmentsPerMonth} disabled={!canApprove} onChange={(e) => set('shipmentsPerMonth', e.target.value)} /></Field>
          <Field label="What's included" hint="Short lines shown to suppliers, press Enter after each (up to 10)" className="sm:col-span-3">
            <TagInput value={f.inclusions} onChange={(v) => set('inclusions', v.slice(0, 10))} placeholder="e.g. Samples shown to visiting buyers" />
          </Field>
        </div>
      </Card>

      <Card title="Warehouse address" subtitle="Where suppliers send samples. Shown only to suppliers with an active warehouse service.">
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Warehouse name"><Input value={a.name} disabled={!canApprove} onChange={(e) => setAddr('name', e.target.value)} placeholder="e.g. IndoChinaBridge Sample Warehouse" /></Field>
          <Field label="Contact person"><Input value={a.contactPerson} disabled={!canApprove} onChange={(e) => setAddr('contactPerson', e.target.value)} /></Field>
          <Field label="Street address" required className="sm:col-span-2"><Input value={a.line1} disabled={!canApprove} onChange={(e) => setAddr('line1', e.target.value)} /></Field>
          <Field label="City" required><Input value={a.city} disabled={!canApprove} onChange={(e) => setAddr('city', e.target.value)} /></Field>
          <Field label="State"><Input value={a.state} disabled={!canApprove} onChange={(e) => setAddr('state', e.target.value)} /></Field>
          <Field label="PIN code"><Input value={a.postalCode} inputMode="numeric" disabled={!canApprove} onChange={(e) => setAddr('postalCode', e.target.value.replace(/\D/g, '').slice(0, 6))} /></Field>
          <Field label="Phone"><Input value={a.phone} inputMode="tel" disabled={!canApprove} onChange={(e) => setAddr('phone', e.target.value)} /></Field>
          <Field label="Shipping instructions" hint="e.g. receiving hours, labelling, customs notes" className="sm:col-span-2">
            <Textarea rows={3} value={a.instructions} disabled={!canApprove} onChange={(e) => setAddr('instructions', e.target.value)} maxLength={1000} />
          </Field>
        </div>
      </Card>

      {canApprove ? (
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs text-gray-400">{data.updatedByName ? `Last changed by ${data.updatedByName}${data.updatedAt ? ` on ${fmtDate(data.updatedAt)}` : ''}` : ''}</p>
          <Button icon="check" loading={saving} onClick={save}>Save settings</Button>
        </div>
      ) : (
        <Alert level="info">You can view these settings. Changing them needs the supplier approval permission.</Alert>
      )}
    </div>
  )
}

/* ---------- page ---------- */
const SupplierWarehouse = () => {
  const { user } = useAuth()
  const perms = useSupplierPerms(user, can)
  const [tab, setTab] = useState('shipments')
  const [settings, setSettings] = useState(null)
  const [list, setList] = useState({ items: [], counts: {}, pagination: { page: 1, pages: 1, total: 0, limit: 25 } })
  const [loading, setLoading] = useState(true)
  const [status, setStatus] = useState('open')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const [selected, setSelected] = useState(null)

  const loadSettings = useCallback(() => getWarehouseSettings().then((r) => setSettings(r.data)).catch((e) => toast(apiError(e), 'error')), [])
  const loadList = useCallback(async () => {
    try {
      const r = await listWarehouseShipments({ status, search: search.trim(), page })
      setList({ items: r.data || [], counts: r.counts || {}, pagination: r.pagination })
    } catch (e) {
      toast(apiError(e), 'error')
    } finally {
      setLoading(false)
    }
  }, [status, search, page])

  useEffect(() => { loadSettings() }, [loadSettings])
  useEffect(() => {
    const t = setTimeout(loadList, search ? 300 : 0)
    return () => clearTimeout(t)
  }, [loadList, search])

  if (!settings) return <PageLoader />
  const c = list.counts
  const open = (c.submitted || 0) + (c.in_transit || 0) + (c.received || 0) + (c.issue || 0)
  const st = settings.stats || {}

  return (
    <div className="space-y-6">
      <PageHeader
        breadcrumb={[{ label: 'Suppliers', to: '/suppliers' }, { label: 'Warehouse' }]}
        title="Sample warehouse"
        subtitle="Suppliers who pay for the warehouse add-on send samples to our India warehouse. Track and confirm them here."
        actions={<Badge className={settings.available ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'}>{settings.available ? `On · ${fmtMoney(settings.monthlyPrice, settings.currency)}/month` : 'Off for suppliers'}</Badge>}
      />

      {!settings.available && (
        <Alert level="warning" onClick={() => setTab('settings')}>
          The warehouse service is switched off, so suppliers don't see it. Set the monthly price and warehouse address in <b>Settings</b> to offer it.
        </Alert>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Active subscribers" value={st.activeSuppliers ?? 0} tone="green" icon="users" />
        <StatCard label="Open shipments" value={st.openShipments ?? 0} tone="blue" icon="truck" sub="Recorded, in transit, received or with an issue" />
        <StatCard label="Unpaid invoices" value={st.pendingInvoices ?? 0} tone="amber" icon="clock" />
        <StatCard label="Revenue received" value={fmtMoney(st.revenue || 0, settings.currency)} tone="red" icon="star" />
      </div>

      <Tabs tabs={[{ key: 'shipments', label: 'Shipments', count: open }, { key: 'settings', label: 'Settings' }]} active={tab} onChange={setTab} />

      {tab === 'settings' ? (
        <SettingsTab data={settings} canApprove={perms.approve} onSaved={(d) => setSettings(d)} />
      ) : (
        <Card noBody>
          <div className="flex flex-col gap-3 border-b border-gray-100 p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap gap-1">
              {[['open', 'In progress', open], ['stored', 'Stored', c.stored], ['issue', 'Needs attention', c.issue], ['all', 'All', null]].map(([k, l, n]) => (
                <button key={k} type="button" onClick={() => { setStatus(k); setPage(1) }} className={cx('rounded-lg px-3 py-1.5 text-xs font-semibold transition', status === k ? 'bg-red-50 text-[#F41703]' : 'text-gray-600 hover:bg-gray-50')}>
                  {l}{n ? <span className="ml-1.5 rounded-full bg-white px-1.5 text-[10px] ring-1 ring-gray-200">{n}</span> : null}
                </button>
              ))}
            </div>
            <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1) }} placeholder="Search shipment, supplier, product, tracking…" className="sm:w-80" />
          </div>
          {loading ? (
            <div className="p-10"><div className="h-24 animate-pulse rounded-xl bg-gray-50" /></div>
          ) : list.items.length === 0 ? (
            <EmptyState icon="box" title="No shipments" message={status === 'open' ? 'Nothing is on its way to the warehouse right now.' : 'No shipments match these filters.'} />
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead className="border-b border-gray-200 bg-gray-50 text-left text-xs font-medium uppercase tracking-wider text-gray-500">
                  <tr><th className="px-5 py-3">Shipment</th><th className="px-4 py-3">Supplier</th><th className="px-4 py-3">Samples</th><th className="px-4 py-3">Courier</th><th className="px-4 py-3">Status</th><th className="px-5 py-3 text-right" /></tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {list.items.map((s) => {
                    const qty = s.items.reduce((n, i) => n + i.quantity, 0)
                    return (
                      <tr key={s._id} className="cursor-pointer align-top hover:bg-gray-50" onClick={() => setSelected(s)}>
                        <td className="px-5 py-3"><p className="font-mono font-semibold text-gray-900">{s.shipmentNumber}</p><p className="text-xs text-gray-500">{fmtDate(s.createdAt)}</p></td>
                        <td className="px-4 py-3"><p className="font-medium text-gray-900">{s.supplier?.companyName}</p><p className="text-xs text-gray-500">{s.supplier?.supplierCode}</p></td>
                        <td className="px-4 py-3"><p className="text-gray-900">{qty} sample{qty > 1 ? 's' : ''}</p><p className="max-w-xs truncate text-xs text-gray-500">{s.items.map((i) => i.productName).join(', ')}</p></td>
                        <td className="px-4 py-3 text-gray-700">{[s.courier, s.trackingNumber].filter(Boolean).join(' · ') || '—'}{s.expectedArrival && <p className="text-xs text-gray-500">Expected {fmtDate(s.expectedArrival)}</p>}</td>
                        <td className="px-4 py-3"><Badge className={STATUS[s.status]?.badge}>{STATUS[s.status]?.label || s.status}</Badge>{s.storageLocation && <p className="mt-1 text-xs text-gray-500">{s.storageLocation}</p>}</td>
                        <td className="px-5 py-3 text-right"><span className="inline-flex items-center gap-1 text-xs font-semibold text-[#F41703]">{perms.edit ? 'Update' : 'View'} <Icon name="chevronRight" className="h-3.5 w-3.5" /></span></td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
          {list.pagination.pages > 1 && <div className="border-t border-gray-100 p-4"><Pagination {...list.pagination} onChange={setPage} /></div>}
        </Card>
      )}

      <ShipmentDialog shipment={selected} canEdit={perms.edit} onClose={() => setSelected(null)} onSaved={() => { setSelected(null); loadList(); loadSettings() }} />
    </div>
  )
}

export default SupplierWarehouse
