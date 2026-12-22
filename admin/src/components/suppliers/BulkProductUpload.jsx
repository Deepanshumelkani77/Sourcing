import { useEffect, useMemo, useRef, useState } from 'react'
import { ImportError, buildTemplate, checkRows, describe, downloadBlob, errorReport, readProductFile } from '../../utils/productImport'
import { Button, Modal, toast } from './ui'

const t = (s, vars) => (vars ? String(s).replace(/{{(\w+)}}/g, (m, k) => (k in vars ? String(vars[k] ?? '') : m)) : s)

const STATUS = {
  ready: { label: 'Ready', cls: 'bg-emerald-50 text-emerald-700 ring-emerald-200' },
  warning: { label: 'Ready · check', cls: 'bg-amber-50 text-amber-700 ring-amber-200' },
  error: { label: 'Needs fixing', cls: 'bg-red-50 text-red-700 ring-red-200' }
}
const statusOf = (r) => (r.errors.length ? 'error' : r.warnings.length ? 'warning' : 'ready')

const UploadIcon = () => (
  <svg className="h-10 w-10 text-gray-400" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2" /><path d="M12 4v12" /><path d="M7 9l5-5 5 5" />
  </svg>
)

/**
 * Bulk product upload: download the Excel template, upload a filled .xlsx/.csv, review every
 * row (nothing is saved until then), import the ready rows and see what the server saved.
 *
 * submit(items) gets [{ line, body }] and resolves to { created, skipped, errors: [{ line, message }] }.
 */
const BulkProductUpload = ({ open, onClose, columns, existing = [], categories = [], maxRows = 50, remaining, submit, onDone, templateName = 'product-upload-template' }) => {
  const [step, setStep] = useState('upload') // upload | review | done
  const [file, setFile] = useState(null)
  const [rows, setRows] = useState([])
  const [unknown, setUnknown] = useState([])
  const [filter, setFilter] = useState('all')
  const [reading, setReading] = useState(false)
  const [importing, setImporting] = useState(false)
  const [templateBusy, setTemplateBusy] = useState(false)
  const [result, setResult] = useState(null)
  const [drag, setDrag] = useState(false)
  const inputRef = useRef(null)

  useEffect(() => {
    if (!open) return
    setStep('upload'); setFile(null); setRows([]); setUnknown([]); setFilter('all'); setResult(null)
  }, [open])

  const counts = useMemo(() => {
    const c = { all: rows.length, ready: 0, warning: 0, error: 0 }
    rows.forEach((r) => { c[statusOf(r)] += 1 })
    return c
  }, [rows])
  const importable = rows.filter((r) => !r.errors.length)
  const limited = remaining !== undefined && remaining !== null ? Math.max(0, remaining) : Infinity
  const toImport = importable.slice(0, limited)
  const shown = filter === 'all' ? rows : rows.filter((r) => statusOf(r) === filter)

  const read = async (f) => {
    if (!f) return
    if (f.size > 10 * 1024 * 1024) return toast(t('The file is larger than 10 MB'), 'error')
    setReading(true)
    try {
      const out = await readProductFile(f, columns)
      if (!out.rows.length) throw new ImportError('No product rows found. Fill in the rows below the headings and try again.')
      if (out.rows.length > maxRows) throw new ImportError(t('This file has {{n}} products. Upload up to {{max}} at a time.', { n: out.rows.length, max: maxRows }))
      setRows(checkRows(out.rows, columns, { existing, categories }))
      setUnknown(out.unknown)
      setFile(f)
      setFilter('all')
      setStep('review')
    } catch (err) {
      toast(err instanceof ImportError ? t(err.message) : t('The file could not be read. Use the template and save it as .xlsx or CSV UTF-8.'), 'error')
    } finally {
      setReading(false)
      if (inputRef.current) inputRef.current.value = ''
    }
  }

  const downloadTemplate = async () => {
    setTemplateBusy(true)
    try {
      downloadBlob(await buildTemplate(columns, { maxRows, title: t('Product upload template') }), `${templateName}.xlsx`)
    } catch {
      toast(t('Could not create the template. Please try again.'), 'error')
    } finally {
      setTemplateBusy(false)
    }
  }

  const runImport = async () => {
    if (!toImport.length) return
    setImporting(true)
    try {
      const res = await submit(toImport.map((r) => ({ line: r.line, body: r.body })))
      setResult({ created: res.created || 0, skipped: res.skipped || 0, errors: res.errors || [], notSent: importable.length - toImport.length })
      setStep('done')
      if (res.created) onDone?.()
    } catch (err) {
      const data = err?.response?.data
      if (data?.data?.errors) {
        setResult({ created: data.data.created || 0, skipped: data.data.skipped || 0, errors: data.data.errors, notSent: 0 })
        setStep('done')
      } else {
        toast(data?.message ? t(data.message) : t('The upload failed. Nothing was saved, please try again.'), 'error')
      }
    } finally {
      setImporting(false)
    }
  }

  const downloadProblems = () => {
    const bad = rows.filter((r) => r.errors.length)
    downloadBlob(errorReport(bad, columns, t), `${templateName}-to-fix.csv`)
  }
  const downloadServerProblems = () => {
    const byLine = new Map(rows.map((r) => [r.line, r]))
    const bad = result.errors.map((e) => ({ ...(byLine.get(e.line) || { line: e.line, values: {} }), errors: [{ field: '', code: 'server', vars: { message: t(e.message) } }] }))
    downloadBlob(errorReport(bad, columns, t), `${templateName}-not-saved.csv`)
  }

  const busy = reading || importing
  const productCell = (r) => r.values.productName || <span className="italic text-red-600">{t('No product name')}</span>

  const footer = (
    <>
      {step === 'review' && <Button variant="secondary" onClick={() => setStep('upload')} disabled={busy}>{t('Choose another file')}</Button>}
      <Button variant="secondary" onClick={onClose} disabled={busy}>{step === 'done' ? t('Close') : t('Cancel')}</Button>
      {step === 'review' && (
        <Button icon="upload" loading={importing} disabled={!toImport.length} onClick={runImport}>
          {t('Import {{n}} products', { n: toImport.length })}
        </Button>
      )}
    </>
  )

  return (
    <Modal open={open} onClose={() => !busy && onClose()} size="lg" title={t('Bulk product upload')}
      subtitle={remaining !== undefined && remaining !== null
        ? t('Up to {{max}} products per file · {{n}} more products fit in your plan', { max: maxRows, n: Math.max(0, remaining) })
        : t('Up to {{max}} products per file', { max: maxRows })}
      footer={footer}
    >
      {step === 'upload' && (
        <div className="space-y-5 text-sm">
          <ol className="grid gap-3 sm:grid-cols-3">
            {[
              [t('Download the template'), t('An Excel file with the right columns, dropdowns and an example.')],
              [t('Fill in one product per row'), t('Red headings are required. Each column explains itself when you click its heading.')],
              [t('Upload and review'), t('Every row is checked first. Nothing is saved until you import.')]
            ].map(([title, text], i) => (
              <li key={title} className="rounded-xl border border-gray-200 p-3">
                <span className="flex h-6 w-6 items-center justify-center rounded-full bg-red-50 text-xs font-bold text-[#F41703]">{i + 1}</span>
                <p className="mt-2 font-semibold text-gray-900">{title}</p>
                <p className="mt-0.5 text-xs text-gray-500">{text}</p>
              </li>
            ))}
          </ol>

          <div className="flex flex-wrap items-center gap-3">
            <Button variant="secondary" icon="download" loading={templateBusy} onClick={downloadTemplate}>{t('Download Excel template')}</Button>
            <span className="text-xs text-gray-500">{t('Older CSV files from the previous template still work.')}</span>
          </div>

          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            onDragOver={(e) => { e.preventDefault(); setDrag(true) }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); read(e.dataTransfer.files?.[0]) }}
            disabled={reading}
            className={`flex w-full flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed px-6 py-10 text-center transition ${drag ? 'border-[#F41703] bg-red-50/50' : 'border-gray-300 hover:border-gray-400 hover:bg-gray-50'}`}
          >
            {reading ? <span className="h-8 w-8 animate-spin rounded-full border-2 border-gray-300 border-t-[#F41703]" /> : <UploadIcon />}
            <span className="font-semibold text-gray-900">{reading ? t('Checking the file…') : t('Drop your file here, or click to choose')}</span>
            <span className="text-xs text-gray-500">{t('Excel (.xlsx) or CSV · up to {{max}} products · max 10 MB', { max: maxRows })}</span>
          </button>
          <input ref={inputRef} type="file" className="hidden" accept=".xlsx,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv" onChange={(e) => read(e.target.files?.[0])} aria-label={t('Choose file')} />
          <p className="text-xs text-gray-500">{t('Images are added to each product after the upload.')}</p>
        </div>
      )}

      {step === 'review' && (
        <div className="space-y-4 text-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-medium text-gray-900">{file?.name} · {t('{{n}} rows', { n: rows.length })}</p>
            {counts.error > 0 && <Button size="sm" variant="secondary" icon="download" onClick={downloadProblems}>{t('Download rows to fix')}</Button>}
          </div>

          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl bg-emerald-50 px-4 py-3"><p className="text-2xl font-bold text-emerald-700">{counts.ready + counts.warning}</p><p className="text-xs text-emerald-800">{t('ready to import')}</p></div>
            <div className="rounded-xl bg-amber-50 px-4 py-3"><p className="text-2xl font-bold text-amber-700">{counts.warning}</p><p className="text-xs text-amber-800">{t('ready, with notes to check')}</p></div>
            <div className="rounded-xl bg-red-50 px-4 py-3"><p className="text-2xl font-bold text-red-700">{counts.error}</p><p className="text-xs text-red-800">{t('need fixing (will be skipped)')}</p></div>
          </div>

          {unknown.length > 0 && <p className="rounded-lg bg-gray-50 px-3 py-2 text-xs text-gray-600">{t('Columns not recognised and ignored: {{names}}', { names: unknown.join(', ') })}</p>}
          {importable.length > toImport.length && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{t('Only {{n}} more products fit in your plan, so the first {{n}} ready rows will be imported.', { n: toImport.length })}</p>
          )}

          <div className="flex flex-wrap gap-1.5" role="tablist">
            {[['all', t('All')], ['ready', t('Ready')], ['warning', t('With notes')], ['error', t('Needs fixing')]].map(([k, label]) => (
              <button key={k} type="button" role="tab" aria-selected={filter === k} onClick={() => setFilter(k)}
                className={`rounded-full px-3 py-1 text-xs font-semibold ring-1 ${filter === k ? 'bg-gray-900 text-white ring-gray-900' : 'bg-white text-gray-600 ring-gray-200 hover:ring-gray-300'}`}>
                {label} ({counts[k]})
              </button>
            ))}
          </div>

          <div className="overflow-hidden rounded-xl border border-gray-200">
            <div className="max-h-[46vh] overflow-auto">
              <table className="w-full text-left text-sm">
                <thead className="sticky top-0 z-10 bg-gray-50 text-xs uppercase tracking-wide text-gray-500">
                  <tr>
                    <th className="px-3 py-2 font-semibold">{t('Row')}</th>
                    <th className="px-3 py-2 font-semibold">{t('Product')}</th>
                    <th className="hidden px-3 py-2 font-semibold md:table-cell">{t('Category')}</th>
                    <th className="hidden px-3 py-2 font-semibold sm:table-cell">{t('MOQ')}</th>
                    <th className="px-3 py-2 font-semibold">{t('Status')}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {shown.map((r) => {
                    const s = statusOf(r)
                    return (
                      <tr key={r.line} className="align-top">
                        <td className="whitespace-nowrap px-3 py-2.5 font-mono text-xs text-gray-500">{r.line}</td>
                        <td className="px-3 py-2.5">
                          <p className="font-medium text-gray-900">{productCell(r)}</p>
                          {r.values.modelNumber && <p className="text-xs text-gray-500">{r.values.modelNumber}</p>}
                          {[...r.errors, ...r.warnings].length > 0 && (
                            <ul className="mt-1 space-y-0.5 text-xs">
                              {r.errors.map((e, i) => <li key={`e${i}`} className="text-red-600">• {describe(e, columns, t)}</li>)}
                              {r.warnings.map((w, i) => <li key={`w${i}`} className="text-amber-700">• {describe(w, columns, t)}</li>)}
                            </ul>
                          )}
                        </td>
                        <td className="hidden px-3 py-2.5 text-xs text-gray-600 md:table-cell">{[r.values.category, r.values.subCategory].filter(Boolean).join(' › ') || '—'}</td>
                        <td className="hidden whitespace-nowrap px-3 py-2.5 text-xs text-gray-600 sm:table-cell">{r.values.moq ? `${r.values.moq} ${r.values.moqUnit || ''}` : '—'}</td>
                        <td className="whitespace-nowrap px-3 py-2.5"><span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold ring-1 ${STATUS[s].cls}`}>{t(STATUS[s].label)}</span></td>
                      </tr>
                    )
                  })}
                  {!shown.length && <tr><td colSpan={5} className="px-3 py-6 text-center text-sm text-gray-500">{t('No rows in this view')}</td></tr>}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {step === 'done' && result && (
        <div className="space-y-4 text-sm">
          <div className={`rounded-xl px-4 py-4 ${result.created ? 'bg-emerald-50' : 'bg-red-50'}`}>
            <p className={`text-lg font-bold ${result.created ? 'text-emerald-800' : 'text-red-800'}`}>
              {result.created ? t('{{n}} products imported', { n: result.created }) : t('No products were imported')}
            </p>
            <p className="mt-1 text-xs text-gray-600">
              {[
                counts.error ? t('{{n}} rows skipped because they need fixing', { n: counts.error }) : '',
                result.skipped ? t('{{n}} skipped because the plan limit was reached', { n: result.skipped }) : '',
                result.notSent ? t('{{n}} not sent because of the plan limit', { n: result.notSent }) : '',
                result.errors.length ? t('{{n}} rejected by the server', { n: result.errors.length }) : ''
              ].filter(Boolean).join(' · ') || t('Every ready row was saved.')}
            </p>
          </div>
          {result.errors.length > 0 && (
            <div className="rounded-xl border border-red-200">
              <div className="flex items-center justify-between border-b border-red-100 px-4 py-2">
                <p className="font-medium text-red-800">{t('Not saved')}</p>
                <Button size="sm" variant="secondary" icon="download" onClick={downloadServerProblems}>{t('Download list')}</Button>
              </div>
              <ul className="max-h-48 divide-y divide-red-50 overflow-y-auto text-xs">
                {result.errors.map((e) => <li key={`${e.line}-${e.message}`} className="px-4 py-2 text-red-700">{t('Row {{n}}: {{message}}', { n: e.line, message: t(e.message) })}</li>)}
              </ul>
            </div>
          )}
          {result.created > 0 && <p className="text-xs text-gray-500">{t('Add images to the new products from the product list.')}</p>}
        </div>
      )}
    </Modal>
  )
}

export default BulkProductUpload
