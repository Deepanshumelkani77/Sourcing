// Shipping size, weight and CBM for a supplier's standard packing unit.
export const PACKING_UNITS = ['Carton', 'Pallet', 'Wooden crate', 'Wooden case', 'Bag', 'Drum', 'Roll', 'Bundle', 'Set', 'Piece']
export const DIMENSION_UNITS = ['cm', 'mm', 'm', 'in']
export const WEIGHT_UNITS = ['kg', 'lb']

// Usable volume of common containers in CBM (indicative)
export const CONTAINERS = [
  { key: '20GP', label: "20' GP", cbm: 28 },
  { key: '40GP', label: "40' GP", cbm: 58 },
  { key: '40HQ', label: "40' HQ", cbm: 68 }
]

const TO_METRES = { cm: 0.01, mm: 0.001, m: 1, in: 0.0254 }

export const emptyPackaging = () => ({
  packingUnit: 'Carton', unitsPerPackage: '', length: '', width: '', height: '', dimensionUnit: 'cm',
  cbm: '', grossWeight: '', netWeight: '', weightUnit: 'kg'
})

const num = (v) => (v === '' || v === null || v === undefined || Number.isNaN(Number(v)) ? null : Number(v))

// CBM of one package from its size, or null until all three sides are filled in
export const cbmFromSize = ({ length, width, height, dimensionUnit = 'cm' }) => {
  const [l, w, h] = [num(length), num(width), num(height)]
  if (!l || !w || !h) return null
  const f = TO_METRES[dimensionUnit] || 0.01
  return Math.round(l * f * w * f * h * f * 10000) / 10000
}

// How many packages (and product units) fit in each container, by volume
export const containerLoads = (p) => {
  const cbm = num(p.cbm)
  if (!cbm || cbm <= 0) return []
  const per = num(p.unitsPerPackage)
  return CONTAINERS.map((c) => {
    const packages = Math.floor(c.cbm / cbm)
    return { ...c, packages, units: per ? packages * per : null }
  })
}

export const fromPackaging = (p = {}) => {
  const e = emptyPackaging()
  return Object.fromEntries(Object.keys(e).map((k) => [k, p?.[k] === null || p?.[k] === undefined ? e[k] : p[k]]))
}

// Numbers as numbers, blanks as null, before saving
export const cleanPackaging = (p) => {
  const out = { ...p }
  ;['unitsPerPackage', 'length', 'width', 'height', 'cbm', 'grossWeight', 'netWeight'].forEach((k) => { out[k] = num(p[k]) })
  return out
}

export const packagingErrors = (p) => {
  const bad = ['unitsPerPackage', 'length', 'width', 'height', 'cbm', 'grossWeight', 'netWeight'].filter((k) => p[k] !== '' && p[k] !== null && (Number.isNaN(Number(p[k])) || Number(p[k]) < 0))
  if (bad.length) return 'Size, weight and CBM must be positive numbers'
  const g = num(p.grossWeight), n = num(p.netWeight)
  if (g !== null && n !== null && n > g) return 'Net weight cannot be more than gross weight'
  return ''
}

const fmt = (n, d = 2) => Number(n).toLocaleString('en-US', { maximumFractionDigits: d })

// One-line summary, e.g. "Carton of 10 pcs · 60 × 40 × 50 cm · 0.12 CBM · G.W. 25 kg · N.W. 22 kg"
export const packagingSummary = (p, t = (x) => x) => {
  if (!p) return ''
  const parts = []
  if (p.packingUnit && (p.unitsPerPackage || p.length || p.cbm || p.grossWeight)) {
    parts.push(p.unitsPerPackage ? `${t(p.packingUnit)} × ${fmt(p.unitsPerPackage, 0)} ${t('units')}` : t(p.packingUnit))
  }
  if (p.length && p.width && p.height) parts.push(`${fmt(p.length)} × ${fmt(p.width)} × ${fmt(p.height)} ${p.dimensionUnit || 'cm'}`)
  if (p.cbm) parts.push(`${fmt(p.cbm, 4)} CBM`)
  if (p.grossWeight) parts.push(`${t('G.W.')} ${fmt(p.grossWeight)} ${p.weightUnit || 'kg'}`)
  if (p.netWeight) parts.push(`${t('N.W.')} ${fmt(p.netWeight)} ${p.weightUnit || 'kg'}`)
  return parts.join(' · ')
}
