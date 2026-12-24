import React, { useEffect, useMemo, useState } from 'react'
import { createContainer, getAvailableOrders } from '../services/containerApi'
import { uploadDocument } from '../services/uploadApi'
import AddressMapPicker from './suppliers/AddressMapPicker'
import PhoneInput, { isValidPhone } from './suppliers/PhoneInput'
import { BRAND, CONTROL, LABEL, Icon, Modal, Button, useDebounced } from './ops/OpsUI'

const EMPTY_SHIPPER = {
  name: '',
  firstName: '',
  middleName: '',
  lastName: '',
  address: '',
  subDistrict: '',
  district: '',
  city: '',
  province: '',
  country: '',
  pinCode: '',
  latitude: null,
  longitude: null,
  contactPerson: '',
  contactNo: '',
  packingList: '',
  packingListUrl: '',
  invoiceNo: '',
  invoiceUrl: '',
  dateOfInvoice: '',
  hsnCode: '',
  descriptionOfGoods: '',
  quantity: '',
  weight: '',
  dimension: '',
  packageType: '',
  identifiersOnPackage: '',
  cooNo: '',
  agreementNo: '',
  dateOfAgreement: ''
}

const EMPTY_FORM = {
  blNo: '',
  blUrl: '',
  vesselName: '',
  voyageNo: '',
  pol: '',
  etd: '',
  pod: '',
  eta: '',
  containerNo: '',
  sealNo: '',
  transitRoute: '',
  shippers: [{ ...EMPTY_SHIPPER }]
}

const PACKAGE_TYPES = ['Cartons', 'Pallets', 'Crates', 'Wooden cases', 'Bags', 'Drums', 'Bundles', 'Rolls', 'Loose']

const fullName = (s) => [s.firstName, s.middleName, s.lastName].map(v => (v || '').trim()).filter(Boolean).join(' ')

/* ---------- small building blocks ---------- */
const Section = ({ step, title, text, children, aside }) => (
  <section className="rounded-2xl border border-gray-100 bg-white p-5 shadow-sm">
    <div className="mb-4 flex items-start gap-3">
      <span className={`flex h-7 w-7 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold text-white ${BRAND}`}>{step}</span>
      <div className="min-w-0 flex-1">
        <h3 className="text-sm font-bold text-gray-900">{title}</h3>
        {text && <p className="text-xs text-gray-500">{text}</p>}
      </div>
      {aside}
    </div>
    {children}
  </section>
)

const Sub = ({ icon, title, children }) => (
  <div className="rounded-xl border border-gray-100 bg-gray-50/60 p-4">
    <p className="mb-3 flex items-center gap-2 text-xs font-bold uppercase tracking-wide text-gray-500">
      <span className="text-[#F41703]"><Icon name={icon} className="h-4 w-4" /></span>{title}
    </p>
    {children}
  </div>
)

const Field = ({ label, hint, children, className = '' }) => (
  <div className={className}>
    <label className={LABEL}>{label}</label>
    {children}
    {hint && <p className="mt-1 text-[11px] text-gray-400">{hint}</p>}
  </div>
)

const FileSlot = ({ label, url, uploading, onFile, onRemove }) => (
  <Field label={label}>
    {url ? (
      <div className="flex items-center gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2">
        <Icon name="checkCircle" className="h-4 w-4 flex-shrink-0 text-emerald-600" />
        <a href={url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 truncate text-sm font-medium text-emerald-800 hover:underline">View uploaded file</a>
        <button type="button" onClick={onRemove} className="text-xs font-semibold text-red-600 hover:underline">Remove</button>
      </div>
    ) : (
      <label className={`flex cursor-pointer items-center gap-2 rounded-lg border border-dashed px-3 py-2 text-sm transition ${uploading ? 'border-orange-200 bg-orange-50 text-orange-700' : 'border-gray-300 bg-white text-gray-600 hover:border-[#F41703]/50 hover:bg-red-50/40 hover:text-[#F41703]'}`}>
        <Icon name={uploading ? 'refresh' : 'upload'} className={`h-4 w-4 flex-shrink-0 ${uploading ? 'animate-spin' : ''}`} />
        <span className="truncate font-medium">{uploading ? 'Uploading…' : 'Upload PDF or image'}</span>
        <input type="file" accept=".pdf,image/*" className="hidden" disabled={uploading}
          onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onFile(f) }} />
      </label>
    )}
  </Field>
)

/* ------------------------------------------------------------------ */
const CreateContainerModal = ({ isOpen, onClose, onSuccess }) => {
  const [formData, setFormData] = useState(EMPTY_FORM)
  const [availableOrders, setAvailableOrders] = useState([])
  const [ordersLoading, setOrdersLoading] = useState(false)
  const [selectedOrders, setSelectedOrders] = useState([])
  const [searchTerm, setSearchTerm] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState('') // 'bl' | 'invoice-0' | 'packing-1' …
  const [openShipper, setOpenShipper] = useState(0)
  const debouncedSearch = useDebounced(searchTerm, 350)

  useEffect(() => {
    if (!isOpen) return
    let alive = true
    setOrdersLoading(true)
    getAvailableOrders(debouncedSearch)
      .then((result) => { if (alive && result?.success) setAvailableOrders(result.orders || []) })
      .catch((err) => console.error('Error fetching orders:', err))
      .finally(() => alive && setOrdersLoading(false))
    return () => { alive = false }
  }, [isOpen, debouncedSearch])

  const set = (key) => (e) => { setError(''); setFormData(prev => ({ ...prev, [key]: e.target.value })) }

  const updateShipper = (index, changes) => {
    setError('')
    setFormData(prev => ({ ...prev, shippers: prev.shippers.map((s, i) => (i === index ? { ...s, ...changes } : s)) }))
  }
  const setShipper = (index, key) => (e) => updateShipper(index, { [key]: e.target.value })

  const addShipper = () => {
    setFormData(prev => ({ ...prev, shippers: [...prev.shippers, { ...EMPTY_SHIPPER }] }))
    setOpenShipper(formData.shippers.length)
  }
  const removeShipper = (index) => {
    setFormData(prev => ({ ...prev, shippers: prev.shippers.filter((_, i) => i !== index) }))
    setOpenShipper(-1)
  }

  // Map pick → address fields (only overwrite what the map returned)
  const pickAddress = (index, p) => {
    const changes = {}
    if (p.address) changes.address = p.address
    if (p.city) { changes.city = p.city; changes.district = p.city }
    if (p.province) changes.province = p.province
    if (p.country) changes.country = p.country
    if (p.postalCode) changes.pinCode = p.postalCode
    if (p.latitude != null) changes.latitude = p.latitude
    if (p.longitude != null) changes.longitude = p.longitude
    updateShipper(index, changes)
  }

  const upload = async (key, file, apply) => {
    setUploading(key)
    try {
      const result = await uploadDocument(file)
      if (result.success) apply(result.documentUrl)
      else setError(`Upload failed: ${result.message || 'please try again'}`)
    } catch {
      setError('Upload failed, please try again')
    } finally {
      setUploading('')
    }
  }

  /* ---------- goods selection ---------- */
  const isSelected = (order, item) => selectedOrders.some(s => s.orderId === order._id && s.productId === item.productId?._id)
  const handleOrderToggle = (order, item) => {
    setError('')
    if (isSelected(order, item)) {
      setSelectedOrders(prev => prev.filter(s => !(s.orderId === order._id && s.productId === item.productId._id)))
    } else {
      setSelectedOrders(prev => [...prev, { orderId: order._id, userId: order.userId?._id, productId: item.productId._id, quantity: item.quantity }])
    }
  }
  const toggleWholeOrder = (order) => {
    setError('')
    const items = (order.items || []).filter(i => i.productId?._id)
    const all = items.every(i => isSelected(order, i))
    setSelectedOrders(prev => {
      const rest = prev.filter(s => s.orderId !== order._id)
      return all ? rest : [...rest, ...items.map(i => ({ orderId: order._id, userId: order.userId?._id, productId: i.productId._id, quantity: i.quantity }))]
    })
  }
  const selectedOrderCount = useMemo(() => new Set(selectedOrders.map(s => s.orderId)).size, [selectedOrders])

  /* ---------- submit ---------- */
  const handleSubmit = async (e) => {
    e.preventDefault()
    setError('')

    if (formData.etd && formData.eta && formData.eta < formData.etd) {
      setError('ETA cannot be before ETD.')
      return
    }
    const badPhone = formData.shippers.findIndex(s => s.contactNo && !isValidPhone(s.contactNo))
    if (badPhone >= 0) {
      setOpenShipper(badPhone)
      setError(`Shipper ${badPhone + 1}: enter a valid contact number (6–15 digits).`)
      return
    }
    if (selectedOrders.length === 0) {
      setError('Please select at least one order item to load into the container.')
      return
    }

    const shippers = formData.shippers.map(s => ({ ...s, name: fullName(s) || s.name }))
    try {
      setLoading(true)
      const result = await createContainer({
        ...formData,
        noOfShippers: shippers.length,
        shippers,
        goods: selectedOrders
      })
      if (result.success) {
        resetForm()
        onSuccess()
      } else {
        setError(result.message || 'Failed to create container')
      }
    } catch {
      setError('Error creating container')
    } finally {
      setLoading(false)
    }
  }

  const resetForm = () => {
    setFormData({ ...EMPTY_FORM, shippers: [{ ...EMPTY_SHIPPER }] })
    setSelectedOrders([])
    setSearchTerm('')
    setError('')
    setUploading('')
    setOpenShipper(0)
  }

  if (!isOpen) return null

  const routeFrom = formData.pol.trim()
  const routeTo = formData.pod.trim()

  return (
    <Modal
      title="Create container"
      subtitle="Shipment details, shippers / exporters and the order items being loaded"
      icon="ship"
      size="max-w-5xl"
      closeOnBackdrop={false}
      onClose={() => !loading && onClose()}
      footer={
        <>
          {error
            ? <span className="mr-auto flex items-center gap-1.5 self-center text-sm font-medium text-red-600"><Icon name="alert" />{error}</span>
            : <span className="mr-auto self-center text-xs text-gray-500">{formData.shippers.length} shipper{formData.shippers.length === 1 ? '' : 's'} · {selectedOrders.length} item{selectedOrders.length === 1 ? '' : 's'} from {selectedOrderCount} order{selectedOrderCount === 1 ? '' : 's'}</span>}
          <Button variant="secondary" onClick={onClose} disabled={loading}>Cancel</Button>
          <Button type="submit" form="container-form" icon={loading ? undefined : 'check'} disabled={loading || !!uploading}>
            {loading ? 'Creating…' : 'Create container'}
          </Button>
        </>
      }
    >
      <form id="container-form" onSubmit={handleSubmit} noValidate className="space-y-4 bg-gray-50/70 p-5">
        {/* 1. Shipment */}
        <Section step="1" title="Shipment details" text="Bill of lading, vessel and route">
          {(routeFrom || routeTo) && (
            <div className="mb-4 flex items-center gap-3 rounded-xl border border-orange-100 bg-gradient-to-r from-orange-50 to-white px-4 py-3">
              <div className="min-w-0">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Port of loading</p>
                <p className="truncate text-sm font-bold text-gray-900">{routeFrom || '—'}</p>
                {formData.etd && <p className="text-[11px] text-gray-500">ETD {formData.etd}</p>}
              </div>
              <div className="relative h-px flex-1 bg-gradient-to-r from-orange-300 to-orange-200">
                <span className="absolute left-1/2 top-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-white text-[#F41703] shadow ring-1 ring-orange-100"><Icon name="ship" className="h-4 w-4" /></span>
              </div>
              <div className="min-w-0 text-right">
                <p className="text-[10px] font-semibold uppercase tracking-wide text-gray-400">Port of discharge</p>
                <p className="truncate text-sm font-bold text-gray-900">{routeTo || '—'}</p>
                {formData.eta && <p className="text-[11px] text-gray-500">ETA {formData.eta}</p>}
              </div>
            </div>
          )}
          <div className="grid gap-4 md:grid-cols-3">
            <Field label="BL no. (Bill of Lading)"><input type="text" value={formData.blNo} onChange={set('blNo')} className={CONTROL} placeholder="e.g. BL123456" /></Field>
            <FileSlot label="Bill of Lading document" url={formData.blUrl} uploading={uploading === 'bl'}
              onFile={(f) => upload('bl', f, (url) => setFormData(prev => ({ ...prev, blUrl: url })))}
              onRemove={() => setFormData(prev => ({ ...prev, blUrl: '' }))} />
            <Field label="Container no."><input type="text" value={formData.containerNo} onChange={(e) => { setError(''); setFormData(prev => ({ ...prev, containerNo: e.target.value.toUpperCase() })) }} className={`${CONTROL} font-mono`} placeholder="e.g. MSCU1234567" /></Field>
            <Field label="Seal no."><input type="text" value={formData.sealNo} onChange={set('sealNo')} className={CONTROL} placeholder="e.g. SEAL123456" /></Field>
            <Field label="Vessel name"><input type="text" value={formData.vesselName} onChange={set('vesselName')} className={CONTROL} placeholder="e.g. MSC Oscar" /></Field>
            <Field label="Voyage no."><input type="text" value={formData.voyageNo} onChange={set('voyageNo')} className={CONTROL} placeholder="e.g. MSC12345" /></Field>
            <Field label="POL (Port of loading)"><input type="text" value={formData.pol} onChange={set('pol')} className={CONTROL} placeholder="e.g. Shenzhen, China" /></Field>
            <Field label="ETD (Estimated departure)"><input type="date" value={formData.etd} onChange={set('etd')} className={CONTROL} /></Field>
            <Field label="Transit route"><input type="text" value={formData.transitRoute} onChange={set('transitRoute')} className={CONTROL} placeholder="e.g. Shenzhen → Singapore → Mundra" /></Field>
            <Field label="POD (Port of discharge)"><input type="text" value={formData.pod} onChange={set('pod')} className={CONTROL} placeholder="e.g. Mundra, India" /></Field>
            <Field label="ETA (Estimated arrival)"><input type="date" value={formData.eta} min={formData.etd || undefined} onChange={set('eta')} className={CONTROL} /></Field>
          </div>
        </Section>

        {/* 2. Shippers */}
        <Section step="2" title="Shippers / exporters" text="Add one entry for each shipper whose goods are in this container"
          aside={<Button variant="secondary" icon="plus" onClick={addShipper} className="!px-3 !py-1.5 !text-xs">Add shipper</Button>}>
          {formData.shippers.length === 0 ? (
            <button type="button" onClick={addShipper} className="flex w-full flex-col items-center rounded-xl border-2 border-dashed border-gray-200 py-8 text-sm text-gray-500 transition hover:border-[#F41703]/40 hover:text-[#F41703]">
              <Icon name="users" className="h-6 w-6" />
              <span className="mt-1 font-semibold">No shippers added — click to add one</span>
            </button>
          ) : (
            <div className="space-y-3">
              {formData.shippers.map((s, i) => {
                const open = openShipper === i
                const name = fullName(s)
                return (
                  <div key={i} className={`overflow-hidden rounded-xl border bg-white transition ${open ? 'border-orange-200 shadow-md shadow-orange-500/5' : 'border-gray-200'}`}>
                    <div className="flex items-center gap-3 px-4 py-3">
                      <button type="button" onClick={() => setOpenShipper(open ? -1 : i)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                        <span className={`flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-full text-xs font-bold ${name ? `${BRAND} text-white` : 'bg-gray-100 text-gray-500'}`}>
                          {name ? name.split(' ').map(p => p[0]).join('').slice(0, 2).toUpperCase() : i + 1}
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block truncate text-sm font-bold text-gray-900">{name || `Shipper ${i + 1}`}</span>
                          <span className="block truncate text-xs text-gray-500">
                            {[s.city || s.district, s.country].filter(Boolean).join(', ') || 'Address not added'}
                            {s.invoiceNo ? ` · Invoice ${s.invoiceNo}` : ''}
                          </span>
                        </span>
                        <span className={`text-gray-400 transition ${open ? 'rotate-90' : ''}`}><Icon name="arrowRight" className="h-4 w-4" /></span>
                      </button>
                      <button type="button" onClick={() => removeShipper(i)} aria-label={`Remove shipper ${i + 1}`}
                        className="flex h-8 w-8 items-center justify-center rounded-lg text-gray-400 transition hover:bg-red-50 hover:text-red-600">
                        <Icon name="trash" className="h-4 w-4" />
                      </button>
                    </div>

                    {open && (
                      <div className="space-y-3 border-t border-gray-100 p-4">
                        <Sub icon="user" title="Shipper details">
                          <div className="grid gap-4 md:grid-cols-3">
                            <Field label="First name"><input type="text" value={s.firstName} onChange={setShipper(i, 'firstName')} className={CONTROL} placeholder="First name" autoComplete="off" /></Field>
                            <Field label="Middle name"><input type="text" value={s.middleName} onChange={setShipper(i, 'middleName')} className={CONTROL} placeholder="Middle name (optional)" autoComplete="off" /></Field>
                            <Field label="Last name"><input type="text" value={s.lastName} onChange={setShipper(i, 'lastName')} className={CONTROL} placeholder="Last name" autoComplete="off" /></Field>
                            <Field label="Contact person"><input type="text" value={s.contactPerson} onChange={setShipper(i, 'contactPerson')} className={CONTROL} placeholder="Contact person" /></Field>
                            <Field label="Contact no." className="md:col-span-2">
                              <PhoneInput value={s.contactNo} onChange={(v) => updateShipper(i, { contactNo: v })} placeholder="Phone number" ariaLabel={`Shipper ${i + 1} contact number`} />
                            </Field>
                          </div>
                        </Sub>

                        <Sub icon="pin" title="Address">
                          <div className="grid gap-4 md:grid-cols-3">
                            <Field label="Address" className="md:col-span-3">
                              <input type="text" value={s.address} onChange={setShipper(i, 'address')} className={CONTROL} placeholder="Street, building, industrial park" />
                              <div className="mt-2">
                                <AddressMapPicker latitude={s.latitude} longitude={s.longitude} country={s.country}
                                  onPick={(p) => pickAddress(i, p)} onClear={() => updateShipper(i, { latitude: null, longitude: null })} />
                              </div>
                            </Field>
                            <Field label="Sub-district"><input type="text" value={s.subDistrict} onChange={setShipper(i, 'subDistrict')} className={CONTROL} placeholder="Sub-district" /></Field>
                            <Field label="District / city"><input type="text" value={s.district} onChange={(e) => updateShipper(i, { district: e.target.value, city: e.target.value })} className={CONTROL} placeholder="District or city" /></Field>
                            <Field label="Province / state"><input type="text" value={s.province} onChange={setShipper(i, 'province')} className={CONTROL} placeholder="Province or state" /></Field>
                            <Field label="Country"><input type="text" value={s.country} onChange={setShipper(i, 'country')} className={CONTROL} placeholder="e.g. China" list="cc-countries" /></Field>
                            <Field label="PIN / postal code"><input type="text" inputMode="numeric" value={s.pinCode} onChange={setShipper(i, 'pinCode')} className={CONTROL} placeholder="Postal code" /></Field>
                          </div>
                        </Sub>

                        <Sub icon="doc" title="Documents">
                          <div className="grid gap-4 md:grid-cols-3">
                            <Field label="Invoice no."><input type="text" value={s.invoiceNo} onChange={setShipper(i, 'invoiceNo')} className={CONTROL} placeholder="Invoice number" /></Field>
                            <Field label="Date of invoice"><input type="date" value={s.dateOfInvoice} onChange={setShipper(i, 'dateOfInvoice')} className={CONTROL} /></Field>
                            <FileSlot label="Invoice document" url={s.invoiceUrl} uploading={uploading === `invoice-${i}`}
                              onFile={(f) => upload(`invoice-${i}`, f, (url) => updateShipper(i, { invoiceUrl: url }))}
                              onRemove={() => updateShipper(i, { invoiceUrl: '' })} />
                            <Field label="Packing list ref."><input type="text" value={s.packingList} onChange={setShipper(i, 'packingList')} className={CONTROL} placeholder="Packing list reference" /></Field>
                            <FileSlot label="Packing list document" url={s.packingListUrl} uploading={uploading === `packing-${i}`}
                              onFile={(f) => upload(`packing-${i}`, f, (url) => updateShipper(i, { packingListUrl: url }))}
                              onRemove={() => updateShipper(i, { packingListUrl: '' })} />
                            <Field label="COO no."><input type="text" value={s.cooNo} onChange={setShipper(i, 'cooNo')} className={CONTROL} placeholder="Certificate of origin no." /></Field>
                            <Field label="Agreement no."><input type="text" value={s.agreementNo} onChange={setShipper(i, 'agreementNo')} className={CONTROL} placeholder="Agreement number" /></Field>
                            <Field label="Date of agreement"><input type="date" value={s.dateOfAgreement} onChange={setShipper(i, 'dateOfAgreement')} className={CONTROL} /></Field>
                          </div>
                        </Sub>

                        <Sub icon="box" title="Cargo">
                          <div className="grid gap-4 md:grid-cols-3">
                            <Field label="HSN code"><input type="text" value={s.hsnCode} onChange={setShipper(i, 'hsnCode')} className={CONTROL} placeholder="e.g. 8458" /></Field>
                            <Field label="Package type">
                              <input type="text" value={s.packageType} onChange={setShipper(i, 'packageType')} className={CONTROL} placeholder="e.g. Cartons" list="cc-packages" />
                            </Field>
                            <Field label="Quantity"><input type="text" value={s.quantity} onChange={setShipper(i, 'quantity')} className={CONTROL} placeholder="e.g. 120 cartons" /></Field>
                            <Field label="Weight"><input type="text" value={s.weight} onChange={setShipper(i, 'weight')} className={CONTROL} placeholder="e.g. 2,450 kg" /></Field>
                            <Field label="Dimension"><input type="text" value={s.dimension} onChange={setShipper(i, 'dimension')} className={CONTROL} placeholder="L × W × H" /></Field>
                            <Field label="Identifiers on package"><input type="text" value={s.identifiersOnPackage} onChange={setShipper(i, 'identifiersOnPackage')} className={CONTROL} placeholder="Marks & numbers" /></Field>
                            <Field label="Description of goods" className="md:col-span-3">
                              <textarea value={s.descriptionOfGoods} onChange={setShipper(i, 'descriptionOfGoods')} rows={2} className={CONTROL} placeholder="Describe the goods" />
                            </Field>
                          </div>
                        </Sub>
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
          <datalist id="cc-packages">{PACKAGE_TYPES.map(p => <option key={p} value={p} />)}</datalist>
          <datalist id="cc-countries">{['China', 'India', 'Vietnam', 'Thailand', 'Bangladesh', 'Indonesia', 'Malaysia', 'Turkey', 'United Arab Emirates', 'United States'].map(c => <option key={c} value={c} />)}</datalist>
        </Section>

        {/* 3. Goods */}
        <Section step="3" title="Goods in this container" text="Pick the order items being loaded. At least one item is required."
          aside={selectedOrders.length > 0 && (
            <span className={`rounded-full px-3 py-1 text-xs font-bold text-white ${BRAND}`}>{selectedOrders.length} selected</span>
          )}>
          <div className="relative mb-3">
            <span className="pointer-events-none absolute inset-y-0 left-3 flex items-center text-gray-400"><Icon name="search" /></span>
            <input type="text" value={searchTerm} onChange={(e) => setSearchTerm(e.target.value)} placeholder="Search customer, order number or product…" className={`${CONTROL} h-10 pl-9`} />
          </div>
          <div className="max-h-80 space-y-2 overflow-y-auto rounded-xl bg-gray-50 p-3">
            {ordersLoading && availableOrders.length === 0 ? (
              Array.from({ length: 3 }).map((_, k) => <div key={k} className="h-16 animate-pulse rounded-lg bg-white" />)
            ) : availableOrders.length === 0 ? (
              <p className="py-6 text-center text-sm text-gray-500">No orders are waiting to be loaded{searchTerm ? ' for this search' : ''}.</p>
            ) : availableOrders.map(order => {
              const items = (order.items || []).filter(it => it.productId?._id)
              const picked = items.filter(it => isSelected(order, it)).length
              const all = items.length > 0 && picked === items.length
              return (
                <div key={order._id} className={`rounded-lg border bg-white p-3 transition ${picked ? 'border-orange-200 ring-1 ring-orange-100' : 'border-gray-200'}`}>
                  <div className="flex items-center gap-3">
                    <input type="checkbox" checked={all} ref={el => { if (el) el.indeterminate = picked > 0 && !all }}
                      onChange={() => toggleWholeOrder(order)} aria-label={`Select all items in order ${order.orderNumber}`}
                      className="h-4 w-4 rounded border-gray-300 text-[#F41703] focus:ring-[#F41703]" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-gray-900">{[order.userId?.firstName, order.userId?.lastName].filter(Boolean).join(' ') || 'Customer'}</p>
                      <p className="text-xs text-gray-500">Order <span className="font-mono">#{order.orderNumber}</span> · {items.length} item{items.length === 1 ? '' : 's'}</p>
                    </div>
                    <span className="rounded-full bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-700 ring-1 ring-sky-100">{order.status}</span>
                  </div>
                  <div className="mt-2 grid gap-1.5 pl-7 sm:grid-cols-2">
                    {items.map((item, idx) => {
                      const on = isSelected(order, item)
                      return (
                        <label key={idx} className={`flex cursor-pointer items-center gap-2.5 rounded-lg border px-2.5 py-2 text-sm transition ${on ? 'border-orange-200 bg-orange-50/60' : 'border-gray-100 hover:bg-gray-50'}`}>
                          <input type="checkbox" checked={on} onChange={() => handleOrderToggle(order, item)} className="h-4 w-4 rounded border-gray-300 text-[#F41703] focus:ring-[#F41703]" />
                          <span className="min-w-0 flex-1 truncate font-medium text-gray-800">{item.productId?.productName}</span>
                          <span className="text-xs text-gray-500">Qty {item.quantity}</span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              )
            })}
          </div>
        </Section>
      </form>
    </Modal>
  )
}

export default CreateContainerModal
