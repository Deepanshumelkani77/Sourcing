import React, { useEffect, useRef, useState } from 'react'
import { apiError, updateSupplierProfile } from '../../../services/supplierPortalApi'
import { CATEGORY_SUGGESTIONS, INCOTERMS, MARKET_SUGGESTIONS, QUOTING_CURRENCY, QUOTING_CURRENCY_OPTIONS } from '../../../utils/supplierOptions'
import { Button, Card, ChipSelect, Field, Input, Select, TagInput, Textarea, Toggle, toast, useForm } from './ui'
import PortSelect from './PortSelect'
import { fromPackaging } from '../../../utils/packaging'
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

// The page is filled in one part at a time; each part saves only its own fields
const STEPS = [
  { key: 'make', title: 'What you make', fields: { capabilities: ['categories', 'mainProducts'] } },
  { key: 'production', title: 'Product capabilities', fields: { capabilities: ['oem', 'odm', 'privateLabel', 'customizationNotes', 'targetMarkets'] } },
  // Capabilities page: what you make and product capabilities together
  {
    key: 'capabilities',
    title: 'Capabilities',
    fields: { capabilities: ['categories', 'mainProducts', 'oem', 'odm', 'privateLabel', 'customizationNotes', 'targetMarkets'] }
  },
  {
    key: 'commercial',
    title: 'Commercial terms',
    fields: { commercial: ['currency', 'priceNotes', 'paymentTerms', 'leadTimeDays', 'incoterms', 'quotationValidityDays', 'portsOfLoading', 'shippingNotes'] }
  }
]
// Which steps each sidebar section shows
const PARTS = { capabilities: ['capabilities'], terms: ['commercial'] }
const pickStep = (values, step) =>
  Object.fromEntries(Object.entries(step.fields).map(([g, keys]) => [g, Object.fromEntries(keys.map((k) => [k, values[g][k]]))]))
const days = (x) => (x === '' ? '' : Number(x))
const badDays = (x) => x !== '' && (Number.isNaN(x) || x < 0)

// part: capabilities (what you make, product capabilities) or terms (commercial terms)
const CapabilitiesSection = ({ profile, onProfileChange, onDirtyChange, setupNext, goTo, part = 'capabilities' }) => {
  const steps = STEPS.filter((s) => (PARTS[part] || PARTS.capabilities).includes(s.key))
  const form = useForm(fromSupplier(profile.supplier))
  const { values: v, setIn } = form
  const cap = v.capabilities
  const com = v.commercial
  const [saving, setSaving] = useState(false)
  const [step, setStep] = useState(0)
  const topRef = useRef(null)
  const current = steps[step]
  const stepDirty = (s) => JSON.stringify(pickStep(v, s)) !== JSON.stringify(pickStep(form.saved, s))

  useEffect(() => onDirtyChange(form.dirty), [form.dirty, onDirtyChange])

  const validate = (s) => {
    if (s.key === 'make' || s.key === 'capabilities') {
      if (!cap.categories.length) return 'Please add at least one product category'
      if (!cap.mainProducts.length) return 'Please add at least one main product'
    }
    if (s.key === 'commercial') {
      if (!com.paymentTerms.trim()) return 'Please enter your payment terms'
      if (badDays(days(com.leadTimeDays)) || badDays(days(com.quotationValidityDays))) return 'Please enter valid numbers of days'
    }
    return null
  }

  const payloadFor = (s) => {
    const data = pickStep(v, s)
    if (data.commercial) {
      data.commercial.leadTimeDays = days(com.leadTimeDays)
      data.commercial.quotationValidityDays = days(com.quotationValidityDays)
    }
    return data
  }

  // Saves the current step if it changed. Resolves to the latest profile data, or null if it could not be saved.
  const saveStep = async (s = current) => {
    if (!stepDirty(s)) return profile
    const error = validate(s)
    if (error) {
      toast(error, 'error')
      return null
    }
    setSaving(true)
    try {
      const res = await updateSupplierProfile(payloadFor(s))
      onProfileChange(res.data)
      // Only this step was saved; keep what is typed in the other steps
      const fresh = pickStep(fromSupplier(res.data.supplier), s)
      const merge = (base) => Object.fromEntries(Object.entries(base).map(([g, vals]) => [g, { ...vals, ...(fresh[g] || {}) }]))
      const typed = v
      form.commit(merge(form.saved))
      form.setValues(merge(typed))
      toast(`${s.title} saved`)
      return res.data
    } catch (err) {
      toast(apiError(err, 'Could not save your changes'), 'error')
      return null
    } finally {
      setSaving(false)
    }
  }

  const goStep = async (i) => {
    if (i === step || saving) return
    // Moving forward needs this step saved and complete; going back only saves what changed
    if (i > step) {
      const error = validate(current)
      if (error) return toast(error, 'error')
    }
    const ok = await saveStep()
    if (!ok) return
    setStep(i)
    requestAnimationFrame(() => topRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }))
  }

  const finish = async () => {
    if (setupNext || (part === 'capabilities' && goTo)) {
      const error = validate(current)
      if (error) return toast(error, 'error')
    }
    const data = await saveStep()
    if (!data) return
    // Check only what this page asks for, so a server with older completion rules cannot block setup
    if (setupNext && part === 'capabilities') {
      const caps = data.supplier?.capabilities || {}
      if (!caps.categories?.length || !caps.mainProducts?.length) {
        setStep(0)
        return toast(!caps.categories?.length ? 'Please add at least one product category' : 'Please add at least one main product', 'error')
      }
    }
    if (setupNext) return setupNext.go()
    // Outside setup, Capabilities leads on to Agreement terms
    if (part === 'capabilities' && goTo) goTo('terms', { force: true })
  }

  const isLast = step === steps.length - 1
  const thisDirty = stepDirty(current)

  return (
    <div ref={topRef} className="scroll-mt-24 space-y-6">
      {(current.key === 'make' || current.key === 'production' || current.key === 'capabilities') && (
      <Card title={tx('Capabilities')} subtitle={tx('What you make and what you can customise. Used to match you with sourcing requests.')}>
        <div className="space-y-5">
          <Field label={tx('Product categories')} required>
            <TagInput value={cap.categories} onChange={(val) => setIn('capabilities', 'categories', val)} suggestions={CATEGORY_SUGGESTIONS} placeholder={tx('e.g. Packaging Machinery')} />
          </Field>
          <Field label={tx('Main products')} required hint={tx('Press Enter after each product')}>
            <TagInput value={cap.mainProducts} onChange={(val) => setIn('capabilities', 'mainProducts', val)} placeholder={tx('e.g. Automatic filling machine')} />
          </Field>
          <div className="border-t border-gray-100 pt-5">
            <p className="mb-3 text-sm font-medium text-gray-700">{tx('Services you offer')}</p>
            <div className="grid gap-4 sm:grid-cols-3">
              <Toggle checked={cap.oem} onChange={(val) => setIn('capabilities', 'oem', val)} label="OEM" hint={tx('Build to the buyer\'s design')} />
              <Toggle checked={cap.odm} onChange={(val) => setIn('capabilities', 'odm', val)} label="ODM" hint={tx('Your design, buyer\'s brand')} />
              <Toggle checked={cap.privateLabel} onChange={(val) => setIn('capabilities', 'privateLabel', val)} label={tx('Private label')} hint={tx('Custom logo and packaging')} />
            </div>
          </div>
          <Field label={tx('Customization notes')}>
            <Textarea value={cap.customizationNotes} onChange={(e) => setIn('capabilities', 'customizationNotes', e.target.value)} placeholder={tx('Voltage, colours, packaging, branding options...')} />
          </Field>
          <Field label={tx('Target markets')}>
            <TagInput value={cap.targetMarkets} onChange={(val) => setIn('capabilities', 'targetMarkets', val)} suggestions={MARKET_SUGGESTIONS} placeholder={tx('Where would you like to sell?')} />
          </Field>
        </div>
      </Card>
      )}

      {current.key === 'commercial' && (
      <Card title={tx('Commercial terms')} subtitle={tx('The standard terms you offer buyers. Every order is confirmed by quotation.')}>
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
      )}

      <div className="sticky bottom-4 z-20 flex flex-col gap-3 rounded-2xl border border-gray-200 bg-white/95 px-4 py-3 shadow-lg backdrop-blur sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div className="flex items-center gap-3">
          {step > 0 && <Button variant="secondary" onClick={() => goStep(step - 1)} disabled={saving}>← {tx('Back')}</Button>}
          <p className="flex items-center gap-2 text-sm text-gray-500">
            {thisDirty ? (
              <><span className="h-2 w-2 rounded-full bg-amber-500" />{tx('Unsaved changes')}</>
            ) : (
              <span>{steps.length > 1 ? tx('Step {{n}} of {{total}}', { n: step + 1, total: steps.length }) : ''}</span>
            )}
          </p>
        </div>
        <div className="flex gap-2">
          {thisDirty && <Button variant="ghost" onClick={form.reset} disabled={saving}>{tx('Discard')}</Button>}
          {!isLast ? (
            <Button loading={saving} onClick={() => goStep(step + 1)} className="sm:min-w-[170px]">{tx('Save & next: {{section}}', { section: tx(steps[step + 1]?.title || '') })} →</Button>
          ) : setupNext ? (
            <Button loading={saving} onClick={finish} className="sm:min-w-[170px]">{tx('Save & next: {{section}}', { section: tx(setupNext.label) })} →</Button>
          ) : part === 'capabilities' && goTo ? (
            <Button loading={saving} onClick={finish} className="sm:min-w-[170px]">{tx('Save & next: {{section}}', { section: tx('Agreement terms') })} →</Button>
          ) : (
            <Button icon="check" loading={saving} onClick={finish} disabled={!thisDirty}>{thisDirty ? tx('Save changes') : tx('All changes saved')}</Button>
          )}
        </div>
      </div>
    </div>
  )
}

export default CapabilitiesSection
