import React, { useEffect, useState } from 'react'
import { apiError, updateSupplierProfile } from '../../../services/supplierPortalApi'
import { CERTIFICATION_SUGGESTIONS, EMPLOYEE_RANGES, FACILITY_TYPES, MARKET_SUGGESTIONS, toOptions } from '../../../utils/supplierOptions'
import { Card, Field, ICONS, Icon, Input, SaveBar, Select, TagInput, toast, useForm } from './ui'
import { tx } from '../../../utils/portalText'

const numOrEmpty = (n) => (n === null || n === undefined ? '' : String(n))

const fromSupplier = (s) => {
  const b = s.business || {}
  return {
    registeredNameEnglish: b.registeredNameEnglish || '',
    registeredNameChinese: b.registeredNameChinese || '',
    unifiedSocialCreditCode: b.unifiedSocialCreditCode || '',
    registrationNumber: b.registrationNumber || '',
    registeredCapital: b.registeredCapital || '',
    yearEstablished: numOrEmpty(b.yearEstablished),
    facilityType: b.facilityType || '',
    facilityTypeOther: b.facilityTypeOther || '',
    employeeCount: b.employeeCount || '',
    exportExperienceYears: numOrEmpty(b.exportExperienceYears),
    exportMarkets: b.exportMarkets || [],
    certifications: b.certifications || []
  }
}

const THIS_YEAR = new Date().getFullYear()

const BusinessSection = ({ profile, onProfileChange, onDirtyChange }) => {
  const { supplier, locked } = profile
  const form = useForm(fromSupplier(supplier))
  const { values: v, set } = form
  const [saving, setSaving] = useState(false)
  const isLocked = (k) => !!locked?.business?.includes(k)

  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange])

  const save = async () => {
    const year = v.yearEstablished === '' ? '' : Number(v.yearEstablished)
    if (year !== '' && (!Number.isInteger(year) || year < 1800 || year > THIS_YEAR)) {
      return toast(`Year established must be between 1800 and ${THIS_YEAR}`, 'error')
    }
    const exp = v.exportExperienceYears === '' ? '' : Number(v.exportExperienceYears)
    if (exp !== '' && (Number.isNaN(exp) || exp < 0 || exp > 100)) return toast('Please enter valid years of export experience', 'error')

    if (v.facilityType === 'other' && !v.facilityTypeOther.trim()) return toast('Please describe your facility type', 'error')

    const business = { ...v, yearEstablished: year, exportExperienceYears: exp, facilityTypeOther: v.facilityType === 'other' ? v.facilityTypeOther.trim() : '' }
    Object.keys(business).forEach((k) => isLocked(k) && delete business[k])

    setSaving(true)
    try {
      const res = await updateSupplierProfile({ business })
      onProfileChange(res.data)
      form.commit(fromSupplier(res.data.supplier))
      toast('Business details saved')
    } catch (err) {
      toast(apiError(err, 'Could not save your changes'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card title={tx('Registration details')} subtitle={tx('As shown on your business licence. Used by our team to verify your company.')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tx('Registered name (English)')} locked={isLocked('registeredNameEnglish')}>
            <Input value={v.registeredNameEnglish} onChange={(e) => set('registeredNameEnglish', e.target.value)} disabled={isLocked('registeredNameEnglish')} />
          </Field>
          <Field label={tx('Registered name (Chinese)')} locked={isLocked('registeredNameChinese')}>
            <Input value={v.registeredNameChinese} onChange={(e) => set('registeredNameChinese', e.target.value)} disabled={isLocked('registeredNameChinese')} />
          </Field>
          <Field label={tx('Unified Social Credit Code')} locked={isLocked('unifiedSocialCreditCode')} hint={tx('18-character code on Chinese business licences (统一社会信用代码)')}>
            <Input
              value={v.unifiedSocialCreditCode}
              onChange={(e) => set('unifiedSocialCreditCode', e.target.value.toUpperCase().replace(/\s/g, ''))}
              disabled={isLocked('unifiedSocialCreditCode')}
              maxLength={18}
              className="font-mono"
            />
          </Field>
          <Field label={tx('Company registration number')} locked={isLocked('registrationNumber')} hint={tx('For companies registered outside mainland China')}>
            <Input value={v.registrationNumber} onChange={(e) => set('registrationNumber', e.target.value)} disabled={isLocked('registrationNumber')} />
          </Field>
          <Field label={tx('Registered capital')} hint={tx('e.g. CNY 5,000,000')}>
            <Input value={v.registeredCapital} onChange={(e) => set('registeredCapital', e.target.value)} />
          </Field>
          <Field label={tx('Year established')}>
            <Input type="number" inputMode="numeric" min={1800} max={THIS_YEAR} value={v.yearEstablished} onChange={(e) => set('yearEstablished', e.target.value)} placeholder={String(THIS_YEAR - 10)} />
          </Field>
        </div>
        {locked && (
          <p className="mt-5 flex items-center gap-2 rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-500">
            <Icon d={ICONS.lock} className="h-4 w-4" />
            {tx('Registration details are locked after verification. Contact us if they change.')}
          </p>
        )}
      </Card>

      <Card title={tx('Company scale')} subtitle={tx('Helps buyers understand the size and setup of your operation.')}>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={tx('Facility type')}>
            <Select value={v.facilityType} onChange={(e) => form.setValues((s) => ({ ...s, facilityType: e.target.value, facilityTypeOther: e.target.value === 'other' ? s.facilityTypeOther : '' }))} placeholder={tx('Select')} options={toOptions(FACILITY_TYPES)} />
          </Field>
          {v.facilityType === 'other' && (
            <Field label={tx('Specify facility type')} required>
              <Input value={v.facilityTypeOther} onChange={(e) => set('facilityTypeOther', e.target.value)} maxLength={100} placeholder={tx('e.g. Shared workshop, home workshop')} />
            </Field>
          )}
          <Field label={tx('Number of employees')}>
            <Select value={v.employeeCount} onChange={(e) => set('employeeCount', e.target.value)} placeholder={tx('Select')} options={EMPLOYEE_RANGES} />
          </Field>
          <Field label={tx('Years of export experience')}>
            <Input type="number" inputMode="numeric" min={0} max={100} value={v.exportExperienceYears} onChange={(e) => set('exportExperienceYears', e.target.value)} />
          </Field>
        </div>
      </Card>

      <Card title={tx('Export markets & certifications')}>
        <div className="space-y-5">
          <Field label={tx('Markets you export to')}>
            <TagInput value={v.exportMarkets} onChange={(val) => set('exportMarkets', val)} suggestions={MARKET_SUGGESTIONS} placeholder={tx('Add a country or region')} />
          </Field>
          <Field label={tx('Company certifications')} hint={tx('Upload the certificates themselves in Documents.')}>
            <TagInput value={v.certifications} onChange={(val) => set('certifications', val)} suggestions={CERTIFICATION_SUGGESTIONS} placeholder={tx('e.g. ISO 9001')} />
          </Field>
        </div>
      </Card>

      <SaveBar dirty={form.dirty} saving={saving} onSave={save} onReset={form.reset} />
    </div>
  )
}

export default BusinessSection
