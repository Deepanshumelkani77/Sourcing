import React, { useEffect, useRef, useState } from 'react'
import {
  apiError,
  deleteSupplierBrandImage,
  updateSupplierBranding,
  uploadSupplierBrandImage
} from '../../../services/supplierPortalApi'
import { supplierTypeLabel } from '../../../utils/supplierOptions'
import { Button, Card, Field, ICONS, Icon, Input, LockedFeature, SaveBar, TagInput, Textarea, cx, toast, useForm } from './ui'
import { DocumentUploader } from './ProductCertificates'
import { tx, list, Rich, placeText } from '../../../utils/portalText'

const IMAGE_ACCEPT = 'image/jpeg,image/png,image/webp'
const MAX_IMAGE = 5 * 1024 * 1024
const DEFAULT_ACCENT = '#F41703'
const ACCENTS = ['#F41703', '#1d3b5c', '#0f766e', '#7c3aed', '#b45309', '#111827']

const toForm = (b = {}) => ({
  tagline: b.tagline || '',
  about: b.about || '',
  videoUrl: b.videoUrl || '',
  accentColor: b.accentColor || '',
  highlights: b.highlights || []
})

const ImageUploader = ({ kind, label, hint, image, onChange, aspect = 'h-28 w-28', rounded = 'rounded-2xl' }) => {
  const ref = useRef(null)
  const [busy, setBusy] = useState(false)

  const upload = async (file) => {
    if (!file) return
    if (!IMAGE_ACCEPT.split(',').includes(file.type)) return toast('Only JPG, PNG and WEBP images are allowed', 'error')
    if (file.size > MAX_IMAGE) return toast('Image is too large (maximum 5 MB)', 'error')
    setBusy(true)
    try {
      const res = await uploadSupplierBrandImage(kind, file)
      onChange(res.data.branding)
      toast(res.message || `${label} updated`)
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setBusy(false)
      if (ref.current) ref.current.value = ''
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      const res = await deleteSupplierBrandImage(kind)
      onChange(res.data.branding)
      toast(`${label} removed`)
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
      <div className={cx('flex flex-shrink-0 items-center justify-center overflow-hidden border border-gray-200 bg-gray-50', aspect, rounded)}>
        {image?.url ? <img src={image.url} alt={label} className="h-full w-full object-cover" /> : <Icon d={ICONS.image} className="h-8 w-8 text-gray-300" />}
      </div>
      <div>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" icon="upload" loading={busy} onClick={() => ref.current?.click()}>{image?.url ? tx('Replace') : tx('Upload')}</Button>
          {image?.url && <Button size="sm" variant="ghost" icon="trash" disabled={busy} onClick={remove}>{tx('Remove')}</Button>}
        </div>
        <p className="mt-2 text-xs text-gray-400">{hint}</p>
        <input ref={ref} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={(e) => upload(e.target.files?.[0])} aria-label={tx('Upload {{name}}', { name: label })} />
      </div>
    </div>
  )
}

const StorefrontPreview = ({ supplier, branding, values, verifiedBadge, features }) => {
  const accent = (features.customStorefront && values.accentColor) || DEFAULT_ACCENT
  const highlights = features.customStorefront ? values.highlights : []
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-sm">
      <div className="relative h-28 bg-gradient-to-r from-gray-800 to-gray-600" style={!branding.banner?.url ? { background: `linear-gradient(120deg, ${accent}, #1f2937)` } : undefined}>
        {features.brandPresentation && branding.banner?.url && <img src={branding.banner.url} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="px-5 pb-5">
        <div className="-mt-8 flex items-end gap-3">
          <div className="flex h-16 w-16 flex-shrink-0 items-center justify-center overflow-hidden rounded-xl border-4 border-white bg-white text-xl font-bold text-white shadow" style={{ backgroundColor: branding.logo?.url ? '#fff' : accent }}>
            {features.companyLogo && branding.logo?.url ? <img src={branding.logo.url} alt="" className="h-full w-full object-cover" /> : (supplier.companyName || '?').charAt(0).toUpperCase()}
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <h4 className="font-bold text-gray-900">{supplier.companyName}</h4>
          {verifiedBadge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <Icon d={ICONS.shield} className="h-3 w-3" strokeWidth={2.2} /> {' '}{tx('Verified supplier')}
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500">{supplierTypeLabel(supplier, tx)}{supplier.city || supplier.country ? ` · ${placeText(supplier)}` : ''}</p>
        {features.brandPresentation && values.tagline && <p className="mt-3 text-sm font-medium" style={{ color: accent }}>{values.tagline}</p>}
        {features.brandPresentation && values.about && <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-gray-600">{values.about}</p>}
        {highlights.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {highlights.map((h) => (
              <li key={h} className="rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white" style={{ backgroundColor: accent }}>{h}</li>
            ))}
          </ul>
        )}
        {(supplier.capabilities?.categories || []).length > 0 && (
          <p className="mt-3 text-xs text-gray-500"><span className="font-semibold text-gray-700">{tx('Categories:')}</span> {list(supplier.capabilities.categories.slice(0, 4))}</p>
        )}
      </div>
    </div>
  )
}

// Hover help: what each paid brand feature gives the supplier
const MEDIA_TIP = {
  title: 'Promotional media',
  text: 'Show buyers more than a product list. Rich media helps buyers understand your factory and products before they ask for a quotation.',
  listTitle: "What's included",
  examples: [
    'A company or product video (YouTube, Vimeo or another public link) on your company profile',
    'Product brochures and catalogues as downloadable PDFs: up to 5 on Professional, up to 20 on Enterprise'
  ],
  plan: 'Included from the Professional plan'
}
const STOREFRONT_TIP = {
  title: 'Storefront customization',
  text: 'Make your company profile look like your own brand, so you stand out from other suppliers in the same category.',
  listTitle: "What's included",
  examples: [
    'Your brand colour on your company profile',
    'Up to 6 key highlights, such as "ISO 9001 certified" or "20+ years exporting"',
    'Everything in Professional, including brochures, video and featured products'
  ],
  plan: 'Included in the Enterprise plan'
}

const BrandSection = ({ profile, onProfileChange, onDirtyChange, goTo }) => {
  const { supplier, subscription } = profile
  const { features, limits } = subscription
  const [branding, setBranding] = useState(supplier.branding || {})
  const form = useForm(toForm(supplier.branding))
  const { values, set, dirty, reset, commit } = form
  const [saving, setSaving] = useState(false)

  useEffect(() => onDirtyChange(dirty), [dirty, onDirtyChange])

  const upgrade = () => goTo('subscription')

  const applyBranding = (b) => {
    setBranding(b)
    onProfileChange({ supplier: { ...supplier, branding: b } })
  }

  const save = async () => {
    if (values.videoUrl && !/^https?:\/\//i.test(values.videoUrl)) return toast('Video link must start with https://', 'error')
    setSaving(true)
    try {
      const res = await updateSupplierBranding(values)
      commit(toForm(res.data.branding))
      applyBranding(res.data.branding)
      toast('Brand details saved')
    } catch (err) {
      toast(apiError(err, 'Could not save your brand details'), 'error')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[1fr_340px]">
      <div className="space-y-6">
        <Card title={tx('Company logo')} subtitle={tx('Shown on your company profile and next to your products.')}>
          {features.companyLogo ? (
            <ImageUploader kind="logo" label={tx('Logo')} image={branding.logo} onChange={applyBranding} hint={tx('Square image, at least 256 × 256 px · JPG, PNG or WEBP · up to 5 MB')} />
          ) : (
            <LockedFeature compact title={tx('Add your company logo')} message={tx('Build trust with buyers by showing your brand.')} plan="Basic" onUpgrade={upgrade} />
          )}
        </Card>

        <Card title={tx('Brand presentation')} subtitle={tx('An enhanced company profile with your banner, tagline and story.')}>
          {features.brandPresentation ? (
            <div className="space-y-5">
              <Field label={tx('Cover banner')}>
                <ImageUploader kind="banner" label={tx('Banner')} image={branding.banner} onChange={applyBranding} aspect="h-24 w-full sm:w-64" rounded="rounded-xl" hint={tx('Wide image, 1600 × 530 px recommended · up to 5 MB')} />
              </Field>
              <Field label={tx('Tagline')} hint={`${values.tagline.length}/140`}>
                <Input value={values.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={140} placeholder={tx('e.g. Precision filling machines, exported to 40+ countries')} />
              </Field>
              <Field label={tx('Company story')} hint={tx('What you make, who you serve and what makes you different')}>
                <Textarea rows={6} value={values.about} onChange={(e) => set('about', e.target.value)} maxLength={3000} placeholder={tx('Founded in 2008, we design and manufacture...')} />
              </Field>
            </div>
          ) : (
            <LockedFeature title={tx('Stand out with an enhanced company profile')} message={tx('Add a cover banner, tagline and company story to present your brand to buyers.')} plan="Professional" onUpgrade={upgrade} />
          )}
        </Card>

        <Card title={tx('Promotional media')} subtitle={tx('Brochures and a company or product video.')} tip={MEDIA_TIP}>
          {features.promotionalMedia ? (
            <div className="space-y-4">
              <Field label={tx('Video link')} hint={tx('YouTube, Vimeo or another public link')}>
                <Input type="url" value={values.videoUrl} onChange={(e) => set('videoUrl', e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
              </Field>
              <div>
                <p className="mb-1.5 text-sm font-medium text-gray-700">{tx('Brochures & catalogues')}</p>
                <p className="mb-3 text-xs text-gray-500">{tx('PDF brochures or catalogues buyers can download, up to {{n}} on your plan.', { n: limits.brochures })}</p>
                <DocumentUploader
                  types={['catalogue']}
                  showDetails={false}
                  text={{
                    name: 'Brochure name',
                    namePlaceholder: 'e.g. 2025 product catalogue',
                    upload: 'Upload brochure',
                    uploaded: 'Brochure uploaded. Our team will review it.',
                    removed: 'Brochure removed',
                    confirmRemove: 'Remove this brochure?',
                    nameMissing: 'Please enter the brochure name'
                  }}
                />
              </div>
            </div>
          ) : (
            <LockedFeature compact title={tx('Brochures and promotional video')} message={tx('Share product brochures and a company video with buyers.')} plan="Professional" onUpgrade={upgrade} />
          )}
        </Card>

        <Card title={tx('Storefront customization')} subtitle={tx('A premium storefront in your brand colours with key selling points.')} tip={STOREFRONT_TIP}>
          {features.customStorefront ? (
            <div className="space-y-5">
              <Field label={tx('Brand colour')}>
                <div className="flex flex-wrap items-center gap-2">
                  {ACCENTS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => set('accentColor', c)}
                      aria-label={tx('Use colour {{colour}}', { colour: c })}
                      aria-pressed={values.accentColor === c}
                      className={cx('h-8 w-8 rounded-full ring-2 ring-offset-2 transition', values.accentColor === c ? 'ring-gray-900' : 'ring-transparent')}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                  <label className="ml-1 flex items-center gap-2 text-xs text-gray-500">
                    {tx('Custom')}
                    <input type="color" value={values.accentColor || DEFAULT_ACCENT} onChange={(e) => set('accentColor', e.target.value)} className="h-8 w-10 cursor-pointer rounded border border-gray-200" />
                  </label>
                  {values.accentColor && <button type="button" onClick={() => set('accentColor', '')} className="text-xs font-medium text-gray-500 hover:text-[#F41703]">{tx('Reset')}</button>}
                </div>
              </Field>
              <Field label={tx('Key highlights')} hint={tx('Up to {{n}}, e.g. "ISO 9001 certified", "20+ years exporting"', { n: limits.highlights })}>
                <TagInput value={values.highlights} onChange={(v) => set('highlights', v)} max={limits.highlights} placeholder={tx('Type a highlight and press Enter')} />
              </Field>
            </div>
          ) : (
            <LockedFeature compact title={tx('Premium customized storefront')} message={tx('Brand colours and highlighted selling points on your storefront.')} plan="Enterprise" onUpgrade={upgrade} />
          )}
        </Card>

        <SaveBar dirty={dirty} saving={saving} onSave={save} onReset={reset} />
      </div>

      <div className="xl:sticky xl:top-24 xl:self-start">
        <p className="mb-2 text-xs font-semibold uppercase tracking-wider text-gray-400">{tx('Storefront preview')}</p>
        <StorefrontPreview supplier={supplier} branding={branding} values={values} verifiedBadge={subscription.verifiedBadge} features={features} />
        <p className="mt-2 text-xs text-gray-400">{tx('How your company is presented to buyers on IndoChinaBridge.')}</p>
      </div>
    </div>
  )
}

export default BrandSection
