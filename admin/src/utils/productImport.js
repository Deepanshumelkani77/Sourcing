// Bulk product upload: spreadsheet columns, template, file reading and row checks.
// The columns and rules match the product form (utils/supplierProductForm.js) and the
// server rules in backend/utils/supplierProductFields.js, so a row that passes here saves.
// The same file is used by the website supplier portal and the admin panel.

export const INCOTERMS = ['EXW', 'FCA', 'FOB', 'CFR', 'CIF', 'CPT', 'CIP', 'DAP', 'DPU', 'DDP']
const BIS = { applicable: 'Applicable', not_applicable: 'Not applicable' }
const YES = /^(yes|y|true|1|是|有)$/i
const NO = /^(no|n|false|0|否|无|没有)$/i

/**
 * Columns of the upload sheet. type: text | long | number | int | bool | enum | list | specs
 * `max` is the server's length limit. Options are filled in by makeColumns().
 */
const BASE_COLUMNS = [
  { key: 'productName', header: 'Product name', required: true, type: 'text', max: 200, width: 32, example: 'Automatic liquid filling machine', help: 'The name buyers will see.' },
  { key: 'category', header: 'Category', required: true, type: 'text', max: 120, width: 24, list: 'categories', example: 'Packaging Machinery', help: 'Choose from the list or type your own.' },
  { key: 'subCategory', header: 'Sub category', required: true, type: 'text', max: 120, width: 24, list: 'subCategories', example: 'Filling Machines', help: 'The product type within the category.' },
  { key: 'modelNumber', header: 'Model number', type: 'text', max: 120, width: 16, example: 'FM-4H', help: 'Optional.' },
  { key: 'brandName', header: 'Brand', type: 'text', max: 120, width: 16, example: '', help: 'Optional.' },
  { key: 'shortDescription', header: 'Short description', required: true, type: 'long', max: 500, width: 40, example: 'Servo-driven 4-head filler for oils and sauces, 500–2,000 bottles per hour.', help: 'One or two sentences, up to 500 characters.' },
  { key: 'description', header: 'Full description', type: 'long', max: 5000, width: 40, example: '', help: 'Optional, up to 5,000 characters.' },
  { key: 'features', header: 'Key features', type: 'list', max: 300, width: 36, example: '4 filling heads | ±0.5% accuracy | Touch-screen PLC', help: 'Separate several with | (up to 30).' },
  { key: 'specifications', header: 'Specifications', type: 'specs', width: 36, example: 'Power: 2 kW; Material: SUS304; Weight: 450 kg', help: 'Write "Label: value" pairs separated by ; (up to 40).' },
  { key: 'applications', header: 'Applications', type: 'list', max: 300, width: 28, example: 'Edible oil | Sauces', help: 'Separate several with |.' },
  { key: 'packageContents', header: 'Package contents', type: 'list', max: 300, width: 28, example: 'Main machine | Spare parts kit', help: 'Separate several with |.' },
  { key: 'moq', header: 'MOQ', required: true, type: 'number', width: 10, example: '1', help: 'Minimum order quantity, a number.' },
  { key: 'moqUnit', header: 'MOQ unit', required: true, type: 'enum', options: 'moqUnits', width: 12, example: 'sets', help: 'Choose from the list.' },
  { key: 'monthlyCapacity', header: 'Monthly capacity', required: true, type: 'text', max: 120, width: 20, example: '30 sets / month', help: 'How much you can make per month.' },
  { key: 'leadTimeDays', header: 'Lead time (days)', required: true, type: 'int', width: 14, example: '25', help: 'Days from deposit to ready for shipment, a whole number.' },
  { key: 'indicativePrice', header: 'Indicative price', type: 'number', width: 14, example: '6800', help: 'Price per MOQ unit, numbers only.' },
  { key: 'currency', header: 'Currency', type: 'enum', options: 'currencies', width: 10, example: 'USD', help: 'Choose from the list. Leave blank for USD.' },
  { key: 'incoterm', header: 'Incoterm', type: 'enum', options: 'incoterms', width: 10, example: 'FOB', help: 'Choose from the list.' },
  { key: 'portOfLoading', header: 'Port of loading', type: 'text', max: 120, width: 18, list: 'ports', example: 'Ningbo', help: 'Choose from the list or type your own.' },
  { key: 'hsCode', header: 'HS code', type: 'text', max: 20, width: 12, example: '8422.30', help: 'Optional. Kept as text so leading zeros stay.' },
  { key: 'countryOfOrigin', header: 'Country of origin', type: 'text', max: 80, width: 16, example: 'China', help: 'Leave blank to use the company country.' },
  { key: 'customization', header: 'Customization available', type: 'bool', width: 14, example: 'Yes', help: 'Yes or No.' },
  { key: 'customizationDetails', header: 'Customization details', type: 'long', max: 500, width: 30, example: 'Voltage and nozzle size on request', help: 'Used only when customization is Yes.' },
  { key: 'sampleAvailable', header: 'Samples available', type: 'bool', width: 12, example: 'Yes', help: 'Yes or No.' },
  { key: 'sampleCost', header: 'Sample cost', type: 'number', width: 12, example: '500', help: 'Used only when samples are available.' },
  { key: 'bisStatus', header: 'BIS certification', type: 'enum', options: 'bis', width: 16, example: 'Not applicable', help: 'Indian BIS: Applicable, Not applicable, or blank if not sure.' },
  { key: 'bisStandard', header: 'BIS standard (IS no.)', type: 'text', max: 120, width: 16, example: '', help: 'Required when BIS is Applicable, e.g. IS 13252.' },
  { key: 'bisLicenseNumber', header: 'BIS licence no.', type: 'text', max: 80, width: 16, example: '', help: 'Optional.' },
  { key: 'packagingDetails', header: 'Packaging details', type: 'long', max: 1000, width: 28, example: 'Wooden case, 1 set per case', help: 'Optional.' },
  { key: 'warranty', header: 'Warranty', type: 'text', max: 300, width: 14, example: '12 months', help: 'Optional.' },
  { key: 'notes', header: 'Notes', type: 'long', max: 2000, width: 28, example: '', help: 'Optional.' }
]
const ADMIN_COLUMNS = [
  { key: 'isPreferred', header: 'Preferred supplier for product', type: 'bool', width: 16, example: 'No', help: 'Yes marks this supplier as preferred for the product.' }
]

// Older CSV headings (camelCase and short forms) still map onto the columns
const ALIASES = {
  product: 'productName', name: 'productName', productname: 'productName',
  subcategory: 'subCategory', sub: 'subCategory', model: 'modelNumber', modelno: 'modelNumber', brand: 'brandName', brandname: 'brandName',
  shortdesc: 'shortDescription', summary: 'shortDescription', fulldescription: 'description', features: 'features', keyfeatures: 'features',
  specs: 'specifications', unit: 'moqUnit', capacity: 'monthlyCapacity', leadtime: 'leadTimeDays', leadtimedays: 'leadTimeDays',
  price: 'indicativePrice', unitprice: 'indicativePrice', port: 'portOfLoading', hs: 'hsCode', origin: 'countryOfOrigin',
  customizable: 'customization', customizationavailable: 'customization', samples: 'sampleAvailable', packaging: 'packagingDetails',
  bis: 'bisStatus', biscertification: 'bisStatus', bisstandard: 'bisStandard', bisstandardisno: 'bisStandard', bislicenceno: 'bisLicenseNumber', bislicenseno: 'bisLicenseNumber',
  preferred: 'isPreferred', preferredsupplierforproduct: 'isPreferred'
}

export const makeColumns = ({ admin = false, moqUnits, currencies, ports = [], categories = [], subCategories = [] }) => {
  const options = {
    moqUnits,
    currencies,
    incoterms: INCOTERMS,
    bis: Object.values(BIS)
  }
  const lists = { categories, subCategories, ports }
  return [...BASE_COLUMNS, ...(admin ? ADMIN_COLUMNS : [])].map((c) => ({
    ...c,
    options: c.options ? options[c.options] : undefined,
    suggestions: c.list ? lists[c.list] || [] : undefined
  }))
}

const squash = (s) => String(s || '').toLowerCase().replace(/\(.*?\)|\*/g, '').replace(/[^a-z]/g, '')

// Header cell -> column key (or null when the column is not recognised)
export const keyForHeader = (header, columns) => {
  const h = squash(header)
  if (!h) return null
  const byHeader = columns.find((c) => squash(c.header) === h || squash(c.key) === h)
  if (byHeader) return byHeader.key
  const alias = ALIASES[h]
  return alias && columns.some((c) => c.key === alias) ? alias : null
}

/* ------------------------------------------------------------------ */
/* Reading files                                                       */
/* ------------------------------------------------------------------ */

// RFC 4180 CSV: quoted fields, escaped quotes, separators and line breaks inside quotes.
// The separator (comma, semicolon or tab) is taken from the header line.
export const parseCsv = (input) => {
  const text = String(input).replace(/^\uFEFF/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] || ''
  const sep = [',', ';', '\t'].map((s) => [s, firstLine.split(s).length]).sort((a, b) => b[1] - a[1])[0][0]
  const rows = []
  let row = []
  let field = ''
  let quoted = false
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i]
    if (quoted) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i += 1 }
      else if (c === '"') quoted = false
      else field += c
    } else if (c === '"') quoted = true
    else if (c === sep) { row.push(field); field = '' }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i += 1
      row.push(field); rows.push(row); row = []; field = ''
    } else field += c
  }
  if (field || row.length) { row.push(field); rows.push(row) }
  return rows
}

const cellText = (cell) => {
  const v = cell?.value
  if (v === null || v === undefined) return ''
  if (typeof v === 'object') {
    if (v instanceof Date) return v.toISOString().slice(0, 10)
    if (Array.isArray(v.richText)) return v.richText.map((r) => r.text).join('')
    if ('result' in v) return v.result === null || v.result === undefined ? '' : String(v.result)
    if ('text' in v) return String(v.text)
    if ('error' in v) return ''
  }
  return String(v)
}

const sheetRows = (ws) => {
  const rows = []
  ws.eachRow({ includeEmpty: true }, (row, n) => {
    const cells = []
    for (let i = 1; i <= ws.columnCount; i += 1) cells.push(cellText(row.getCell(i)))
    rows[n - 1] = cells
  })
  return Array.from(rows, (r) => r || [])
}

export class ImportError extends Error {}

/**
 * Reads an .xlsx or .csv file into { rows: [{ line, values }], unknown: [headers], sheet }.
 * `line` is the spreadsheet row number, so messages point at the right row.
 */
export const readProductFile = async (file, columns) => {
  const name = file.name.toLowerCase()
  let table
  let sheet = ''
  if (name.endsWith('.csv') || name.endsWith('.txt')) {
    table = parseCsv(await file.text())
  } else if (name.endsWith('.xlsx')) {
    const { default: ExcelJS } = await import('exceljs')
    const wb = new ExcelJS.Workbook()
    try {
      await wb.xlsx.load(await file.arrayBuffer())
    } catch {
      throw new ImportError('The Excel file could not be opened. Save it as .xlsx and try again.')
    }
    const ws = wb.getWorksheet('Products') || wb.worksheets.find((w) => w.state !== 'hidden' && w.name !== 'Instructions' && w.name !== 'Example')
    if (!ws) throw new ImportError('The Excel file has no Products sheet.')
    sheet = ws.name
    table = sheetRows(ws)
  } else if (name.endsWith('.xls')) {
    throw new ImportError('Old .xls files are not supported. In Excel choose File → Save as → Excel Workbook (.xlsx).')
  } else {
    throw new ImportError('Choose an Excel (.xlsx) or CSV file.')
  }

  // The header is the first of the top rows that names the product name column
  const headerIndex = table.slice(0, 10).findIndex((r) => r.some((h) => keyForHeader(h, columns) === 'productName'))
  if (headerIndex < 0) throw new ImportError('No "Product name" column found. Use the template so the columns are recognised.')
  const header = table[headerIndex]
  const keys = header.map((h) => keyForHeader(h, columns))
  const seen = new Set()
  keys.forEach((k, i) => { if (k && seen.has(k)) keys[i] = null; else if (k) seen.add(k) })
  const missingRequired = columns.filter((c) => c.required && !keys.includes(c.key)).map((c) => c.header)
  if (missingRequired.length) throw new ImportError(`Missing required columns: ${missingRequired.join(', ')}.`)

  const rows = []
  table.slice(headerIndex + 1).forEach((cells, i) => {
    if (!cells.some((x) => String(x).trim())) return
    const values = {}
    keys.forEach((k, j) => { if (k) values[k] = String(cells[j] ?? '').replace(/\u00A0/g, ' ').trim() })
    rows.push({ line: headerIndex + i + 2, values })
  })
  const unknown = header.filter((h, i) => String(h).trim() && !keys[i])
  return { rows, unknown, sheet }
}

/* ------------------------------------------------------------------ */
/* Checking rows                                                       */
/* ------------------------------------------------------------------ */

const toNumber = (raw) => {
  const s = String(raw).replace(/[\s,]/g, '')
  if (!/^\d*\.?\d+$/.test(s)) return null
  return Number(s)
}
const pick = (raw, options) => options.find((o) => o.toLowerCase() === String(raw).trim().toLowerCase())
const splitList = (raw) => String(raw).split(/\s*[|\n]\s*/).map((x) => x.trim()).filter(Boolean)

// "Label: value; Label: value" (or one per line) -> [{ label, value }]
export const parseSpecText = (raw) =>
  String(raw || '')
    .split(/\r?\n|;/)
    .map((l) => l.trim())
    .filter(Boolean)
    .map((line) => {
      const m = line.match(/^([^:：]{1,60})[:：]\s*(.+)$/)
      return m ? { label: m[1].trim(), value: m[2].trim() } : { label: 'Specification', value: line }
    })

const productKey = (name, model) => `${String(name || '').trim().toLowerCase()}|${String(model || '').trim().toLowerCase()}`

/**
 * Checks every row and builds the request body for the valid ones.
 * Returns rows with { line, values, body, errors: [{ field, code, vars }], warnings: [...] }.
 * `existing` are products already in the catalogue (to stop duplicates).
 */
export const checkRows = (rows, columns, { existing = [], categories = [] } = {}) => {
  const byKey = Object.fromEntries(columns.map((c) => [c.key, c]))
  const known = new Set(existing.map((p) => productKey(p.productName, p.modelNumber)))
  const inFile = new Map()

  return rows.map(({ line, values }) => {
    const errors = []
    const warnings = []
    const err = (field, code, vars = {}) => errors.push({ field, code, vars })
    const warn = (field, code, vars = {}) => warnings.push({ field, code, vars })
    const out = {}

    columns.forEach((c) => {
      const raw = values[c.key] ?? ''
      if (!raw) {
        if (c.required) err(c.key, 'required')
        return
      }
      switch (c.type) {
        case 'number':
        case 'int': {
          const n = toNumber(raw)
          if (n === null) return err(c.key, 'number', { value: raw })
          if (c.type === 'int' && !Number.isInteger(n)) return err(c.key, 'int', { value: raw })
          if (c.key === 'moq' && n <= 0) return err(c.key, 'positive')
          out[c.key] = n
          return
        }
        case 'bool':
          if (YES.test(raw)) out[c.key] = true
          else if (NO.test(raw)) out[c.key] = false
          else err(c.key, 'yesno', { value: raw })
          return
        case 'enum': {
          const v = pick(raw, c.options || [])
          if (!v) return err(c.key, 'choice', { value: raw, options: (c.options || []).join(', ') })
          out[c.key] = v
          return
        }
        case 'list': {
          const items = splitList(raw)
          if (items.length > 30) err(c.key, 'tooMany', { max: 30 })
          const long = items.find((x) => x.length > c.max)
          if (long) err(c.key, 'itemTooLong', { max: c.max })
          out[c.key] = items
          return
        }
        case 'specs': {
          const specs = parseSpecText(raw)
          if (specs.length > 40) err(c.key, 'tooMany', { max: 40 })
          if (specs.some((s) => s.label.length > 80 || s.value.length > 500)) err(c.key, 'specTooLong')
          if (specs.some((s) => s.label === 'Specification')) warn(c.key, 'specNoLabel')
          out.specs = specs
          out.specifications = raw.length > 5000 ? raw.slice(0, 5000) : raw
          return
        }
        default:
          if (c.max && raw.length > c.max) return err(c.key, 'tooLong', { max: c.max, length: raw.length })
          out[c.key] = raw
      }
    })

    // Match an existing catalogue category written in a different case
    if (out.category) out.category = categories.find((x) => x.toLowerCase() === out.category.toLowerCase()) || out.category

    if (out.bisStatus === BIS.applicable && !out.bisStandard) err('bisStandard', 'bisStandard')
    if (out.customizationDetails && out.customization !== true) warn('customizationDetails', 'ignoredCustomization')
    if (out.sampleCost !== undefined && out.sampleAvailable !== true) warn('sampleCost', 'ignoredSample')

    if (out.productName) {
      const k = productKey(out.productName, out.modelNumber)
      if (known.has(k)) err('productName', 'exists')
      else if (inFile.has(k)) err('productName', 'duplicate', { line: inFile.get(k) })
      else inFile.set(k, line)
    }

    let body = null
    if (!errors.length) {
      const bisStatus = out.bisStatus === BIS.applicable ? 'applicable' : out.bisStatus === BIS.not_applicable ? 'not_applicable' : ''
      body = {
        productName: out.productName,
        category: out.category,
        subCategory: out.subCategory,
        modelNumber: out.modelNumber || '',
        brandName: out.brandName || '',
        shortDescription: out.shortDescription,
        description: out.description || '',
        features: out.features || [],
        applications: out.applications || [],
        packageContents: out.packageContents || [],
        specs: out.specs || [],
        specifications: out.specifications || '',
        moq: out.moq,
        moqUnit: out.moqUnit,
        monthlyCapacity: out.monthlyCapacity,
        leadTimeDays: out.leadTimeDays,
        indicativePrice: out.indicativePrice ?? '',
        currency: out.currency || 'USD',
        incoterm: out.incoterm || '',
        portOfLoading: out.portOfLoading || '',
        hsCode: out.hsCode || '',
        countryOfOrigin: out.countryOfOrigin || '',
        customization: !!out.customization,
        customizationDetails: out.customization ? out.customizationDetails || '' : '',
        sampleAvailable: !!out.sampleAvailable,
        sampleCost: out.sampleAvailable ? out.sampleCost ?? '' : '',
        bis: { status: bisStatus, standard: bisStatus === 'applicable' ? out.bisStandard || '' : '', licenseNumber: bisStatus === 'applicable' ? out.bisLicenseNumber || '' : '', note: '' },
        packagingDetails: out.packagingDetails || '',
        warranty: out.warranty || '',
        notes: out.notes || ''
      }
      if (byKey.isPreferred) body.isPreferred = !!out.isPreferred
    }
    return { line, values, body, errors, warnings }
  })
}

// Message templates for row problems ({{field}} is the column heading)
export const MESSAGES = {
  required: '{{field}} is required',
  number: '{{field}} must be a number (got "{{value}}")',
  int: '{{field}} must be a whole number (got "{{value}}")',
  positive: '{{field}} must be more than 0',
  yesno: '{{field}} must be Yes or No (got "{{value}}")',
  choice: '{{field}} must be one of: {{options}} (got "{{value}}")',
  tooLong: '{{field}} is too long ({{length}} characters, max {{max}})',
  tooMany: '{{field}} has too many items (max {{max}})',
  itemTooLong: 'An item in {{field}} is longer than {{max}} characters',
  specTooLong: 'A specification label or value is too long (max 80 / 500 characters)',
  specNoLabel: 'Some specifications have no "Label:" and are saved as "Specification"',
  bisStandard: 'Enter the BIS standard (IS number) when BIS is Applicable',
  ignoredCustomization: 'Customization details are ignored because customization is not Yes',
  ignoredSample: 'Sample cost is ignored because samples available is not Yes',
  exists: 'This product (same name and model) is already in the catalogue',
  duplicate: 'Same product (name and model) as row {{line}}',
  server: '{{message}}'
}

const fill = (s, vars) => String(s).replace(/{{(\w+)}}/g, (_, k) => (vars[k] === undefined ? '' : vars[k]))

// Human text for one problem; `t` translates templates and headings (portal) or passes them through (admin)
export const describe = (problem, columns, t = (s, v) => fill(s, v || {})) => {
  const col = columns.find((c) => c.key === problem.field)
  const field = col ? t(col.header) : problem.field
  return t(MESSAGES[problem.code] || problem.code, { ...problem.vars, field })
}

/* ------------------------------------------------------------------ */
/* Template and error report                                           */
/* ------------------------------------------------------------------ */

const colLetter = (n) => {
  let s = ''
  for (let x = n; x > 0; x = Math.floor((x - 1) / 26)) s = String.fromCharCode(65 + ((x - 1) % 26)) + s
  return s
}

const TYPE_TEXT = {
  text: 'Text', long: 'Text', number: 'Number', int: 'Whole number', bool: 'Yes / No', enum: 'Choose from list', list: 'List, separated by |', specs: 'Label: value; Label: value'
}

/** Builds the Excel template (Products sheet with dropdowns, Instructions, Example) as a Blob. */
export const buildTemplate = async (columns, { maxRows = 500, title = 'Product upload template' } = {}) => {
  const { default: ExcelJS } = await import('exceljs')
  const wb = new ExcelJS.Workbook()
  wb.creator = 'Supplier portal'
  wb.created = new Date()

  const RED = 'FFF41703'
  const ws = wb.addWorksheet('Products', { views: [{ state: 'frozen', ySplit: 1 }] })
  const lists = wb.addWorksheet('Lists', { state: 'veryHidden' })
  const ins = wb.addWorksheet('Instructions')
  const ex = wb.addWorksheet('Example')

  ws.columns = columns.map((c) => ({ header: c.required ? `${c.header} *` : c.header, key: c.key, width: c.width || 16 }))
  const head = ws.getRow(1)
  head.height = 30
  head.eachCell((cell, i) => {
    const c = columns[i - 1]
    cell.font = { bold: true, color: { argb: c.required ? 'FFFFFFFF' : 'FF1F2937' } }
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: c.required ? RED : 'FFF3F4F6' } }
    cell.alignment = { vertical: 'middle', wrapText: true }
    cell.border = { bottom: { style: 'thin', color: { argb: 'FFD1D5DB' } } }
    cell.note = `${c.required ? 'Required. ' : ''}${TYPE_TEXT[c.type]}. ${c.help}${c.example ? `\nExample: ${c.example}` : ''}`
  })

  // Dropdown lists live on a hidden sheet so long lists work in every Excel version
  let listCol = 0
  const listRange = (values) => {
    listCol += 1
    const L = colLetter(listCol)
    values.forEach((v, i) => { lists.getCell(`${L}${i + 1}`).value = v })
    return `Lists!$${L}$1:$${L}$${Math.max(values.length, 1)}`
  }
  const last = maxRows + 1
  columns.forEach((c, i) => {
    const L = colLetter(i + 1)
    const range = `${L}2:${L}${last}`
    const label = c.header
    if (c.type === 'enum' || c.type === 'bool') {
      const values = c.type === 'bool' ? ['Yes', 'No'] : c.options
      ws.dataValidations.add(range, {
        type: 'list', allowBlank: true, formulae: [listRange(values)],
        showErrorMessage: true, errorStyle: 'stop', errorTitle: label, error: `Choose one of: ${values.join(', ')}`
      })
    } else if (c.suggestions?.length) {
      ws.dataValidations.add(range, {
        type: 'list', allowBlank: true, formulae: [listRange(c.suggestions)],
        showErrorMessage: true, errorStyle: 'information', errorTitle: label, error: 'Not in the list. Keep it if this is a new value.'
      })
    } else if (c.type === 'number' || c.type === 'int') {
      ws.dataValidations.add(range, {
        type: c.type === 'int' ? 'whole' : 'decimal', operator: 'greaterThanOrEqual', allowBlank: true, formulae: [0],
        showErrorMessage: true, errorStyle: 'stop', errorTitle: label, error: c.type === 'int' ? 'Enter a whole number, 0 or more.' : 'Enter a number, 0 or more.'
      })
    } else if (c.max && c.type !== 'list' && c.type !== 'specs') {
      ws.dataValidations.add(range, {
        type: 'textLength', operator: 'lessThanOrEqual', allowBlank: true, formulae: [c.max],
        showErrorMessage: true, errorStyle: 'stop', errorTitle: label, error: `Up to ${c.max} characters.`
      })
    }
    // Text columns (HS code, model number) keep leading zeros
    if (!['number', 'int'].includes(c.type)) ws.getColumn(i + 1).numFmt = '@'
    if (['long', 'list', 'specs'].includes(c.type)) ws.getColumn(i + 1).alignment = { wrapText: true, vertical: 'top' }
  })

  // Instructions
  ins.columns = [{ width: 30 }, { width: 12 }, { width: 26 }, { width: 70 }, { width: 44 }]
  ins.addRow([title]).font = { bold: true, size: 14 }
  ;[
    '1. Fill in one product per row on the "Products" sheet. Do not rename or reorder the headings.',
    '2. Red headings are required. Use the dropdowns where offered; the "Example" sheet shows a filled-in row.',
    '3. Separate several features, applications or package contents with |. Write specifications as "Label: value; Label: value".',
    `4. Up to ${maxRows} products per file. Save as .xlsx (or CSV UTF-8) and upload it. Images are added to each product afterwards.`,
    '5. Every row is checked before anything is saved, so you can fix problems and upload again.'
  ].forEach((l) => ins.addRow([l]))
  ins.addRow([])
  const th = ins.addRow(['Column', 'Required', 'Format', 'Rules', 'Example'])
  th.eachCell((c) => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1F2937' } } })
  columns.forEach((c) => {
    const rules = [c.help, c.options ? `Allowed: ${c.options.join(', ')}` : '', c.max && c.type !== 'list' ? `Max ${c.max} characters.` : ''].filter(Boolean).join(' ')
    const r = ins.addRow([c.header, c.required ? 'Yes' : '', TYPE_TEXT[c.type], rules, c.example || ''])
    r.alignment = { wrapText: true, vertical: 'top' }
    if (c.required) r.getCell(2).font = { bold: true, color: { argb: RED } }
  })

  // Example
  ex.columns = columns.map((c) => ({ header: c.header, width: c.width || 16 }))
  ex.getRow(1).font = { bold: true }
  ex.addRow(columns.map((c) => c.example || '')).alignment = { wrapText: true, vertical: 'top' }

  const buffer = await wb.xlsx.writeBuffer()
  return new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
}

const csvCell = (v) => {
  const s = String(v ?? '')
  return /[",\n\r;]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

/** CSV of the rows that need fixing, with a "Problems" column, ready to correct and upload again. */
export const errorReport = (rows, columns, t) => {
  const lines = [['Row', ...columns.map((c) => c.header), 'Problems'].map(csvCell).join(',')]
  rows.forEach((r) => {
    lines.push([r.line, ...columns.map((c) => r.values[c.key] ?? ''), r.errors.map((e) => describe(e, columns, t)).join(' | ')].map(csvCell).join(','))
  })
  return new Blob(['\uFEFF' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' })
}

export const downloadBlob = (blob, filename) => {
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}
