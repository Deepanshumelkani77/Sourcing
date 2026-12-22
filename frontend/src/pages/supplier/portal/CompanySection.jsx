import React, { useEffect } from 'react'
import { apiError, updateSupplierProfile } from '../../../services/supplierPortalApi'
import { addressTypeLabel, ADDRESS_TYPES, CHINA_PROVINCES, SUPPLIER_TYPES, toOptions } from '../../../utils/supplierOptions'
import { COUNTRIES } from '../../../components/auth/authShared'
import { Button, Card, Field, ICONS, Icon, Input, SaveBar, Select, cx, toast, useForm } from './ui'
import { tx, countryText } from '../../../utils/portalText'
import AddressMapPicker from './AddressMapPicker'
import PhoneInput, { isValidPhone } from './PhoneInput'

const COUNTRY_NAMES = ['China', ...COUNTRIES.map((c) => c.name).filter((n) => n !== 'China')]
const countryOptions = () => COUNTRY_NAMES.map((name) => ({ value: name, label: countryText(name) }))
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const blankContact = () => ({ name: '', designation: '', phone: '', whatsapp: '', email: '', wechatId: '', isPrimary: false })
const blankAddress = () => ({ type: 'factory', typeOther: '', label: '', address: '', city: '', province: '', country: 'China', postalCode: '', latitude: null, longitude: null, isPrimary: false })

// Fields filled from the map: only the ones the lookup found, so nothing typed is blanked
const fromMap = (picked, keys) => {
  const out = {}
  keys.forEach((k) => {
    if (picked[k] !== undefined && picked[k] !== null && picked[k] !== '') out[k] = picked[k]
  })
  return out
}
const MAIN_MAP_KEYS = ['address', 'city', 'province', 'country', 'latitude', 'longitude']
const LOCATION_MAP_KEYS = [...MAIN_MAP_KEYS, 'postalCode']

const fromSupplier = (s) => ({
  companyName: s.companyName || '',
  companyNameChinese: s.companyNameChinese || '',
  supplierType: s.supplierType || 'manufacturer',
  supplierTypeOther: s.supplierTypeOther || '',
  country: s.country || 'China',
  province: s.province || '',
  city: s.city || '',
  address: s.address || '',
  latitude: s.latitude ?? null,
  longitude: s.longitude ?? null,
  website: s.website || '',
  contacts: (s.contacts || []).map((c) => ({ ...blankContact(), ...c })),
  addresses: (s.addresses || []).map((a) => ({ ...blankAddress(), ...a }))
})

const ProvinceField = ({ country, value, onChange, disabled }) =>
  country === 'China' ? (
    <Select value={value} onChange={(e) => onChange(e.target.value)} placeholder={tx('Select province')} options={CHINA_PROVINCES} disabled={disabled} />
  ) : (
    <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={tx('State / province')} disabled={disabled} />
  )

const CompanySection = ({ profile, onProfileChange, onDirtyChange }) => {
  const { supplier, locked } = profile
  const form = useForm(fromSupplier(supplier))
  const { values: v, set } = form
  const [saving, setSaving] = React.useState(false)
  const isLocked = (field) => !!locked?.fields?.includes(field)

  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange])

  const updateList = (key, index, patch) => set(key, v[key].map((item, i) => (i === index ? { ...item, ...patch } : item)))
  // Map picks use the latest form state (the map may stay open while other fields change)
  const pickMain = (picked) => form.setValues((s) => ({ ...s, ...fromMap(picked, MAIN_MAP_KEYS) }))
  const pickLocation = (index, picked) =>
    form.setValues((s) => ({ ...s, addresses: s.addresses.map((a, i) => (i === index ? { ...a, ...fromMap(picked, LOCATION_MAP_KEYS) } : a)) }))
  // WhatsApp ticked as "same as phone" keeps following the phone number
  const setContactPhone = (index, phone) =>
    form.setValues((s) => ({
      ...s,
      contacts: s.contacts.map((c, i) => (i === index ? { ...c, phone, ...(c.whatsapp && c.whatsapp === c.phone ? { whatsapp: phone } : {}) } : c))
    }))
  const setPrimary = (key, index) => set(key, v[key].map((item, i) => ({ ...item, isPrimary: i === index })))
  const removeItem = (key, index) => {
    const next = v[key].filter((_, i) => i !== index)
    if (next.length && !next.some((x) => x.isPrimary)) next[0] = { ...next[0], isPrimary: true }
    set(key, next)
  }

  const save = async () => {
    const contacts = v.contacts.filter((c) => c.name.trim())
    if (!v.companyName.trim()) return toast('Company name is required', 'error')
    if (v.supplierType === 'other' && !isLocked('supplierType') && !v.supplierTypeOther.trim()) return toast('Please describe your business type', 'error')
    if (!contacts.length) return toast('Add at least one contact person with a name', 'error')
    const badEmail = contacts.find((c) => c.email && !EMAIL_RX.test(c.email.trim()))
    if (badEmail) return toast(`Please check the email address for ${badEmail.name}`, 'error')
    const badPhone = contacts.find((c) => !isValidPhone(c.phone) || !isValidPhone(c.whatsapp))
    if (badPhone) return toast(`Please check the phone or WhatsApp number for ${badPhone.name} (6–15 digits)`, 'error')

    const addresses = v.addresses.filter((a) => a.address.trim() || a.city.trim())
    if (addresses.some((a) => a.type === 'other' && !String(a.typeOther || '').trim())) return toast('Please specify the type for each location marked Other', 'error')
    const payload = { ...v, supplierTypeOther: v.supplierType === 'other' ? v.supplierTypeOther.trim() : '', contacts, addresses: addresses.map((a) => ({ ...a, typeOther: a.type === 'other' ? String(a.typeOther || '').trim() : '' })) }
    LOCKED_KEYS.forEach((k) => isLocked(k) && delete payload[k])

    setSaving(true)
    try {
      const res = await updateSupplierProfile(payload)
      onProfileChange(res.data)
      form.commit(fromSupplier(res.data.supplier))
      toast('Company details saved')
    } catch (err) {
      toast(apiError(err, 'Could not save your changes'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card title={tx('Company information')} subtitle={tx('Your legal company name and main business location.')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tx('Company name (English)')} required locked={isLocked('companyName')} className="sm:col-span-2">
            <Input value={v.companyName} onChange={(e) => set('companyName', e.target.value)} disabled={isLocked('companyName')} maxLength={200} />
          </Field>
          <Field label={tx('Company name (Chinese)')} locked={isLocked('companyNameChinese')} hint={tx('As shown on your business licence, if applicable')}>
            <Input value={v.companyNameChinese} onChange={(e) => set('companyNameChinese', e.target.value)} disabled={isLocked('companyNameChinese')} placeholder="例如：浙江某某机械有限公司" />
          </Field>
          <Field label={tx('Business type')} required locked={isLocked('supplierType')}>
            <Select value={v.supplierType} onChange={(e) => set('supplierType', e.target.value)} options={toOptions(SUPPLIER_TYPES)} disabled={isLocked('supplierType')} />
          </Field>
          {v.supplierType === 'other' && (
            <Field label={tx('Describe your business type')} required locked={isLocked('supplierType')} className="sm:col-span-2" hint={tx('e.g. OEM assembler, sourcing office, distributor')}>
              <Input value={v.supplierTypeOther} onChange={(e) => set('supplierTypeOther', e.target.value)} disabled={isLocked('supplierType')} maxLength={100} placeholder={tx('Tell us what kind of business you are')} />
            </Field>
          )}
          <Field label={tx('Country')} required>
            <Select value={v.country} onChange={(e) => form.setValues((s) => ({ ...s, country: e.target.value, province: '' }))} options={countryOptions()} />
          </Field>
          <Field label={tx('Province / state')}>
            <ProvinceField country={v.country} value={v.province} onChange={(val) => set('province', val)} />
          </Field>
          <Field label={tx('City')} required>
            <Input value={v.city} onChange={(e) => set('city', e.target.value)} placeholder={tx('e.g. Ningbo')} />
          </Field>
          <Field label={tx('Website')} hint={tx('Company website or online store')}>
            <Input value={v.website} onChange={(e) => set('website', e.target.value)} placeholder="www.example.com" inputMode="url" />
          </Field>
          <Field label={tx('Company address')} required className="sm:col-span-2">
            <Input value={v.address} onChange={(e) => set('address', e.target.value)} placeholder={tx('Street, district, building')} />
            <div className="mt-2">
              <AddressMapPicker latitude={v.latitude} longitude={v.longitude} country={v.country} onPick={pickMain}
                onClear={() => form.setValues((s) => ({ ...s, latitude: null, longitude: null }))} />
            </div>
          </Field>
        </div>
        {locked && (
          <p className="mt-5 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
            <Icon d={ICONS.lock} className="h-4 w-4" />
            {tx('Your company is verified, so locked details can only be changed by our team. Contact us if they need updating.')}
          </p>
        )}
      </Card>

      <Card
        title={tx('Contact people')}
        subtitle={tx('Who our sourcing team should talk to. The primary contact receives all requests.')}
        actions={<Button variant="secondary" size="sm" icon="plus" onClick={() => set('contacts', [...v.contacts, { ...blankContact(), isPrimary: !v.contacts.length }])}>{tx('Add contact')}</Button>}
      >
        {v.contacts.length === 0 && <p className="text-sm text-gray-500">{tx('No contacts yet. Add at least one.')}</p>}
        <div className="space-y-4">
          {v.contacts.map((c, i) => (
            <div key={c._id || `new-${i}`} className={cx('rounded-xl border p-4', c.isPrimary ? 'border-red-200 bg-red-50/40' : 'border-gray-200')}>
              <div className="mb-3 flex items-center justify-between gap-2">
                <p className="text-sm font-semibold text-gray-800">
                  {c.name || tx('Contact {{n}}', { n: i + 1 })}
                  {c.isPrimary && <span className="ml-2 rounded bg-[#F41703] px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-white">{tx('Primary')}</span>}
                </p>
                <div className="flex gap-1">
                  {!c.isPrimary && <Button variant="ghost" size="sm" onClick={() => setPrimary('contacts', i)}>{tx('Make primary')}</Button>}
                  {v.contacts.length > 1 && <Button variant="ghost" size="sm" icon="trash" onClick={() => removeItem('contacts', i)} aria-label={tx('Remove {{name}}', { name: c.name || tx('contact') })} />}
                </div>
              </div>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <Field label={tx('Full name')} required><Input value={c.name} onChange={(e) => updateList('contacts', i, { name: e.target.value })} /></Field>
                <Field label={tx('Job title')}><Input value={c.designation} onChange={(e) => updateList('contacts', i, { designation: e.target.value })} placeholder={tx('e.g. Sales Manager')} /></Field>
                <Field label={tx('Email')}><Input type="email" value={c.email} onChange={(e) => updateList('contacts', i, { email: e.target.value })} /></Field>
                <Field label={tx('Phone')}>
                  <PhoneInput value={c.phone} onChange={(val) => setContactPhone(i, val)} placeholder={tx('Phone number')} ariaLabel={tx('Phone')} />
                </Field>
                <Field label={tx('WeChat ID')}><Input value={c.wechatId} onChange={(e) => updateList('contacts', i, { wechatId: e.target.value })} /></Field>
                <Field label="WhatsApp">
                  {(() => {
                    const same = !!c.phone && c.whatsapp === c.phone
                    return (
                      <>
                        <PhoneInput key={same ? 'same' : 'own'} value={c.whatsapp} disabled={same} onChange={(val) => updateList('contacts', i, { whatsapp: val })} placeholder={tx('WhatsApp number')} ariaLabel="WhatsApp" />
                        <label className={cx('mt-1.5 inline-flex items-center gap-2 text-xs', c.phone ? 'cursor-pointer text-gray-600' : 'cursor-not-allowed text-gray-400')}>
                          <input type="checkbox" className="h-3.5 w-3.5 rounded border-gray-300 accent-[#F41703]" checked={same} disabled={!c.phone}
                            onChange={(e) => updateList('contacts', i, { whatsapp: e.target.checked ? c.phone : '' })} />
                          {tx('Same as phone number')}
                        </label>
                      </>
                    )
                  })()}
                </Field>
              </div>
            </div>
          ))}
        </div>
      </Card>

      <Card
        title={tx('Factory & other locations')}
        subtitle={tx('Add your factory, warehouse or showroom if they differ from the company address.')}
        actions={<Button variant="secondary" size="sm" icon="plus" onClick={() => set('addresses', [...v.addresses, { ...blankAddress(), isPrimary: !v.addresses.length }])}>{tx('Add location')}</Button>}
      >
        {v.addresses.length === 0 ? (
          <p className="text-sm text-gray-500">{tx('No additional locations added.')}</p>
        ) : (
          <div className="space-y-4">
            {v.addresses.map((a, i) => (
              <div key={a._id || `new-${i}`} className="rounded-xl border border-gray-200 p-4">
                <div className="mb-3 flex items-center justify-between">
                  <p className="text-sm font-semibold text-gray-800">{addressTypeLabel(a, tx)}{a.label ? ` – ${a.label}` : ''}</p>
                  <Button variant="ghost" size="sm" icon="trash" onClick={() => removeItem('addresses', i)} aria-label={tx('Remove location')} />
                </div>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  <Field label={tx('Type')}><Select value={a.type} onChange={(e) => updateList('addresses', i, { type: e.target.value, ...(e.target.value !== 'other' && { typeOther: '' }) })} options={toOptions(ADDRESS_TYPES)} /></Field>
                  {a.type === 'other' && (
                    <Field label={tx('Specify location type')} required>
                      <Input value={a.typeOther || ''} onChange={(e) => updateList('addresses', i, { typeOther: e.target.value })} maxLength={100} placeholder={tx('e.g. R&D centre, sample room')} />
                    </Field>
                  )}
                  <Field label={tx('Label')}><Input value={a.label} onChange={(e) => updateList('addresses', i, { label: e.target.value })} placeholder={tx('e.g. Plant 2')} /></Field>
                  <Field label={tx('Country')}><Select value={a.country} onChange={(e) => updateList('addresses', i, { country: e.target.value, province: '' })} options={countryOptions()} /></Field>
                  <Field label={tx('Address')} className="sm:col-span-2 lg:col-span-3">
                    <Input value={a.address} onChange={(e) => updateList('addresses', i, { address: e.target.value })} placeholder={tx('Street, district, building')} />
                    <div className="mt-2">
                      <AddressMapPicker latitude={a.latitude} longitude={a.longitude} country={a.country} onPick={(picked) => pickLocation(i, picked)}
                        onClear={() => form.setValues((s) => ({ ...s, addresses: s.addresses.map((x, j) => (j === i ? { ...x, latitude: null, longitude: null } : x)) }))} />
                    </div>
                  </Field>
                  <Field label={tx('Province / state')}><ProvinceField country={a.country} value={a.province} onChange={(val) => updateList('addresses', i, { province: val })} /></Field>
                  <Field label={tx('City')}><Input value={a.city} onChange={(e) => updateList('addresses', i, { city: e.target.value })} /></Field>
                  <Field label={tx('Postal code')}><Input value={a.postalCode} onChange={(e) => updateList('addresses', i, { postalCode: e.target.value })} /></Field>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>

      <SaveBar dirty={form.dirty} saving={saving} onSave={save} onReset={form.reset} />
    </div>
  )
}

const LOCKED_KEYS = ['companyName', 'companyNameChinese', 'supplierType', 'supplierTypeOther']

export default CompanySection
