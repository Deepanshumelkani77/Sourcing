import React, { useCallback, useEffect, useRef, useState } from 'react'
import { apiError, deleteSupplierDocument, getSupplierDocumentLink, listSupplierDocuments, uploadSupplierDocument } from '../../../services/supplierPortalApi'
import { DOCUMENT_REVIEW, DOCUMENT_TYPES, fmtFileSize } from '../../../utils/supplierOptions'
import { Badge, Button, Field, ICONS, Icon, Input, Select, cx, toast } from './ui'
import { tx } from '../../../utils/portalText'

const ACCEPT = '.pdf,.jpg,.jpeg,.png,.webp'
const ALLOWED_EXT = ['pdf', 'jpg', 'jpeg', 'png', 'webp']
const MAX_SIZE = 10 * 1024 * 1024

const fmtDate = (d) => (d ? new Date(d).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric' }) : '')
const expired = (d) => d && new Date(d) < new Date()

const DEFAULT_TEXT = {
  name: 'Certificate name',
  namePlaceholder: 'e.g. CE certificate, RoHS test report',
  upload: 'Upload certificate',
  uploaded: 'Certificate uploaded. Our team will review it.',
  removed: 'Certificate removed',
  confirmRemove: 'Remove this certificate?',
  nameMissing: 'Please enter the certificate name'
}

/*
 * Upload and list private supplier documents of some types, e.g. a product's
 * certificates and test reports, company certificates or brochures.
 * Files go through the team's document review.
 *   productId: link uploads to this product and list only its files
 *   types:     the document types offered (the first is the default)
 *   showDetails: ask for number and expiry date
 *   queue / onQueueChange: for a product that is not saved yet. Files are
 *     kept in this list and uploaded by the caller once the product exists.
 */
export const DocumentUploader = ({ productId = null, types, text = {}, showDetails = true, queue = null, onQueueChange = null }) => {
  const queued = typeof onQueueChange === 'function'
  const T = { ...DEFAULT_TEXT, ...text }
  const BLANK = { documentType: types[0], title: '', documentNumber: '', expiryDate: '' }
  const input = useRef(null)
  const [docs, setDocs] = useState([])
  const [loading, setLoading] = useState(!queued)
  const [meta, setMeta] = useState(BLANK)
  const [file, setFile] = useState(null)
  const [uploading, setUploading] = useState(false)
  const [progress, setProgress] = useState(0)
  const [busyId, setBusyId] = useState(null)

  const load = useCallback(async () => {
    if (queued) return
    try {
      const res = await listSupplierDocuments(productId ? { product: productId } : {})
      setDocs((res.data || []).filter((d) => (productId ? d.product === productId : !d.product && types.includes(d.documentType))))
    } catch {
      setDocs([])
    } finally {
      setLoading(false)
    }
  }, [productId, types.join()]) // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load() }, [load])

  const choose = (e) => {
    const f = e.target.files?.[0]
    e.target.value = ''
    if (!f) return
    const ext = f.name.split('.').pop().toLowerCase()
    if (!ALLOWED_EXT.includes(ext)) return toast('Certificates must be PDF, JPG, PNG or WEBP files', 'error')
    if (f.size > MAX_SIZE) return toast('File is too large (maximum 10 MB)', 'error')
    setFile(f)
    // Suggest a name from the file when none is typed yet
    if (!meta.title.trim()) setMeta((m) => ({ ...m, title: f.name.replace(/\.[^.]+$/, '').slice(0, 120) }))
  }

  const upload = async () => {
    if (!file) return toast('Please choose a file', 'error')
    if (!meta.title.trim()) return toast(T.nameMissing, 'error')
    if (queued) {
      onQueueChange([...(queue || []), { id: `q${Date.now()}${Math.random().toString(36).slice(2, 6)}`, file, meta: { ...meta, title: meta.title.trim() } }])
      setMeta(BLANK)
      setFile(null)
      return
    }
    setUploading(true)
    setProgress(0)
    try {
      const res = await uploadSupplierDocument(file, { ...meta, title: meta.title.trim(), ...(productId ? { product: productId } : {}) }, setProgress)
      setDocs((list) => [res.data, ...list])
      setMeta(BLANK)
      setFile(null)
      toast(T.uploaded)
    } catch (err) {
      toast(apiError(err, 'Upload failed'), 'error')
    } finally {
      setUploading(false)
    }
  }

  const view = async (doc) => {
    const win = window.open('', '_blank')
    if (win) win.opener = null
    try {
      const res = await getSupplierDocumentLink(doc._id)
      if (win) win.location.href = res.data.url
      else window.location.href = res.data.url
    } catch (err) {
      win?.close()
      toast(apiError(err, 'Could not open the document'), 'error')
    }
  }

  const remove = async (doc) => {
    if (!window.confirm(tx(T.confirmRemove))) return
    setBusyId(doc._id)
    try {
      await deleteSupplierDocument(doc._id)
      setDocs((list) => list.filter((d) => d._id !== doc._id))
      toast(T.removed)
    } catch (err) {
      toast(apiError(err, 'Could not remove the document'), 'error')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <div className="h-24 animate-pulse rounded-xl bg-gray-50" />

  return (
    <div className="space-y-3">
      {queued && queue?.length > 0 && (
        <ul className="space-y-2">
          {queue.map((q) => (
            <li key={q.id} className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3">
              <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                <Icon d={ICONS.file} className="h-5 w-5" />
              </span>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <p className="truncate text-sm font-semibold text-gray-800">{q.meta.title}</p>
                  <Badge className="bg-amber-50 text-amber-700 ring-amber-200">{tx('Ready to upload')}</Badge>
                </div>
                <p className="text-xs text-gray-500">
                  {[tx(DOCUMENT_TYPES[q.meta.documentType] || 'Document'), q.meta.documentNumber, q.meta.expiryDate && tx('Valid until {{date}}', { date: fmtDate(q.meta.expiryDate) }), fmtFileSize(q.file.size)].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button type="button" onClick={() => onQueueChange(queue.filter((x) => x.id !== q.id))} className="text-xs font-semibold text-red-600 hover:text-red-700">{tx('Remove')}</button>
            </li>
          ))}
        </ul>
      )}

      {docs.length > 0 && (
        <ul className="space-y-2">
          {docs.map((d) => {
            const review = DOCUMENT_REVIEW[d.reviewStatus] || DOCUMENT_REVIEW.pending
            return (
              <li key={d._id} className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-3">
                <span className="flex h-9 w-9 flex-shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                  <Icon d={ICONS.file} className="h-5 w-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="truncate text-sm font-semibold text-gray-800">{d.title}</p>
                    <Badge className={review.badge}>{tx(review.label)}</Badge>
                    {expired(d.expiryDate) && <Badge className="bg-red-50 text-red-700 ring-red-200">{tx('Expired')}</Badge>}
                  </div>
                  <p className="text-xs text-gray-500">
                    {[tx(DOCUMENT_TYPES[d.documentType] || 'Document'), d.documentNumber, d.expiryDate && tx('Valid until {{date}}', { date: fmtDate(d.expiryDate) }), d.file?.size && fmtFileSize(d.file.size)].filter(Boolean).join(' · ')}
                  </p>
                </div>
                <div className="flex flex-col items-end gap-1 text-xs font-semibold">
                  <button type="button" onClick={() => view(d)} className="text-gray-600 hover:text-[#F41703]">{tx('View')}</button>
                  {d.deletable && (
                    <button type="button" onClick={() => remove(d)} disabled={busyId === d._id} className="text-red-600 hover:text-red-700">{tx('Remove')}</button>
                  )}
                </div>
              </li>
            )
          })}
        </ul>
      )}

      <div className="min-w-0 rounded-xl border border-dashed border-gray-300 bg-gray-50/60 p-4">
        <input ref={input} type="file" accept={ACCEPT} className="hidden" onChange={choose} aria-label={tx('Choose certificate file')} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {types.length > 1 && (
            <Field label={tx('Document type')}>
              <Select value={meta.documentType} onChange={(e) => setMeta((m) => ({ ...m, documentType: e.target.value }))} options={types.map((k) => ({ value: k, label: tx(DOCUMENT_TYPES[k]) }))} />
            </Field>
          )}
          <Field label={tx(T.name)} required className={types.length > 1 ? undefined : 'sm:col-span-2'}>
            <Input value={meta.title} onChange={(e) => setMeta((m) => ({ ...m, title: e.target.value }))} placeholder={tx(T.namePlaceholder)} maxLength={120} />
          </Field>
          {showDetails && (
          <>
          <Field label={tx('Certificate number')}>
            <Input value={meta.documentNumber} onChange={(e) => setMeta((m) => ({ ...m, documentNumber: e.target.value }))} placeholder={tx('Optional')} maxLength={80} />
          </Field>
          <Field label={tx('Valid until')}>
            <Input type="date" value={meta.expiryDate} onChange={(e) => setMeta((m) => ({ ...m, expiryDate: e.target.value }))} />
          </Field>
          </>
          )}
        </div>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={uploading}
            className={cx('flex min-w-0 flex-1 items-center gap-2 truncate rounded-lg border bg-white px-3 py-2.5 text-left text-sm transition', file ? 'border-gray-300 text-gray-800' : 'border-gray-300 text-gray-500 hover:border-[#F41703] hover:text-[#F41703]')}
          >
            <Icon d={file ? ICONS.file : ICONS.upload} className="h-4 w-4 flex-shrink-0" />
            <span className="truncate">{file ? `${file.name} · ${fmtFileSize(file.size)}` : tx('Choose file (PDF, JPG, PNG or WEBP, up to 10 MB)')}</span>
          </button>
          <Button icon={queued ? 'plus' : 'upload'} onClick={upload} loading={uploading} disabled={!file}>
            {uploading ? tx('Uploading… {{n}}%', { n: progress }) : queued ? tx('Add to list') : tx(T.upload)}
          </Button>
        </div>
        <p className="mt-2 text-xs text-gray-400">{queued ? tx('Files are uploaded when you click Add product. Stored privately and reviewed by our team.') : tx('Stored privately and reviewed by our team.')}</p>
      </div>
    </div>
  )
}

// Certificates and test reports of one product (CE, RoHS, FDA, lab reports...)
const ProductCertificates = ({ productId, queue, onQueueChange }) => (
  <DocumentUploader productId={productId} types={['product_certificate', 'test_report']} queue={queue} onQueueChange={productId ? null : onQueueChange} />
)

export default ProductCertificates
