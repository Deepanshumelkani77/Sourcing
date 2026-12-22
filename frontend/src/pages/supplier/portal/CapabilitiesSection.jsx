import React, { useEffect, useState } from 'react'
import { apiError, updateSupplierProfile } from '../../../services/supplierPortalApi'
import { CATEGORY_SUGGESTIONS, INCOTERMS, MARKET_SUGGESTIONS, QUOTING_CURRENCY, QUOTING_CURRENCY_OPTIONS } from '../../../utils/supplierOptions'
import { Card, ChipSelect, Field, Input, SaveBar, Select, TagInput, Textarea, Toggle, toast, useForm } from './ui'
import PortSelect from './PortSelect'
import PackagingFields from './PackagingFields'
import { cleanPackaging, fromPackaging, packagingErrors } from '../../../utils/packaging'
import { tx, isZh } from '../../../utils/portalText'

const numOrEmpty = (n) => (n === null || n === undefined ? '' : String(n))

const fromSupplier = (s) => {
  const c = s.capabilities || {}
  const m = s.commercial || {}
  return {
    capabilities: {
      categories: c.categories || [],
      mainProducts: c.mainProducts || [],
      specifications: c.specifications || '',
      moqNotes: c.moqNotes || '',
      monthlyCapacity: c.monthlyCapacity || '',
      packaging: fromPackaging(c.packaging),
      oem: !!c.oem,
      odm: !!c.odm,
      privateLabel: !!c.privateLabel,
      customizationNotes: c.customizationNotes || '',
      targetMarkets: c.targetMarkets || []
    },
    commercial: {
      currency: QUOTING_CURRENCY,
      priceNotes: m.priceNotes || '',
      paymentTerms: m.paymentTerms || '',
      leadTimeDays: numOrEmpty(m.leadTimeDays),
      incoterms: m.incoterms || [],
      quotationValidityDays: numOrEmpty(m.quotationValidityDays),
      portsOfLoading: m.portsOfLoading || [],
      shippingNotes: m.shippingNotes || ''
    }
  }
}

const PAYMENT_SUGGESTIONS = ['30% deposit, 70% before shipment', '30% deposit, 70% against B/L copy', '100% T/T in advance', 'L/C at sight']

const CapabilitiesSection = ({ profile, onProfileChange, onDirtyChange }) => {
  const form = useForm(fromSupplier(profile.supplier))
  const { values: v, setIn } = form
  const cap = v.capabilities
  const com = v.commercial
  const [saving, setSaving] = useState(false)

  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange])

  const save = async () => {
    const days = (x) => (x === '' ? '' : Number(x))
    const lead = days(com.leadTimeDays)
    const validity = days(com.quotationValidityDays)
    if ((lead !== '' && (Number.isNaN(lead) || lead < 0)) || (validity !== '' && (Number.isNaN(validity) || validity < 0))) {
      return toast('Please enter valid numbers of days', 'error')
    }
    const pkgError = packagingErrors(cap.packaging)
    if (pkgError) return toast(pkgError, 'error')
    setSaving(true)
    try {
      const res = await updateSupplierProfile({
        capabilities: { ...cap, packaging: cleanPackaging(cap.packaging) },
        commercial: { ...com, leadTimeDays: lead, quotationValidityDays: validity }
      })
      onProfileChange(res.data)
      form.commit(fromSupplier(res.data.supplier))
      toast('Capabilities and terms saved')
    } catch (err) {
      toast(apiError(err, 'Could not save your changes'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="space-y-6">
      <Card title={tx('What you make')} subtitle={tx('Product categories and main products are used to match you with sourcing requests.')}>
        <div className="space-y-5">
          <Field label={tx('Product categories')} required>
            <TagInput value={cap.categories} onChange={(val) => setIn('capabilities', 'categories', val)} suggestions={CATEGORY_SUGGESTIONS} placeholder={tx('e.g. Packaging Machinery')} />
          </Field>
          <Field label={tx('Main products')} required hint={tx('Press Enter after each product')}>
            <TagInput value={cap.mainProducts} onChange={(val) => setIn('capabilities', 'mainProducts', val)} placeholder={tx('e.g. Automatic filling machine')} />
          </Field>
          <Field label={tx('Key specifications & materials')}>
            <Textarea rows={4} value={cap.specifications} onChange={(e) => setIn('capabilities', 'specifications', e.target.value)} placeholder={tx('Models, sizes, materials, power ratings, standards you build to...')} />
          </Field>
        </div>
      </Card>

      <Card title={tx('Production capacity')}>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field label={tx('Monthly capacity')} required hint={tx('e.g. 50 machines / month or 20,000 pcs / month')}>
            <Input value={cap.monthlyCapacity} onChange={(e) => setIn('capabilities', 'monthlyCapacity', e.target.value)} />
          </Field>
          <Field label={tx('Minimum order quantity (MOQ)')} hint={tx('General MOQ; product-specific MOQs go in the catalogue')}>
            <Input value={cap.moqNotes} onChange={(e) => setIn('capabilities', 'moqNotes', e.target.value)} placeholder={tx('e.g. 1 set, or 500 pcs per model')} />
          </Field>
        </div>
        <div className="mt-5">
          <PackagingFields value={cap.packaging} onChange={(val) => setIn('capabilities', 'packaging', val)} />
        </div>
        <div className="mt-6 grid gap-4 sm:grid-cols-3">
          <Toggle checked={cap.oem} onChange={(val) => setIn('capabilities', 'oem', val)} label="OEM" hint={tx('Build to the buyer\'s design')} />
          <Toggle checked={cap.odm} onChange={(val) => setIn('capabilities', 'odm', val)} label="ODM" hint={tx('Your design, buyer\'s brand')} />
          <Toggle checked={cap.privateLabel} onChange={(val) => setIn('capabilities', 'privateLabel', val)} label={tx('Private label')} hint={tx('Custom logo and packaging')} />
        </div>
        <Field label={tx('Customization notes')} className="mt-5">
          <Textarea value={cap.customizationNotes} onChange={(e) => setIn('capabilities', 'customizationNotes', e.target.value)} placeholder={tx('Voltage, colours, packaging, branding options...')} />
        </Field>
        <Field label={tx('Target markets')} className="mt-5">
          <TagInput value={cap.targetMarkets} onChange={(val) => setIn('capabilities', 'targetMarkets', val)} suggestions={MARKET_SUGGESTIONS} placeholder={tx('Where would you like to sell?')} />
        </Field>
      </Card>

      <Card title={tx('Commercial terms')} subtitle={tx('Indicative terms. Every order is confirmed by quotation.')}>
        <div className="grid gap-5 sm:grid-cols-3">
          <Field label={tx('Quoting currency')}>
            <Select value={com.currency} onChange={(e) => setIn('commercial', 'currency', e.target.value)} options={QUOTING_CURRENCY_OPTIONS} />
          </Field>
          <Field label={tx('Typical lead time (days)')} hint={tx('From deposit to ready for shipment')}>
            <Input type="number" inputMode="numeric" min={0} value={com.leadTimeDays} onChange={(e) => setIn('commercial', 'leadTimeDays', e.target.value)} />
          </Field>
          <Field label={tx('Quotation validity (days)')}>
            <Input type="number" inputMode="numeric" min={0} value={com.quotationValidityDays} onChange={(e) => setIn('commercial', 'quotationValidityDays', e.target.value)} />
          </Field>
          <Field label={tx('Payment terms')} required className="sm:col-span-3">
            <Input value={com.paymentTerms} onChange={(e) => setIn('commercial', 'paymentTerms', e.target.value)} list="payment-term-options" placeholder={tx('e.g. 30% deposit, 70% before shipment')} />
          </Field>
          <datalist id="payment-term-options">{PAYMENT_SUGGESTIONS.map((p) => <option key={p} value={p} label={isZh() ? tx(p) : undefined} />)}</datalist>
        </div>
        <Field label={tx('Incoterms you can offer')} className="mt-5">
          <ChipSelect options={INCOTERMS} value={com.incoterms} onChange={(val) => setIn('commercial', 'incoterms', val)} />
        </Field>
        <Field label={tx('Ports of loading')} className="mt-5">
          <PortSelect value={com.portsOfLoading} onChange={(val) => setIn('commercial', 'portsOfLoading', val)} />
        </Field>
        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <Field label={tx('Pricing notes')}>
            <Textarea value={com.priceNotes} onChange={(e) => setIn('commercial', 'priceNotes', e.target.value)} placeholder={tx('Volume discounts, price validity, what\'s included...')} />
          </Field>
          <Field label={tx('Packing & shipping notes')}>
            <Textarea value={com.shippingNotes} onChange={(e) => setIn('commercial', 'shippingNotes', e.target.value)} placeholder={tx('Export packing, container loading, sea / air options...')} />
          </Field>
        </div>
      </Card>

      <SaveBar dirty={form.dirty} saving={saving} onSave={save} onReset={form.reset} />
    </div>
  )
}

export default CapabilitiesSection
