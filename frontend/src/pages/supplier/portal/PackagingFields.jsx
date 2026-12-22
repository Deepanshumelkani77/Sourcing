import { DIMENSION_UNITS, PACKING_UNITS, WEIGHT_UNITS, cbmFromSize, containerLoads } from '../../../utils/packaging'
import { tx } from '../../../utils/portalText'
import { Field, Input, Select } from './ui'

const t = tx
const unitSelect = 'w-[92px] shrink-0'

// Shipping size, weight and CBM of the supplier's standard packing unit
const PackagingFields = ({ value, onChange, error }) => {
  const p = value
  const set = (patch) => {
    const next = { ...p, ...patch }
    // Keep CBM in step with the size whenever all three sides are given
    if (['length', 'width', 'height', 'dimensionUnit'].some((k) => k in patch)) {
      const cbm = cbmFromSize(next)
      if (cbm !== null) next.cbm = String(cbm)
    }
    onChange(next)
  }
  const auto = cbmFromSize(p)
  const loads = containerLoads(p)
  const numProps = { type: 'number', inputMode: 'decimal', min: 0, step: 'any' }

  return (
    <div className="rounded-xl border border-gray-200 bg-gray-50/60 p-4">
      <p className="text-sm font-semibold text-gray-800">{t('Shipping size & weight')}</p>
      <p className="mt-0.5 text-xs text-gray-500">{t('For one standard export package. Used to plan freight and container loading.')}</p>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Field label={t('Packing unit')}>
          <Select value={p.packingUnit} onChange={(e) => set({ packingUnit: e.target.value })} options={PACKING_UNITS} />
        </Field>
        <Field label={t('Units per package')} hint={t('Product units in one package')}>
          <Input {...numProps} step={1} value={p.unitsPerPackage} onChange={(e) => set({ unitsPerPackage: e.target.value })} placeholder="e.g. 10" />
        </Field>
        <Field label={t('Size (L × W × H)')} className="sm:col-span-2">
          <div className="flex items-center gap-1.5">
            <Input {...numProps} className="min-w-0 flex-1 px-2" aria-label={t('Length')} value={p.length} onChange={(e) => set({ length: e.target.value })} placeholder={t('L')} />
            <span className="text-gray-400">×</span>
            <Input {...numProps} className="min-w-0 flex-1 px-2" aria-label={t('Width')} value={p.width} onChange={(e) => set({ width: e.target.value })} placeholder={t('W')} />
            <span className="text-gray-400">×</span>
            <Input {...numProps} className="min-w-0 flex-1 px-2" aria-label={t('Height')} value={p.height} onChange={(e) => set({ height: e.target.value })} placeholder={t('H')} />
            <div className={unitSelect}><Select className="pl-3 pr-8" aria-label={t('Size unit')} value={p.dimensionUnit} onChange={(e) => set({ dimensionUnit: e.target.value })} options={DIMENSION_UNITS} /></div>
          </div>
        </Field>
        <Field label={t('Gross weight')}>
          <div className="flex gap-1.5">
            <Input {...numProps} className="min-w-0 flex-1" value={p.grossWeight} onChange={(e) => set({ grossWeight: e.target.value })} placeholder="e.g. 25" />
            <div className={unitSelect}><Select className="pl-3 pr-8" aria-label={t('Weight unit')} value={p.weightUnit} onChange={(e) => set({ weightUnit: e.target.value })} options={WEIGHT_UNITS} /></div>
          </div>
        </Field>
        <Field label={t('Net weight')}>
          <div className="flex items-center gap-1.5">
            <Input {...numProps} className="min-w-0 flex-1" value={p.netWeight} onChange={(e) => set({ netWeight: e.target.value })} placeholder="e.g. 22" />
            <span className="w-[92px] shrink-0 text-sm text-gray-500">{p.weightUnit}</span>
          </div>
        </Field>
        <Field label={t('CBM per package')} hint={auto !== null ? t('Worked out from the size') : t('Fill in the size, or enter CBM directly')} className="sm:col-span-2">
          <div className="flex items-center gap-1.5">
            <Input {...numProps} className="min-w-0 flex-1" value={p.cbm} onChange={(e) => onChange({ ...p, cbm: e.target.value })} placeholder="e.g. 0.12" />
            <span className="w-[92px] shrink-0 text-sm text-gray-500">m³</span>
          </div>
        </Field>
      </div>

      {error && <p className="mt-3 text-xs font-medium text-red-600">{t(error)}</p>}

      {loads.length > 0 && (
        <div className="mt-4">
          <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{t('Approx. container load (by volume)')}</p>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            {loads.map((c) => (
              <div key={c.key} className="rounded-lg border border-gray-200 bg-white px-3 py-2">
                <p className="text-xs text-gray-500">{c.label} · {c.cbm} CBM</p>
                <p className="text-sm font-semibold text-gray-900">{c.packages.toLocaleString('en-US')} {t('packages')}</p>
                {c.units !== null && <p className="text-xs text-gray-500">≈ {c.units.toLocaleString('en-US')} {t('units')}</p>}
              </div>
            ))}
          </div>
          <p className="mt-1.5 text-[11px] text-gray-400">{t('Estimate only. Actual loading depends on stacking and the container weight limit.')}</p>
        </div>
      )}
    </div>
  )
}

export default PackagingFields
