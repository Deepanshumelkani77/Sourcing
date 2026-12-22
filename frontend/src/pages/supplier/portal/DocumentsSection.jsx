import React, { useCallback, useEffect, useRef, useState } from 'react'
import {
  apiError,
  deleteSupplierDocument,
  getSupplierDocumentLink,
  listSupplierDocuments,
  uploadSupplierDocument
} from '../../../services/supplierPortalApi'
import { DOCUMENT_REVIEW, DOCUMENT_TYPES, documentTypeLabel, fmtDate, fmtFileSize, toOptions } from '../../../utils/supplierOptions'
import { Badge, Button, Card, ConfirmDialog, EmptyState, ErrorBanner, Field, ICONS, Icon, Input, Select, Spinner, cx, toast } from './ui'
import { tx, Rich } from '../../../utils/portalText'

const MAX_SIZE = 10 * 1024 * 1024
const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp,.doc,.docx,.xls,.xlsx'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'doc', 'docx', 'xls', 'xlsx']
const EMPTY_META = { documentType: 'business_licence', documentTypeOther: '', title: '', documentNumber: '', issuingAuthority: '', issueDate: '', expiryDate: '' }

const isExpired = (d) => d.expiryDate && new Date(d.expiryDate) < new Date()

const DocumentsSection = ({ profile, reload }) => {
  // Brochures (Product catalogue documents) are promotional media, included from the Professional plan
  const brochuresAllowed = !!profile?.subscription?.features?.promotionalMedia
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const [file, setFile] = useState(null)
  const [meta, setMeta] = useState(EMPTY_META)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [dragOver, setDragOver] = useState(false)
  const inputRef = useRef(null)

  const [opening, setOpening] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busy, setBusy] = useState(false)

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await listSupplierDocuments()
      setDocs(res.data)
    } catch (err) {
      setError(apiError(err, 'Could not load your documents'))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const pick = (f) => {
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Only PDF, JPG, PNG, WEBP, Word and Excel files are allowed', 'error')
    if (f.size > MAX_SIZE) return toast('File is too large (maximum 10 MB)', 'error')
    setFile(f)
    setMeta((m) => ({ ...m, title: m.title || f.name.replace(/\.[^.]+$/, '') }))
  }

  const setM = (k, v) => setMeta((m) => ({ ...m, [k]: v }))

  const upload = async () => {
    if (!file) return toast('Choose a file to upload', 'error')
    if (meta.documentType === 'other' && !meta.documentTypeOther.trim()) return toast('Please describe the document type', 'error')
    if (meta.issueDate && meta.expiryDate && meta.expiryDate < meta.issueDate) return toast('Expiry date must be after the issue date', 'error')
    setUploading(true)
    setProgress(0)
    try {
      const res = await uploadSupplierDocument(file, { ...meta, documentTypeOther: meta.documentType === 'other' ? meta.documentTypeOther.trim() : '' }, setProgress)
      setDocs((list) => [res.data, ...list])
      setFile(null)
      setMeta(EMPTY_META)
      if (inputRef.current) inputRef.current.value = ''
      toast(res.message || 'Document uploaded')
      reload()
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setUploading(false)
    }
  }

  const open = async (doc, download = false) => {
    setOpening(`${doc._id}-${download}`)
    // Open the tab synchronously so pop-up blockers allow it, then point it at the signed link
    const win = download ? null : window.open('', '_blank')
    if (win) win.opener = null
    try {
      const res = await getSupplierDocumentLink(doc._id, download)
      if (win) win.location.href = res.data.url
      else window.location.href = res.data.url
    } catch (err) {
      win?.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    } finally {
      setOpening(null)
    }
  }

  const remove = async () => {
    setBusy(true)
    try {
      await deleteSupplierDocument(deleting._id)
      setDocs((list) => list.filter((d) => d._id !== deleting._id))
      toast('Document removed')
      setDeleting(null)
      reload()
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
    } finally {
      setBusy(false)
    }
  }

  const hasLicence = docs.some((d) => d.documentType === 'business_licence' && d.reviewStatus !== 'rejected')

  return (
    <div className="space-y-6">
      <Card title={tx('Upload a document')} subtitle={tx('Files are stored privately and only shared with the IndoChinaBridge sourcing team.')}>
        {!hasLicence && !loading && (
          <div className="mb-5 flex items-start gap-3 rounded-xl bg-amber-50 px-4 py-3 text-sm text-amber-800">
            <Icon d={ICONS.info} className="mt-0.5 h-4 w-4 flex-shrink-0" />
            {tx('Start with your business licence. It is the first thing we check during verification.')}
          </div>
        )}

        <div
          onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => { e.preventDefault(); setDragOver(false); pick(e.dataTransfer.files?.[0]) }}
          className={cx(
            'flex flex-col items-center justify-center rounded-xl border-2 border-dashed px-6 py-8 text-center transition',
            dragOver ? 'border-[#F41703] bg-red-50' : file ? 'border-emerald-300 bg-emerald-50/50' : 'border-gray-200 bg-gray-50'
          )}
        >
          {file ? (
            <>
              <Icon d={ICONS.file} className="h-8 w-8 text-emerald-600" />
              <p className="mt-2 max-w-full truncate text-sm font-semibold text-gray-900">{file.name}</p>
              <p className="text-xs text-gray-500">{fmtFileSize(file.size)}</p>
              <button type="button" onClick={() => { setFile(null); if (inputRef.current) inputRef.current.value = '' }} className="mt-2 text-xs font-semibold text-gray-500 hover:text-[#F41703]">
                {tx('Choose a different file')}
              </button>
            </>
          ) : (
            <>
              <Icon d={ICONS.upload} className="h-8 w-8 text-gray-400" />
              <p className="mt-2 text-sm text-gray-700">
                {tx('Drag a file here, or')}{' '}
                <button type="button" onClick={() => inputRef.current?.click()} className="font-semibold text-[#F41703] hover:underline">{tx('browse')}</button>
              </p>
              <p className="mt-1 text-xs text-gray-400">{tx('PDF, JPG, PNG, Word or Excel · up to 10 MB')}</p>
            </>
          )}
          <input ref={inputRef} type="file" accept={ACCEPT} className="hidden" onChange={(e) => pick(e.target.files?.[0])} aria-label={tx('Choose document file')} />
        </div>

        <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Field label={tx('Document type')} required>
            <Select value={meta.documentType} onChange={(e) => setM('documentType', e.target.value)}>
              {toOptions(DOCUMENT_TYPES).map((o) =>
                o.value === 'catalogue' ? (
                  <option key={o.value} value={o.value} disabled={!brochuresAllowed}>
                    {brochuresAllowed ? tx('Product catalogue / brochure') : tx('Product catalogue / brochure (Professional plan)')}
                  </option>
                ) : (
                  <option key={o.value} value={o.value}>{tx(o.label)}</option>
                )
              )}
            </Select>
          </Field>
          {meta.documentType === 'other' && (
            <Field label={tx('Specify document type')} required>
              <Input value={meta.documentTypeOther} onChange={(e) => setM('documentTypeOther', e.target.value)} maxLength={100} placeholder={tx('e.g. Fire safety certificate')} />
            </Field>
          )}
          <Field label={tx('Title')} className={meta.documentType === 'other' ? undefined : 'lg:col-span-2'}>
            <Input value={meta.title} onChange={(e) => setM('title', e.target.value)} placeholder={tx('e.g. Business licence 2026')} maxLength={200} />
          </Field>
          <Field label={tx('Document / certificate number')}>
            <Input value={meta.documentNumber} onChange={(e) => setM('documentNumber', e.target.value)} />
          </Field>
          <Field label={tx('Issue date')}>
            <Input type="date" value={meta.issueDate} onChange={(e) => setM('issueDate', e.target.value)} max={new Date().toISOString().slice(0, 10)} />
          </Field>
          <Field label={tx('Expiry date')} hint={tx('Leave empty if it does not expire')}>
            <Input type="date" value={meta.expiryDate} onChange={(e) => setM('expiryDate', e.target.value)} />
          </Field>
        </div>

        <div className="mt-5 flex items-center justify-end gap-4">
          {uploading && (
            <div className="flex flex-1 items-center gap-3">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-gray-100">
                <div className="h-full rounded-full bg-[#F41703] transition-all" style={{ width: `${progress}%` }} />
              </div>
              <span className="text-xs font-medium tabular-nums text-gray-500">{progress}%</span>
            </div>
          )}
          <Button icon="upload" loading={uploading} disabled={!file} onClick={upload}>{tx('Upload document')}</Button>
        </div>
      </Card>

      <Card title={tx('Your documents')} subtitle={tx('Documents awaiting review can be withdrawn. Contact us to replace a reviewed document.')} bodyClassName="p-0">
        {error && <div className="p-5"><ErrorBanner message={error} onRetry={load} /></div>}
        {loading ? (
          <div className="flex h-40 items-center justify-center"><Spinner className="h-8 w-8" /></div>
        ) : docs.length === 0 ? (
          <EmptyState icon="file" title={tx('No documents yet')} message={tx('Upload your business licence, certificates and test reports to speed up verification.')} />
        ) : (
          <ul className="divide-y divide-gray-100">
            {docs.map((d) => {
              const review = DOCUMENT_REVIEW[d.reviewStatus] || DOCUMENT_REVIEW.pending
              return (
                <li key={d._id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
                  <span className="flex h-10 w-10 flex-shrink-0 items-center justify-center rounded-lg bg-red-50 text-[#F41703]">
                    <Icon d={ICONS.file} className="h-5 w-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="truncate font-semibold text-gray-900">{d.title}</p>
                      <Badge className={review.badge}>{tx(review.label)}</Badge>
                      {isExpired(d) && <Badge className="bg-red-50 text-red-700 ring-red-200">{tx('Expired')}</Badge>}
                    </div>
                    <p className="mt-0.5 text-xs text-gray-500">
                      {documentTypeLabel(d, tx)}
                      {d.documentNumber ? ` · ${tx('No. {{number}}', { number: d.documentNumber })}` : ''}
                      {d.expiryDate ? ` · ${tx('Expires {{date}}', { date: fmtDate(d.expiryDate) })}` : ''}
                      {` · ${d.file?.originalName || ''} ${d.file?.size ? `(${fmtFileSize(d.file.size)})` : ''}`}
                      {` · ${tx('Uploaded {{date}}', { date: fmtDate(d.createdAt) })}`}
                    </p>
                  </div>
                  <div className="flex flex-shrink-0 gap-1">
                    <Button variant="ghost" size="sm" icon="eye" loading={opening === `${d._id}-false`} onClick={() => open(d)}>{tx('View')}</Button>
                    <Button variant="ghost" size="sm" icon="download" loading={opening === `${d._id}-true`} onClick={() => open(d, true)} aria-label={tx('Download {{name}}', { name: d.title })} />
                    {d.deletable && <Button variant="ghost" size="sm" icon="trash" onClick={() => setDeleting(d)} aria-label={tx('Remove {{name}}', { name: d.title })} />}
                  </div>
                </li>
              )
            })}
          </ul>
        )}
      </Card>

      <ConfirmDialog
        open={!!deleting}
        title={tx('Remove document')}
        confirmLabel={tx('Remove')}
        busy={busy}
        onConfirm={remove}
        onClose={() => setDeleting(null)}
        message={<p><Rich text="Withdraw <b>{{name}}</b>? It has not been reviewed yet and will be deleted permanently." vars={{ name: deleting?.title }} /></p>}
      />
    </div>
  )
}

export default DocumentsSection
