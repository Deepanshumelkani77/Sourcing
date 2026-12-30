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
import { tx, list, placeText } from '../../../utils/portalText'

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

// Upload / remove one brand image (logo or banner)
const useBrandImage = (kind, label, onChange) => {
  const input = useRef(null)
  const [busy, setBusy] = useState(false)

  const upload = async (file) => {
    if (!file) return
    if (!IMAGE_ACCEPT.split(',').includes(file.type)) return toast('Only JPG, PNG and WEBP images are allowed', 'error')
    if (file.size > MAX_IMAGE) return toast('Image is too large (maximum 5 MB)', 'error')
    setBusy(true)
    try {
      const res = await uploadSupplierBrandImage(kind, file)
      onChange(res.data.branding)
      toast(res.message || tx('{{name}} updated', { name: label }))
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setBusy(false)
      if (input.current) input.current.value = ''
    }
  }

  const remove = async () => {
    if (!window.confirm(tx('Remove the {{name}}?', { name: label.toLowerCase() }))) return
    setBusy(true)
    try {
      const res = await deleteSupplierBrandImage(kind)
      onChange(res.data.branding)
      toast(tx('{{name}} removed', { name: label }))
    } catch (err) {
      toast(apiError(err), 'error')
    } finally {
      setBusy(false)
    }
  }

  const field = (
    <input ref={input} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={(e) => upload(e.target.files?.[0])} aria-label={tx('Upload {{name}}', { name: label })} />
  )
  return { busy, pick: () => input.current?.click(), remove, field }
}

const Spinner = () => <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" />

/* ---------- Brand identity: cover banner with the logo on top, edited in place ---------- */
const BrandIdentity = ({ supplier, branding, accent, features, onChange, upgrade }) => {
  const logo = useBrandImage('logo', tx('Logo'), onChange)
  const banner = useBrandImage('banner', tx('Cover banner'), onChange)
  const hasLogo = features.companyLogo && branding.logo?.url
  const hasBanner = features.brandPresentation && branding.banner?.url

  return (
    <Card title={tx('Brand identity')} subtitle={tx('Your logo and cover banner are the first things buyers see on your company profile.')}>
      {logo.field}
      {banner.field}

      {/* Cover banner */}
      <div className="group relative aspect-[3/1] w-full overflow-hidden rounded-xl border border-gray-200" style={hasBanner ? undefined : { background: `linear-gradient(120deg, ${accent}, #1f2937)` }}>
        {hasBanner && <img src={branding.banner.url} alt={tx('Cover banner')} className="h-full w-full object-cover" />}
        {features.brandPresentation ? (
          <div className={cx('absolute inset-0 flex items-start justify-end gap-2 p-3 transition', hasBanner ? 'bg-black/0 group-hover:bg-black/25' : '')}>
            <button
              type="button"
              onClick={banner.pick}
              disabled={banner.busy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-gray-800 shadow-sm ring-1 ring-black/5 transition hover:bg-white disabled:opacity-60"
            >
              {banner.busy ? <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-gray-400 border-t-transparent" /> : <Icon d={ICONS.image} className="h-3.5 w-3.5" />}
              {hasBanner ? tx('Change cover') : tx('Add cover banner')}
            </button>
            {hasBanner && (
              <button type="button" onClick={banner.remove} disabled={banner.busy} aria-label={tx('Remove cover banner')}
                className="inline-flex items-center rounded-lg bg-white/95 p-1.5 text-gray-600 shadow-sm ring-1 ring-black/5 transition hover:bg-white hover:text-red-600 disabled:opacity-60">
                <Icon d={ICONS.trash} className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div className="absolute right-3 top-3">
            <button type="button" onClick={upgrade} className="inline-flex items-center gap-1.5 rounded-lg bg-white/95 px-3 py-1.5 text-xs font-semibold text-indigo-700 shadow-sm ring-1 ring-black/5 hover:bg-white">
              <Icon d={ICONS.lock} className="h-3.5 w-3.5" /> {tx('Cover banner · Professional plan')}
            </button>
          </div>
        )}
      </div>

      {/* Logo, overlapping the banner */}
      <div className="relative z-10 -mt-12 flex flex-col gap-4 px-4 sm:-mt-14 sm:flex-row sm:items-end sm:px-6">
        <div className="relative w-fit flex-shrink-0 self-start sm:self-auto">
          <div
            className="flex h-24 w-24 items-center justify-center overflow-hidden rounded-2xl border-4 border-white bg-white text-3xl font-bold text-white shadow-lg ring-1 ring-gray-200 sm:h-28 sm:w-28"
            style={hasLogo ? undefined : { backgroundColor: accent }}
          >
            {hasLogo ? <img src={branding.logo.url} alt={tx('Logo')} className="h-full w-full object-contain p-1.5" /> : (supplier.companyName || '?').charAt(0).toUpperCase()}
          </div>
          {features.companyLogo && (
            <button
              type="button"
              onClick={logo.pick}
              disabled={logo.busy}
              aria-label={hasLogo ? tx('Change logo') : tx('Upload logo')}
              className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-[#F41703] text-white shadow-md ring-2 ring-white transition hover:bg-[#d31402] disabled:opacity-60"
            >
              {logo.busy ? <Spinner /> : <Icon d={hasLogo ? ICONS.edit : ICONS.upload} className="h-4 w-4" />}
            </button>
          )}
        </div>
        <div className="min-w-0 pb-1">
          <p className="truncate text-lg font-bold text-gray-900">{supplier.companyName}</p>
          <p className="text-xs text-gray-500">{supplierTypeLabel(supplier, tx)}{supplier.city || supplier.country ? ` · ${placeText(supplier)}` : ''}</p>
        </div>
      </div>

      {/* What to upload */}
      <div className="mt-5 grid gap-3 sm:grid-cols-2">
        <div className="rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">{tx('Company logo')}</p>
            {features.companyLogo && (hasLogo
              ? <span className="text-xs font-semibold text-emerald-600">{tx('Uploaded')}</span>
              : <span className="text-xs font-semibold text-amber-600">{tx('Not added')}</span>)}
          </div>
          <p className="mt-1 text-xs text-gray-500">{tx('Square image, at least 256 × 256 px · JPG, PNG or WEBP · up to 5 MB')}</p>
          {features.companyLogo ? (
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" icon="upload" loading={logo.busy} onClick={logo.pick}>{hasLogo ? tx('Replace logo') : tx('Upload logo')}</Button>
              {hasLogo && <Button size="sm" variant="ghost" icon="trash" disabled={logo.busy} onClick={logo.remove}>{tx('Remove')}</Button>}
            </div>
          ) : (
            <button type="button" onClick={upgrade} className="mt-3 flex w-full items-center gap-2 rounded-lg border border-dashed border-indigo-200 bg-indigo-50/60 px-3 py-2 text-left text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50">
              <Icon d={ICONS.lock} className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="flex-1">{tx('Included from the Basic plan')}</span>
              <span className="flex-shrink-0 underline-offset-2 hover:underline">{tx('Upgrade')} →</span>
            </button>
          )}
        </div>
        <div className="rounded-xl border border-gray-200 p-4">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-gray-900">{tx('Cover banner')}</p>
            {features.brandPresentation && (hasBanner
              ? <span className="text-xs font-semibold text-emerald-600">{tx('Uploaded')}</span>
              : <span className="text-xs font-semibold text-amber-600">{tx('Not added')}</span>)}
          </div>
          <p className="mt-1 text-xs text-gray-500">{tx('Wide image, 1600 × 530 px recommended · up to 5 MB. Your factory, team or products work best.')}</p>
          {features.brandPresentation ? (
            <div className="mt-3 flex gap-2">
              <Button size="sm" variant="secondary" icon="upload" loading={banner.busy} onClick={banner.pick}>{hasBanner ? tx('Replace banner') : tx('Upload banner')}</Button>
              {hasBanner && <Button size="sm" variant="ghost" icon="trash" disabled={banner.busy} onClick={banner.remove}>{tx('Remove')}</Button>}
            </div>
          ) : (
            <button type="button" onClick={upgrade} className="mt-3 flex w-full items-center gap-2 rounded-lg border border-dashed border-indigo-200 bg-indigo-50/60 px-3 py-2 text-left text-xs font-semibold text-indigo-700 transition hover:bg-indigo-50">
              <Icon d={ICONS.lock} className="h-3.5 w-3.5 flex-shrink-0" />
              <span className="flex-1">{tx('Included from the Professional plan')}</span>
              <span className="flex-shrink-0 underline-offset-2 hover:underline">{tx('Upgrade')} →</span>
            </button>
          )}
        </div>
      </div>
    </Card>
  )
}

/* ---------- Live preview of the company profile ---------- */
const StorefrontPreview = ({ supplier, branding, values, verifiedBadge, features, accent }) => {
  const highlights = features.customStorefront ? values.highlights : []
  const hasLogo = features.companyLogo && branding.logo?.url
  const hasBanner = features.brandPresentation && branding.banner?.url
  const tagline = features.brandPresentation && values.tagline
  const about = features.brandPresentation && values.about
  return (
    <div className="overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-md">
      {/* Browser bar */}
      <div className="flex items-center gap-1.5 border-b border-gray-100 bg-gray-50 px-3 py-2">
        <span className="h-2 w-2 rounded-full bg-red-300" />
        <span className="h-2 w-2 rounded-full bg-amber-300" />
        <span className="h-2 w-2 rounded-full bg-emerald-300" />
        <span className="ml-2 truncate rounded bg-white px-2 py-0.5 text-[10px] text-gray-400 ring-1 ring-gray-200">indochinabridge.com/suppliers/{supplier.supplierCode || ''}</span>
      </div>
      <div className="relative aspect-[3/1]" style={hasBanner ? undefined : { background: `linear-gradient(120deg, ${accent}, #1f2937)` }}>
        {hasBanner && <img src={branding.banner.url} alt="" className="h-full w-full object-cover" />}
      </div>
      <div className="px-5 pb-5">
        {/* Logo sits above the banner */}
        <div className="relative z-10 -mt-9 flex h-[72px] w-[72px] items-center justify-center overflow-hidden rounded-xl border-4 border-white bg-white text-2xl font-bold text-white shadow-md ring-1 ring-gray-200" style={hasLogo ? undefined : { backgroundColor: accent }}>
          {hasLogo ? <img src={branding.logo.url} alt="" className="h-full w-full object-contain p-1" /> : (supplier.companyName || '?').charAt(0).toUpperCase()}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <h4 className="font-bold leading-tight text-gray-900">{supplier.companyName}</h4>
          {verifiedBadge && (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-emerald-200">
              <Icon d={ICONS.shield} className="h-3 w-3" strokeWidth={2.2} /> {tx('Verified supplier')}
            </span>
          )}
        </div>
        <p className="text-xs text-gray-500">{supplierTypeLabel(supplier, tx)}{supplier.city || supplier.country ? ` · ${placeText(supplier)}` : ''}</p>
        {tagline
          ? <p className="mt-3 text-sm font-semibold" style={{ color: accent }}>{values.tagline}</p>
          : features.brandPresentation && <p className="mt-3 text-sm italic text-gray-300">{tx('Your tagline appears here')}</p>}
        {about
          ? <p className="mt-2 line-clamp-4 text-xs leading-relaxed text-gray-600">{values.about}</p>
          : features.brandPresentation && <p className="mt-2 text-xs italic text-gray-300">{tx('Your company story appears here')}</p>}
        {highlights.length > 0 && (
          <ul className="mt-3 flex flex-wrap gap-1.5">
            {highlights.map((h) => (
              <li key={h} className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold text-white" style={{ backgroundColor: accent }}>
                <Icon d={ICONS.check} className="h-3 w-3" strokeWidth={2.5} /> {h}
              </li>
            ))}
          </ul>
        )}
        {(supplier.capabilities?.categories || []).length > 0 && (
          <p className="mt-3 border-t border-gray-100 pt-3 text-xs text-gray-500"><span className="font-semibold text-gray-700">{tx('Categories:')}</span> {list(supplier.capabilities.categories.slice(0, 4))}</p>
        )}
        <div className="mt-4 flex gap-2">
          <span className="flex-1 rounded-lg py-2 text-center text-xs font-semibold text-white" style={{ backgroundColor: accent }}>{tx('Request quotation')}</span>
          <span className="flex-1 rounded-lg border border-gray-200 py-2 text-center text-xs font-semibold text-gray-700">{tx('View products')}</span>
        </div>
      </div>
    </div>
  )
}

/* ---------- How complete the brand profile is ---------- */
const BrandChecklist = ({ branding, values, features, upgrade }) => {
  const items = [
    { label: 'Company logo', done: !!branding.logo?.url, open: features.companyLogo, plan: 'Basic' },
    { label: 'Cover banner', done: !!branding.banner?.url, open: features.brandPresentation, plan: 'Professional' },
    { label: 'Tagline', done: !!values.tagline.trim(), open: features.brandPresentation, plan: 'Professional' },
    { label: 'Company story', done: values.about.trim().length >= 80, open: features.brandPresentation, plan: 'Professional' },
    { label: 'Company video', done: !!values.videoUrl.trim(), open: features.promotionalMedia, plan: 'Professional' },
    { label: 'Key highlights', done: values.highlights.length > 0, open: features.customStorefront, plan: 'Enterprise' }
  ]
  const open = items.filter((i) => i.open)
  const done = open.filter((i) => i.done).length
  const pct = open.length ? Math.round((done / open.length) * 100) : 0
  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-4 shadow-sm">
      <div className="flex items-center justify-between">
        <p className="text-sm font-semibold text-gray-900">{tx('Brand profile strength')}</p>
        {open.length > 0 && <span className="text-sm font-bold text-gray-900">{pct}%</span>}
      </div>
      {open.length > 0 ? (
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-gray-100">
          <div className={cx('h-full rounded-full transition-all', pct === 100 ? 'bg-emerald-500' : 'bg-[#F41703]')} style={{ width: `${pct}%` }} />
        </div>
      ) : (
        <p className="mt-1 text-xs text-gray-500">{tx('Upgrade your plan to build a branded company profile.')}</p>
      )}
      <ul className="mt-3 space-y-2">
        {items.map((i) => (
          <li key={i.label} className="flex items-center gap-2.5 text-sm">
            {!i.open ? (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-indigo-50 text-indigo-500"><Icon d={ICONS.lock} className="h-3 w-3" /></span>
            ) : i.done ? (
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-white"><Icon d={ICONS.check} className="h-3 w-3" strokeWidth={3} /></span>
            ) : (
              <span className="h-5 w-5 rounded-full border-2 border-gray-200" />
            )}
            <span className={cx('flex-1', !i.open ? 'text-gray-400' : i.done ? 'text-gray-700' : 'text-gray-900')}>{tx(i.label)}</span>
            {!i.open && <button type="button" onClick={upgrade} className="text-[11px] font-semibold text-indigo-600 hover:underline">{tx(i.plan)}</button>}
          </li>
        ))}
      </ul>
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
  const accent = (features.customStorefront && values.accentColor) || DEFAULT_ACCENT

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
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_340px]">
      <div className="min-w-0 space-y-6">
        <BrandIdentity supplier={supplier} branding={branding} accent={accent} features={features} onChange={applyBranding} upgrade={upgrade} />

        <Card title={tx('Brand story')} subtitle={tx('A short tagline and the story behind your company, shown at the top of your profile.')}>
          {features.brandPresentation ? (
            <div className="space-y-5">
              <Field label={tx('Tagline')} hint={`${values.tagline.length}/140`}>
                <Input value={values.tagline} onChange={(e) => set('tagline', e.target.value)} maxLength={140} placeholder={tx('e.g. Precision filling machines, exported to 40+ countries')} />
              </Field>
              <Field label={tx('Company story')} hint={`${tx('What you make, who you serve and what makes you different')} · ${values.about.length}/3000`}>
                <Textarea rows={6} value={values.about} onChange={(e) => set('about', e.target.value)} maxLength={3000} placeholder={tx('Founded in 2008, we design and manufacture...')} />
              </Field>
            </div>
          ) : (
            <LockedFeature title={tx('Tell buyers your story')} message={tx('Add a tagline and company story to present your brand to buyers.')} plan="Professional" onUpgrade={upgrade} />
          )}
        </Card>

        <Card title={tx('Promotional media')} subtitle={tx('Brochures and a company or product video.')} tip={MEDIA_TIP}>
          {features.promotionalMedia ? (
            <div className="space-y-5">
              <Field label={tx('Video link')} hint={tx('YouTube, Vimeo or another public link')}>
                <Input type="url" value={values.videoUrl} onChange={(e) => set('videoUrl', e.target.value)} placeholder="https://www.youtube.com/watch?v=..." />
              </Field>
              <div className="border-t border-gray-100 pt-5">
                <p className="mb-1 text-sm font-semibold text-gray-900">{tx('Brochures & catalogues')}</p>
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
              <Field label={tx('Brand colour')} hint={tx('Used for buttons, highlights and your tagline on your profile')}>
                <div className="flex flex-wrap items-center gap-2.5">
                  {ACCENTS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => set('accentColor', c)}
                      aria-label={tx('Use colour {{colour}}', { colour: c })}
                      aria-pressed={values.accentColor === c}
                      className={cx('flex h-9 w-9 items-center justify-center rounded-full ring-2 ring-offset-2 transition hover:scale-105', values.accentColor === c ? 'ring-gray-900' : 'ring-transparent')}
                      style={{ backgroundColor: c }}
                    >
                      {values.accentColor === c && <Icon d={ICONS.check} className="h-4 w-4 text-white" strokeWidth={3} />}
                    </button>
                  ))}
                  <span className="mx-1 h-6 w-px bg-gray-200" />
                  <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-gray-200 px-2 py-1 text-xs font-medium text-gray-600 hover:border-gray-300">
                    <input type="color" value={values.accentColor || DEFAULT_ACCENT} onChange={(e) => set('accentColor', e.target.value)} className="h-6 w-6 cursor-pointer rounded border-0 bg-transparent p-0" />
                    {tx('Custom')}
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

      <aside className="space-y-4 xl:sticky xl:top-24 xl:self-start">
        <div className="flex items-center justify-between">
          <p className="text-xs font-semibold uppercase tracking-wider text-gray-500">{tx('Live preview')}</p>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-emerald-600">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" /> {tx('Updates as you type')}
          </span>
        </div>
        <StorefrontPreview supplier={supplier} branding={branding} values={values} verifiedBadge={subscription.verifiedBadge} features={features} accent={accent} />
        <BrandChecklist branding={branding} values={values} features={features} upgrade={upgrade} />
      </aside>
    </div>
  )
}

export default BrandSection
