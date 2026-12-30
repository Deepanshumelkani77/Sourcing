import React, { useEffect } from 'react'
import { apiError, updateSupplierProfile } from '../../../services/supplierPortalApi'
import { addressTypeLabel, ADDRESS_TYPES, CHINA_PROVINCES, FACILITY_TYPES, MARKET_SUGGESTIONS, SUPPLIER_TYPES, toOptions } from '../../../utils/supplierOptions'
import { COUNTRIES } from '../../../components/auth/authShared'
import { Button, Card, Field, ICONS, Icon, Input, Select, TagInput, cx, toast, useForm } from './ui'
import { tx, countryText } from '../../../utils/portalText'
import AddressMapPicker from './AddressMapPicker'
import PhoneInput, { isValidPhone } from './PhoneInput'
import VisitingCardField, { LETTER_TEXT } from './VisitingCardField'
import BusinessLicenceField from './BusinessLicenceField'
import CompanyCertifications from './CompanyCertifications'

const COUNTRY_NAMES = ['China', ...COUNTRIES.map((c) => c.name).filter((n) => n !== 'China')]
const countryOptions = () => COUNTRY_NAMES.map((name) => ({ value: name, label: countryText(name) }))
const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

const blankContact = () => ({ name: '', nameChinese: '', visitingCard: null, authorizationLetter: null, designation: '', phone: '', whatsapp: '', email: '', wechatId: '', isPrimary: false })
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
  registrationNumber: s.business?.registrationNumber || '',
  unifiedSocialCreditCode: s.business?.unifiedSocialCreditCode || '',
  facilityType: s.business?.facilityType || '',
  facilityTypeOther: s.business?.facilityTypeOther || '',
  exportMarkets: s.business?.exportMarkets || [],
  certifications: s.business?.certifications || [],
  exportExperienceYears: s.business?.exportExperienceYears === null || s.business?.exportExperienceYears === undefined ? '' : String(s.business.exportExperienceYears),
  // Start with one empty primary contact so there is something to fill in
  contacts: s.contacts?.length ? s.contacts.map((c) => ({ ...blankContact(), ...c })) : [{ ...blankContact(), isPrimary: true }],
  addresses: (s.addresses || []).map((a) => ({ ...blankAddress(), ...a }))
})

// The page is filled in one part at a time
// Sidebar names of the page that follows each one
const NEXT_PAGE = { company: 'Company certificates', certificates: 'Contact / authorized person', contacts: 'Other locations' }

const STEPS = [
  { key: 'company', title: 'Company information' },
  { key: 'certificates', title: 'Company certificates' },
  { key: 'contacts', title: 'Contact / authorized person' },
  { key: 'locations', title: 'Factory & other locations' }
]
const STEP_KEYS = { certificates: ['certifications'], contacts: ['contacts'], locations: ['addresses'] }
const OTHER_STEP_KEYS = Object.values(STEP_KEYS).flat()
const keysOf = (step, values) => STEP_KEYS[step] || Object.keys(values).filter((k) => !OTHER_STEP_KEYS.includes(k))
const pickKeys = (obj, keys) => JSON.stringify(keys.map((k) => obj[k]))

const ProvinceField = ({ country, value, onChange, disabled }) =>
  country === 'China' ? (
    <Select value={value} onChange={(e) => onChange(e.target.value)} placeholder={tx('Select province')} options={CHINA_PROVINCES} disabled={disabled} />
  ) : (
    <Input value={value} onChange={(e) => onChange(e.target.value)} placeholder={tx('State / province')} disabled={disabled} />
  )

// part: which of the three sidebar sections is open (company, contacts or locations)
const CompanySection = ({ profile, onProfileChange, onDirtyChange, setupNext, goTo, reload, part = 'company' }) => {
  const { supplier, locked } = profile
  const form = useForm(fromSupplier(supplier))
  const { values: v, set } = form
  const [saving, setSaving] = React.useState(false)
  const step = Math.max(0, STEPS.findIndex((s) => s.key === part))
  const current = STEPS[step]
  const stepDirty = (key) => pickKeys(v, keysOf(key, v)) !== pickKeys(form.saved, keysOf(key, v))
  const isLocked = (field) => !!locked?.fields?.includes(field)
  const bizLocked = (k) => !!locked?.business?.includes(k)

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

  // Returns an error message for the step, or '' when it can be saved
  const validate = (key) => {
    if (key === 'company') {
      if (!v.companyName.trim()) return 'Company name is required'
      if (!isLocked('companyNameChinese') && !v.companyNameChinese.trim()) return 'Please enter your company name in Chinese'
      if (v.supplierType === 'other' && !isLocked('supplierType') && !v.supplierTypeOther.trim()) return 'Please describe your business type'
      if (!bizLocked('unifiedSocialCreditCode') && !v.unifiedSocialCreditCode) return 'Please enter your Unified Social Credit Code'
      if (v.unifiedSocialCreditCode && !bizLocked('unifiedSocialCreditCode') && v.unifiedSocialCreditCode.length !== 18) return 'Unified Social Credit Code must be 18 characters'
      if (!bizLocked('registrationNumber') && !v.registrationNumber.trim()) return 'Please enter your company registration number'
      if (v.facilityType === 'other' && !v.facilityTypeOther.trim()) return 'Please describe your facility type'
      const exp = v.exportExperienceYears === '' ? '' : Number(v.exportExperienceYears)
      if (exp !== '' && (Number.isNaN(exp) || exp < 0 || exp > 100)) return 'Please enter valid years of export experience'
      if (!v.city.trim()) return 'Please enter your city'
      if (!v.address.trim()) return 'Please enter your company registered address'
      return ''
    }
    if (key === 'contacts') {
      const contacts = v.contacts.filter((c) => c.name.trim())
      if (!contacts.length) return 'Add at least one contact person with a name'
      const primary = contacts.find((c) => c.isPrimary) || contacts[0]
      if (!primary.email.trim() || !primary.phone) return `Please add an email and phone number for ${primary.name}, your primary contact`
      const badEmail = contacts.find((c) => c.email && !EMAIL_RX.test(c.email.trim()))
      if (badEmail) return `Please check the email address for ${badEmail.name}`
      const badPhone = contacts.find((c) => !isValidPhone(c.phone) || !isValidPhone(c.whatsapp))
      if (badPhone) return `Please check the phone or WhatsApp number for ${badPhone.name} (6–15 digits)`
      return ''
    }
    const addresses = v.addresses.filter((a) => a.address.trim() || a.city.trim())
    if (addresses.some((a) => a.type === 'other' && !String(a.typeOther || '').trim())) return 'Please specify the type for each location marked Other'
    return ''
  }

  const payloadFor = (key) => {
    if (key === 'certificates') return bizLocked('certifications') ? {} : { business: { certifications: v.certifications } }
    if (key === 'contacts') {
      const contacts = v.contacts.filter((c) => c.name.trim())
      if (contacts.length && !contacts.some((c) => c.isPrimary)) contacts[0] = { ...contacts[0], isPrimary: true }
      return { contacts }
    }
    if (key === 'locations') {
      const addresses = v.addresses.filter((a) => a.address.trim() || a.city.trim())
      return { addresses: addresses.map((a) => ({ ...a, typeOther: a.type === 'other' ? String(a.typeOther || '').trim() : '' })) }
    }
    const exp = v.exportExperienceYears === '' ? '' : Number(v.exportExperienceYears)
    const { registrationNumber, unifiedSocialCreditCode, facilityType, facilityTypeOther, exportExperienceYears, exportMarkets, certifications, contacts, addresses, ...rest } = v
    const payload = { ...rest, supplierTypeOther: v.supplierType === 'other' ? v.supplierTypeOther.trim() : '' }
    LOCKED_KEYS.forEach((k) => isLocked(k) && delete payload[k])
    // Stored with the business registration details; the server merges it into them
    const business = {
      registrationNumber: registrationNumber.trim(), unifiedSocialCreditCode,
      facilityType, facilityTypeOther: facilityType === 'other' ? facilityTypeOther.trim() : '', exportExperienceYears: exp,
      exportMarkets
    }
    Object.keys(business).forEach((k) => bizLocked(k) && delete business[k])
    payload.business = business
    return payload
  }

  // Saves the current step if it changed. Resolves to the latest profile data, or null if it could not be saved.
  const saveStep = async (key = current.key) => {
    if (!stepDirty(key)) return profile
    const error = validate(key)
    if (error) {
      toast(error, 'error')
      return null
    }
    setSaving(true)
    try {
      const res = await updateSupplierProfile(payloadFor(key))
      onProfileChange(res.data)
      // Only this step was saved; keep what is typed in the other steps
      const fresh = fromSupplier(res.data.supplier)
      const keys = keysOf(key, fresh)
      const pick = (src) => Object.fromEntries(keys.map((k) => [k, src[k]]))
      const typed = v
      form.commit({ ...form.saved, ...pick(fresh) })
      form.setValues({ ...typed, ...pick(fresh) })
      toast(`${STEPS.find((s) => s.key === key).title} saved`)
      return res.data
    } catch (err) {
      toast(apiError(err, 'Could not save your changes'), 'error')
      return null
    } finally {
      setSaving(false)
    }
  }

  // Back saves what changed, then opens the previous section
  const goBack = async () => {
    if (saving || step === 0) return
    const ok = await saveStep()
    if (ok) goTo(STEPS[step - 1].key, { force: true })
  }

  // Save & next: this part must be complete. During setup this also unlocks the next sidebar item.
  const goNext = async () => {
    if (saving) return
    const error = validate(current.key)
    if (error) return toast(error, 'error')
    const data = await saveStep()
    if (!data) return
    if (setupNext) {
      const need = current.key === 'company' ? ['company'] : current.key === 'contacts' ? ['contact'] : []
      const missing = (data.completion?.sections || []).filter((s) => need.includes(s.key) && !s.complete).flatMap((s) => s.missing)
      if (missing.length) return toast(`Still needed: ${missing.join(', ')}`, 'error')
      return setupNext.go()
    }
    if (step < STEPS.length - 1) goTo(STEPS[step + 1].key, { force: true })
  }

  const isLast = step === STEPS.length - 1
  const thisDirty = stepDirty(current.key)

  return (
    <div className="space-y-6">
      {current.key === 'company' && (
      <Card title={tx('Company information')} subtitle={tx('Your legal company name and main business location.')}>
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={tx('Company name (English)')} required locked={isLocked('companyName')}>
            <Input value={v.companyName} onChange={(e) => set('companyName', e.target.value)} disabled={isLocked('companyName')} maxLength={200} />
          </Field>
          <Field label={tx('Company name (Chinese)')} required locked={isLocked('companyNameChinese')} hint={tx('As shown on your business licence')}>
            <Input value={v.companyNameChinese} onChange={(e) => set('companyNameChinese', e.target.value)} disabled={isLocked('companyNameChinese')} placeholder="例如：浙江某某机械有限公司" />
          </Field>
          <Field label={tx('Business type')} required locked={isLocked('supplierType')}>
            <Select value={v.supplierType} onChange={(e) => set('supplierType', e.target.value)} options={toOptions(SUPPLIER_TYPES)} disabled={isLocked('supplierType')} />
          </Field>
          {v.supplierType === 'other' && (
            <Field label={tx('Describe your business type')} required locked={isLocked('supplierType')} hint={tx('e.g. OEM assembler, sourcing office, distributor')}>
              <Input value={v.supplierTypeOther} onChange={(e) => set('supplierTypeOther', e.target.value)} disabled={isLocked('supplierType')} maxLength={100} placeholder={tx('Tell us what kind of business you are')} />
            </Field>
          )}
          <Field label={tx('Unified Social Credit Code')} required locked={bizLocked('unifiedSocialCreditCode')} hint={tx('18-character code on Chinese business licences (统一社会信用代码)')}>
            <Input
              value={v.unifiedSocialCreditCode}
              onChange={(e) => set('unifiedSocialCreditCode', e.target.value.toUpperCase().replace(/\s/g, ''))}
              disabled={bizLocked('unifiedSocialCreditCode')}
              maxLength={18}
              className="font-mono"
            />
          </Field>
          <Field label={tx('Company registration number')} required locked={bizLocked('registrationNumber')} hint={tx('Business licence or company registration number')}>
            <Input value={v.registrationNumber} onChange={(e) => set('registrationNumber', e.target.value)} disabled={bizLocked('registrationNumber')} maxLength={60} />
          </Field>
          <Field label={tx('Business licence')}>
            <BusinessLicenceField compact documentNumber={v.unifiedSocialCreditCode || v.registrationNumber} onChanged={reload} />
          </Field>
          <Field label={tx('Facility type')}>
            <Select value={v.facilityType} onChange={(e) => form.setValues((s) => ({ ...s, facilityType: e.target.value, facilityTypeOther: e.target.value === 'other' ? s.facilityTypeOther : '' }))} placeholder={tx('Select')} options={toOptions(FACILITY_TYPES)} />
          </Field>
          {v.facilityType === 'other' && (
            <Field label={tx('Specify facility type')} required>
              <Input value={v.facilityTypeOther} onChange={(e) => set('facilityTypeOther', e.target.value)} maxLength={100} placeholder={tx('e.g. Shared workshop, home workshop')} />
            </Field>
          )}
          <Field label={tx('Years of export experience')}>
            <Input type="number" inputMode="numeric" min={0} max={100} value={v.exportExperienceYears} onChange={(e) => set('exportExperienceYears', e.target.value)} />
          </Field>
          <Field label={tx('Website')}>
            <Input value={v.website} onChange={(e) => set('website', e.target.value)} placeholder="www.example.com" inputMode="url" />
          </Field>
          <Field label={tx('Markets you export to')} className="sm:col-span-2 lg:col-span-3" hint={tx('Pick from the popular list, or type any country or region and click Add. You can add as many as you need.')}>
            <TagInput value={v.exportMarkets} onChange={(val) => set('exportMarkets', val)} suggestions={MARKET_SUGGESTIONS} placeholder={tx('Type a country or region, e.g. India')} />
          </Field>
          <Field label={tx('Company registered address')} required className="sm:col-span-2 lg:col-span-3">
            <Input value={v.address} onChange={(e) => set('address', e.target.value)} placeholder={tx('Type the address, or search / click on the map below')} />
            <div className="mt-2">
              <AddressMapPicker inline latitude={v.latitude} longitude={v.longitude} country={v.country} onPick={pickMain}
                onClear={() => form.setValues((s) => ({ ...s, latitude: null, longitude: null }))} />
            </div>
          </Field>
          <Field label={tx('Country')} required>
            <Select value={v.country} onChange={(e) => form.setValues((s) => ({ ...s, country: e.target.value, province: '' }))} options={countryOptions()} />
          </Field>
          <Field label={tx('Province / state')}>
            <ProvinceField country={v.country} value={v.province} onChange={(val) => set('province', val)} />
          </Field>
          <Field label={tx('City')} required>
            <Input value={v.city} onChange={(e) => set('city', e.target.value)} placeholder={tx('e.g. Ningbo')} />
          </Field>
        </div>
        {locked && (
          <p className="mt-5 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
            <Icon d={ICONS.lock} className="h-4 w-4" />
            {tx('Your company is verified, so locked details can only be changed by our team. Contact us if they need updating.')}
          </p>
        )}
      </Card>
      )}

      {current.key === 'certificates' && (
      <Card title={tx('Company certificates')} subtitle={tx('Certifications your company holds. Buyers trust suppliers who show them.')}>
        <CompanyCertifications value={v.certifications} onChange={(val) => set('certifications', val)} disabled={bizLocked('certifications')} />
      </Card>
      )}

      {current.key === 'contacts' && (
      <Card
        title={tx('Contact / authorized person')}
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
                <Field label={tx('Full name (Chinese)')}><Input value={c.nameChinese || ''} onChange={(e) => updateList('contacts', i, { nameChinese: e.target.value })} placeholder="例如：李伟" maxLength={100} /></Field>
                <Field label={tx('Job title')}><Input value={c.designation} onChange={(e) => updateList('contacts', i, { designation: e.target.value })} placeholder={tx('e.g. Sales Manager')} /></Field>
                <Field label={tx('Email')} required={c.isPrimary}><Input type="email" value={c.email} onChange={(e) => updateList('contacts', i, { email: e.target.value })} /></Field>
                <Field label={tx('Phone')} required={c.isPrimary}>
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
                <Field label={tx('Visiting card')}>
                  <VisitingCardField value={c.visitingCard} onChange={(card) => updateList('contacts', i, { visitingCard: card })} />
                </Field>
                <Field label={tx('Authorization letter')} tip={{ title: 'Authorization letter', text: 'A letter on company letterhead, signed and stamped, confirming this person may act and sign on behalf of the company.' }}>
                  <VisitingCardField value={c.authorizationLetter} text={LETTER_TEXT} onChange={(file) => updateList('contacts', i, { authorizationLetter: file })} />
                </Field>
              </div>
            </div>
          ))}
        </div>
      </Card>
      )}

      {current.key === 'locations' && (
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
                  <Field label={tx('Province / state')}><ProvinceField country={a.country} value={a.province} onChange={(val) => updateList('addresses', i, { province: val })} /></Field>
                  <Field label={tx('City')}><Input value={a.city} onChange={(e) => updateList('addresses', i, { city: e.target.value })} /></Field>
                  <Field label={tx('Postal code')}><Input value={a.postalCode} onChange={(e) => updateList('addresses', i, { postalCode: e.target.value })} /></Field>
                  <Field label={tx('Address')} className="sm:col-span-2 lg:col-span-3">
                    <Input value={a.address} onChange={(e) => updateList('addresses', i, { address: e.target.value })} placeholder={tx('Type the address, or search / click on the map below')} />
                    <div className="mt-2">
                      <AddressMapPicker inline latitude={a.latitude} longitude={a.longitude} country={a.country} onPick={(picked) => pickLocation(i, picked)}
                        onClear={() => form.setValues((s) => ({ ...s, addresses: s.addresses.map((x, j) => (j === i ? { ...x, latitude: null, longitude: null } : x)) }))} />
                    </div>
                  </Field>
                </div>
              </div>
            ))}
          </div>
        )}
      </Card>
      )}

      <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          {step > 0 && <Button variant="secondary" onClick={goBack} disabled={saving}>← {tx('Back')}</Button>}
          <p className="flex items-center gap-2 text-sm text-gray-500">
            {thisDirty ? (
              <><span className="h-2 w-2 rounded-full bg-amber-500" />{tx('Unsaved changes')}</>
            ) : (
              <span>{tx('Step {{n}} of {{total}}', { n: step + 1, total: STEPS.length })}</span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {thisDirty && <Button variant="ghost" onClick={form.reset} disabled={saving}>{tx('Discard')}</Button>}
          {setupNext ? (
            <Button loading={saving} onClick={goNext} className="sm:min-w-[170px]">{tx('Save & next: {{section}}', { section: tx(setupNext.label) })} →</Button>
          ) : !isLast ? (
            <Button loading={saving} onClick={goNext} className="sm:min-w-[170px]">{tx('Save & next: {{section}}', { section: tx(NEXT_PAGE[current.key]) })} →</Button>
          ) : (
            <Button icon="check" loading={saving} onClick={() => saveStep()} disabled={!thisDirty}>{thisDirty ? tx('Save changes') : tx('All changes saved')}</Button>
          )}
        </div>
      </div>
    </div>
  )
}

const LOCKED_KEYS = ['companyName', 'companyNameChinese', 'supplierType', 'supplierTypeOther']

export default CompanySection
